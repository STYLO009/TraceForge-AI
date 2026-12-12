import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { formatZodError, inviteSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";
import { AuthError, authErrorResponse, getWorkspaceContext, requirePermission } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/members — workspace members with roles (RBAC visibility). */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);
    const members = await prisma.membership.findMany({
      where: { workspaceId: ctx.workspaceId },
      orderBy: { createdAt: "asc" },
      include: {
        user: { select: { id: true, name: true, email: true, image: true, isActive: true } },
      },
    });

    return NextResponse.json({
      members: members.map((m) => ({
        id: m.id,
        role: m.role,
        joinedAt: m.createdAt,
        user: m.user,
      })),
      canManage: ["OWNER", "ADMIN"].includes(ctx.role),
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load members." } },
        { status: 500 },
      )
    );
  }
}

/**
 * POST /api/members — add an existing user to this workspace by email.
 * Requires `member.manage` (OWNER only). The invited user must already have
 * an account (invites-by-email are sent in a later phase).
 */
export async function POST(req: Request) {
  try {
    const limited = enforceRateLimit(req, "auth");
    if (limited) {
      return NextResponse.json(limited.json, { status: limited.status, headers: limited.headers });
    }

    const ctx = await getWorkspaceContext(req);
    requirePermission(ctx, "member.manage");

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: { code: "invalid_json", message: "Request body must be JSON." } },
        { status: 400 },
      );
    }

    const parsed = inviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 422 });
    }

    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (!user) {
      return NextResponse.json(
        {
          error: {
            code: "user_not_found",
            message: "No account with that email — ask them to sign up first.",
          },
        },
        { status: 404 },
      );
    }

    const existing = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: user.id, workspaceId: ctx.workspaceId } },
    });
    if (existing) {
      return NextResponse.json(
        { error: { code: "already_member", message: "That user is already in this workspace." } },
        { status: 409 },
      );
    }

    const membership = await prisma.membership.create({
      data: { userId: user.id, workspaceId: ctx.workspaceId, role: parsed.data.role },
    });

    await logAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      action: "member.add",
      entity: "membership",
      entityId: membership.id,
      meta: { email: parsed.data.email, role: parsed.data.role },
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    });

    return NextResponse.json(
      { member: { id: membership.id, role: membership.role, userId: user.id } },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AuthError) return authErrorResponse(err)!;
    console.error("[members] add failed", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "Could not add member." } },
      { status: 500 },
    );
  }
}
