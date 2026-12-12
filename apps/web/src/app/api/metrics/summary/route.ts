import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/metrics/summary — telemetry rollup for the dashboard.
 *
 * Returns, per metric: latest value, previous value, delta %, and a
 * downsampled sparkline series across the window. All rows are SIMULATED
 * until a real OTLP pipeline replaces them (flag returned per point set).
 *
 * Query: window=1h|3h|6h|24h (default 3h), serviceId (optional).
 */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);
    const url = new URL(req.url);
    const window = url.searchParams.get("window") ?? "3h";
    const serviceId = url.searchParams.get("serviceId");

    const hours = { "1h": 1, "3h": 3, "6h": 6, "24h": 24 }[window] ?? 3;
    const since = new Date(Date.now() - hours * 3600_000);

    const points = await prisma.telemetryPoint.findMany({
      where: {
        workspaceId: ctx.workspaceId,
        ts: { gte: since },
        ...(serviceId ? { serviceId } : {}),
      },
      orderBy: { ts: "asc" },
      select: { metric: true, value: true, ts: true, serviceId: true, simulated: true },
    });

    // group → per-metric series (aggregated across services by average)
    const byMetric = new Map<string, Array<{ t: number; v: number }>>();
    for (const p of points) {
      const arr = byMetric.get(p.metric) ?? [];
      const last = arr[arr.length - 1];
      const t = p.ts.getTime();
      if (last && last.t === t) {
        last.v = (last.v + p.value) / 2;
      } else {
        arr.push({ t, v: p.value });
      }
      byMetric.set(p.metric, arr);
    }

    const summary = [...byMetric.entries()].map(([metric, series]) => {
      const latest = series[series.length - 1]?.v ?? 0;
      const prev = series[Math.max(0, series.length - 2)]?.v ?? latest;
      const first = series[0]?.v ?? latest;
      // downsample to ~40 points for the sparkline
      const stride = Math.max(1, Math.floor(series.length / 40));
      const spark = series.filter((_, i) => i % stride === 0);
      return {
        metric,
        latest: Math.round(latest * 1000) / 1000,
        previous: Math.round(prev * 1000) / 1000,
        deltaPct: prev === 0 ? 0 : Math.round(((latest - prev) / prev) * 1000) / 10,
        trendPct: first === 0 ? 0 : Math.round(((latest - first) / first) * 1000) / 10,
        points: spark.map((p) => [p.t, Math.round(p.v * 1000) / 1000] as [number, number]),
        count: series.length,
      };
    });

    // latest value per service for the heatmap strip
    const latestByService = await prisma.$queryRaw<
      Array<{ service_id: string; metric: string; value: number; ts: Date }>
    >`
      SELECT DISTINCT ON (service_id, metric)
        service_id, metric, value, ts
      FROM telemetry_points
      WHERE workspace_id = ${ctx.workspaceId}::uuid
        AND ts >= ${since}
      ORDER BY service_id, metric, ts DESC
    `;

    const services = await prisma.service.findMany({
      where: { workspaceId: ctx.workspaceId },
      select: { id: true, name: true },
    });
    const nameById = new Map(services.map((s) => [s.id, s.name]));

    return NextResponse.json({
      window,
      since: since.toISOString(),
      metrics: summary,
      latestByService: latestByService.map((r) => ({
        serviceId: r.service_id,
        serviceName: nameById.get(r.service_id) ?? r.service_id,
        metric: r.metric,
        value: r.value,
        ts: r.ts,
      })),
      simulated: points.length > 0 ? points[0]!.simulated : true,
      dataSource: "simulated-opentelemetry-microservices",
      pointCount: points.length,
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load metrics." } },
        { status: 500 },
      )
    );
  }
}
