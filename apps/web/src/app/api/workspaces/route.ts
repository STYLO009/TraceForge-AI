import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { formatZodError, workspaceCreateSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";
import { AuthError, authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";

/** GET /api/workspaces — workspaces the caller belongs to. */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: { code: "unauthenticated", message: "Sign in required." } },
        { status: 401 },
      );
    }
    const memberships = await prisma.membership.findMany({
      where: { userId: session.user.id },
      include: { workspace: { select: { id: true, name: true, slug: true } } },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({
      workspaces: memberships.map((m) => ({
        id: m.workspace.id,
        name: m.workspace.name,
        slug: m.workspace.slug,
        role: m.role,
      })),
    });
  } catch (err) {
    return authErrorResponse(err) ?? NextResponse.json(
      { error: { code: "internal_error", message: "Unexpected error." } },
      { status: 500 },
    );
  }
}

/** POST /api/workspaces — create an additional workspace (caller becomes OWNER). */
export async function POST(req: Request) {
  try {
    const limited = enforceRateLimit(req, "auth");
    if (limited) {
      return NextResponse.json(limited.json, { status: limited.status, headers: limited.headers });
    }

    const ctx = await getWorkspaceContext(req); // ensures authenticated
    const session = await auth();

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: { code: "invalid_json", message: "Request body must be JSON." } },
        { status: 400 },
      );
    }

    const parsed = workspaceCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 422 });
    }

    const base =
      parsed.data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "workspace";
    const slug = `${base}-${randomBytes(3).toString("hex")}`;

    const workspace = await prisma.workspace.create({
      data: {
        name: parsed.data.name,
        slug,
        memberships: { create: { userId: ctx.userId, role: "OWNER" } },
      },
    });

    await logAudit({
      workspaceId: workspace.id,
      userId: session?.user?.id ?? null,
      action: "workspace.create",
      entity: "workspace",
      entityId: workspace.id,
      meta: { name: workspace.name },
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    });

    return NextResponse.json(
      { workspace: { id: workspace.id, name: workspace.name, slug: workspace.slug, role: "OWNER" } },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AuthError) return authErrorResponse(err)!;
    console.error("[workspaces] create failed", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "Could not create workspace." } },
      { status: 500 },
    );
  }
}
