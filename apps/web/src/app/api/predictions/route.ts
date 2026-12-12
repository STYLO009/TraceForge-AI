import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/predictions — all workspace predictions newest-first, each with
 * its persisted SHAP explanation, service and (when linked) incident.
 * Powers the Explainability Studio.
 */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);

    const predictions = await prisma.prediction.findMany({
      where: { workspaceId: ctx.workspaceId },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        explanations: { orderBy: { createdAt: "desc" }, take: 1 },
        service: { select: { id: true, name: true, kind: true } },
        incident: { select: { id: true, identifier: true, title: true, severity: true } },
      },
    });

    const [anomalyCount, totalCount] = await Promise.all([
      prisma.prediction.count({ where: { workspaceId: ctx.workspaceId, isAnomaly: true } }),
      prisma.prediction.count({ where: { workspaceId: ctx.workspaceId } }),
    ]);

    return NextResponse.json({
      predictions: predictions.map((p) => {
        const explanation = p.explanations[0] ?? null;
        return {
          id: p.id,
          modelName: p.modelName,
          modelVersion: p.modelVersion,
          score: p.score,
          isAnomaly: p.isAnomaly,
          inferenceLatencyMs: p.inferenceLatencyMs,
          features: p.features,
          topFeatures: p.topFeatures,
          createdAt: p.createdAt,
          simulated: p.simulated,
          service: p.service,
          incident: p.incident,
          explanation: explanation
            ? {
                id: explanation.id,
                method: explanation.method,
                baseValue: explanation.baseValue,
                contributions: explanation.contributions,
                summary: explanation.summary,
                meta: explanation.meta,
                createdAt: explanation.createdAt,
              }
            : null,
        };
      }),
      stats: { anomalyCount, totalCount, explainedCount: predictions.filter((p) => p.explanations.length > 0).length },
      canManage: ["OWNER", "ADMIN", "MEMBER"].includes(ctx.role),
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load predictions." } },
        { status: 500 },
      )
    );
  }
}
