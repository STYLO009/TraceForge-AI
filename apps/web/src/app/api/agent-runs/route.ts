import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";
import { can } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/agent-runs — investigation runs for this workspace, newest first,
 * with execution counts and the approval-gate state. Read by the Investigate
 * timeline; run-launching itself lands with the LangGraph graph (Phase 4).
 */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);

    const runs = await prisma.agentRun.findMany({
      where: { workspaceId: ctx.workspaceId },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        incident: {
          select: { id: true, identifier: true, title: true, severity: true, status: true },
        },
        executions: { select: { id: true, node: true, status: true } },
        approvals: { orderBy: { requestedAt: "desc" }, take: 1 },
      },
    });

    return NextResponse.json({
      runs: runs.map((r) => {
        const approval = r.approvals[0] ?? null;
        const okCount = r.executions.filter((e) => e.status === "OK").length;
        return {
          id: r.id,
          status: r.status,
          currentNode: r.currentNode,
          graphName: r.graphName,
          llmModel: r.llmModel,
          tokensUsed: r.tokensUsed,
          state: r.state,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          completedAt: r.completedAt,
          nodeCount: r.executions.length,
          okNodeCount: okCount,
          approval: approval
            ? {
                id: approval.id,
                status: approval.status,
                riskLevel: approval.riskLevel,
                actionType: approval.actionType,
                requestedAt: approval.requestedAt,
              }
            : null,
          incident: r.incident,
        };
      }),
      canApprove: can(ctx.role, "incident.approve"),
      canInvestigate: can(ctx.role, "incident.investigate"),
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load agent runs." } },
        { status: 500 },
      )
    );
  }
}
