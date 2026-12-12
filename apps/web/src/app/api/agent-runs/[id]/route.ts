import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";
import { can } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/agent-runs/[id] — one investigation run: node-by-node execution
 * timeline, approval gate and incident context (hypotheses, root cause).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const ctx = await getWorkspaceContext(req);

    const run = await prisma.agentRun.findFirst({
      where: { id, workspaceId: ctx.workspaceId },
      include: {
        executions: { orderBy: [{ seq: "asc" }, { startedAt: "asc" }] },
        approvals: { orderBy: { requestedAt: "desc" } },
        incident: true,
      },
    });

    if (!run) {
      return NextResponse.json(
        { error: { code: "not_found", message: "Investigation run not found." } },
        { status: 404 },
      );
    }

    const approval = run.approvals[0] ?? null;

    return NextResponse.json({
      run: {
        id: run.id,
        status: run.status,
        graphName: run.graphName,
        currentNode: run.currentNode,
        state: run.state,
        llmModel: run.llmModel,
        tokensUsed: run.tokensUsed,
        error: run.error,
        createdAt: run.createdAt,
        updatedAt: run.updatedAt,
        completedAt: run.completedAt,
        executions: run.executions.map((e) => ({
          id: e.id,
          node: e.node,
          seq: e.seq,
          status: e.status,
          output: e.output,
          retries: e.retries,
          startedAt: e.startedAt,
          finishedAt: e.finishedAt,
          durationMs: e.durationMs,
        })),
      },
      approval: approval
        ? {
            id: approval.id,
            status: approval.status,
            actionType: approval.actionType,
            actionPayload: approval.actionPayload,
            riskLevel: approval.riskLevel,
            requestedAt: approval.requestedAt,
            requestedBy: approval.requestedBy,
            decidedAt: approval.decidedAt,
            decisionReason: approval.decisionReason,
          }
        : null,
      incident: run.incident
        ? {
            id: run.incident.id,
            identifier: run.incident.identifier,
            title: run.incident.title,
            severity: run.incident.severity,
            status: run.incident.status,
            rootCause: run.incident.rootCause,
            hypotheses: run.incident.hypotheses,
            affectedServices: run.incident.affectedServices,
            detectedAt: run.incident.detectedAt,
          }
        : null,
      canApprove: can(ctx.role, "incident.approve"),
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load run." } },
        { status: 500 },
      )
    );
  }
}
