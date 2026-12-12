import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/predictions/latest — most recent anomaly prediction with its
 * SHAP explanation, powering the dashboard Explainability preview.
 */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);

    const prediction = await prisma.prediction.findFirst({
      where: { workspaceId: ctx.workspaceId, isAnomaly: true },
      orderBy: { createdAt: "desc" },
      include: {
        explanations: { orderBy: { createdAt: "desc" }, take: 1 },
        service: { select: { id: true, name: true, kind: true } },
      },
    });

    const [anomalyCount, totalCount] = await Promise.all([
      prisma.prediction.count({ where: { workspaceId: ctx.workspaceId, isAnomaly: true } }),
      prisma.prediction.count({ where: { workspaceId: ctx.workspaceId } }),
    ]);

    if (!prediction) {
      return NextResponse.json({
        prediction: null,
        stats: { anomalyCount: 0, totalCount: 0 },
        message: "No predictions yet — run detection after telemetry arrives.",
      });
    }

    const explanation = prediction.explanations[0] ?? null;

    return NextResponse.json({
      prediction: {
        id: prediction.id,
        modelName: prediction.modelName,
        modelVersion: prediction.modelVersion,
        score: prediction.score,
        isAnomaly: prediction.isAnomaly,
        inferenceLatencyMs: prediction.inferenceLatencyMs,
        features: prediction.features,
        topFeatures: prediction.topFeatures,
        createdAt: prediction.createdAt,
        simulated: prediction.simulated,
        service: prediction.service,
      },
      explanation: explanation
        ? {
            id: explanation.id,
            method: explanation.method,
            baseValue: explanation.baseValue,
            contributions: explanation.contributions,
            summary: explanation.summary,
            meta: explanation.meta,
          }
        : null,
      stats: { anomalyCount, totalCount },
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load prediction." } },
        { status: 500 },
      )
    );
  }
}
