import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/activity — recent agent runs with node executions (live feed). */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);
    const url = new URL(req.url);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 10) || 10, 50);

    const runs = await prisma.agentRun.findMany({
      where: { workspaceId: ctx.workspaceId },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        incident: { select: { id: true, identifier: true, title: true, severity: true } },
        executions: {
          orderBy: { seq: "asc" },
          select: {
            node: true,
            seq: true,
            status: true,
            durationMs: true,
            retries: true,
            startedAt: true,
            finishedAt: true,
          },
        },
        approvals: { select: { id: true, status: true, riskLevel: true, actionType: true } },
      },
    });

    return NextResponse.json({
      runs: runs.map((r) => ({
        id: r.id,
        status: r.status,
        currentNode: r.currentNode,
        graphName: r.graphName,
        llmModel: r.llmModel,
        tokensUsed: r.tokensUsed,
        createdAt: r.createdAt,
        completedAt: r.completedAt,
        incident: r.incident,
        approvals: r.approvals,
        executions: r.executions,
      })),
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load activity." } },
        { status: 500 },
      )
    );
  }
}
