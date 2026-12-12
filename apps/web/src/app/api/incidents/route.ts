import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/incidents — incident list with optional filters.
 * Query: status, severity, q (title search), limit (default 50).
 */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);
    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const severity = url.searchParams.get("severity");
    const q = url.searchParams.get("q")?.trim();
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 50) || 50, 200);

    const where = {
      workspaceId: ctx.workspaceId,
      ...(status ? { status: status.toUpperCase() } : {}),
      ...(severity ? { severity: severity.toUpperCase() } : {}),
      ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}),
    };

    const [incidents, total, byStatus] = await Promise.all([
      prisma.incident.findMany({
        where,
        orderBy: { detectedAt: { sort: "desc", nulls: "last" } },
        take: limit,
        include: {
          service: { select: { id: true, name: true, kind: true } },
          agentRuns: {
            select: { id: true, status: true, currentNode: true, createdAt: true },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      }),
      prisma.incident.count({ where: { workspaceId: ctx.workspaceId } }),
      prisma.incident.groupBy({ by: ["status"], where: { workspaceId: ctx.workspaceId }, _count: true }),
    ]);

    return NextResponse.json({
      incidents: incidents.map((i) => ({
        id: i.id,
        identifier: i.identifier,
        title: i.title,
        description: i.description,
        severity: i.severity,
        status: i.status,
        detectedAt: i.detectedAt,
        resolvedAt: i.resolvedAt,
        rootCause: i.rootCause,
        affectedServices: i.affectedServices,
        simulated: i.simulated,
        source: i.source,
        service: i.service,
        latestRun: i.agentRuns[0] ?? null,
      })),
      total,
      counts: Object.fromEntries(byStatus.map((b) => [b.status, b._count])),
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load incidents." } },
        { status: 500 },
      )
    );
  }
}
