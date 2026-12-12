import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { enforceRateLimit } from "@/lib/rate-limit";
import { formatZodError, decisionSchema } from "@/lib/validation";
import {
  AuthError,
  authErrorResponse,
  getWorkspaceContext,
  requirePermission,
} from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/agent-runs/[id]/decision — human approval-gate decision.
 *
 * Destructive recovery actions are never executed without this explicit
 * APPROVED/REJECTED decision (RBAC: `incident.approve`, ADMIN+). The run's
 * status moves to APPROVED or REJECTED and the action is audit-logged.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const limited = enforceRateLimit(req, "auth");
    if (limited) {
      return NextResponse.json(limited.json, { status: limited.status, headers: limited.headers });
    }

    const { id } = await params;
    const ctx = await getWorkspaceContext(req);
    requirePermission(ctx, "incident.approve");

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: { code: "invalid_json", message: "Request body must be JSON." } },
        { status: 400 },
      );
    }
    const parsed = decisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 422 });
    }

    const run = await prisma.agentRun.findFirst({
      where: { id, workspaceId: ctx.workspaceId },
      include: { approvals: { orderBy: { requestedAt: "desc" }, take: 1 } },
    });
    if (!run) {
      return NextResponse.json(
        { error: { code: "not_found", message: "Investigation run not found." } },
        { status: 404 },
      );
    }

    const approval = run.approvals[0];
    if (!approval) {
      return NextResponse.json(
        { error: { code: "no_approval", message: "This run has no approval request." } },
        { status: 409 },
      );
    }
    if (approval.status !== "PENDING") {
      return NextResponse.json(
        {
          error: {
            code: "already_decided",
            message: `This request was already ${approval.status.toLowerCase()}.`,
          },
        },
        { status: 409 },
      );
    }

    const { decision, reason } = parsed.data;
    const decidedAt = new Date();

    const [, updatedRun] = await prisma.$transaction([
      prisma.approval.update({
        where: { id: approval.id },
        data: {
          status: decision,
          decidedAt,
          decidedBy: ctx.userId,
          decisionReason: reason ?? null,
        },
      }),
      prisma.agentRun.update({
        where: { id: run.id },
        data: { status: decision, updatedAt: decidedAt },
      }),
    ]);

    await logAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      action: decision === "APPROVED" ? "approval.granted" : "approval.rejected",
      entity: "approval",
      entityId: approval.id,
      meta: { runId: run.id, actionType: approval.actionType, riskLevel: approval.riskLevel, reason },
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    });

    return NextResponse.json({
      run: { id: updatedRun.id, status: updatedRun.status },
      approval: { id: approval.id, status: decision, decidedAt },
    });
  } catch (err) {
    if (err instanceof AuthError) return authErrorResponse(err)!;
    console.error("[agent-runs] decision failed", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "Could not record decision." } },
      { status: 500 },
    );
  }
}
