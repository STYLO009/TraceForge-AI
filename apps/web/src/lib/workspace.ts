import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { atLeast, isRole, type Permission, type Role, can } from "@/lib/rbac";

/**
 * Workspace-scoped authorization for route handlers and server components.
 *
 * The active workspace comes from the `x-workspace-id` header (client state)
 * or defaults to the user's first membership. Membership is always verified
 * against the database — never trusted from the client.
 */

export class AuthError extends Error {
  constructor(
    public status: 401 | 403 | 404,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export type WorkspaceContext = {
  userId: string;
  userEmail: string | null;
  workspaceId: string;
  workspaceName: string;
  role: Role;
};

export async function getWorkspaceContext(req?: Request): Promise<WorkspaceContext> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) throw new AuthError(401, "unauthenticated", "Sign in required.");

  const headerWorkspace = req?.headers.get("x-workspace-id") ?? undefined;

  const memberships = await prisma.membership.findMany({
    where: { userId },
    include: { workspace: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });

  if (memberships.length === 0) {
    throw new AuthError(403, "no_workspace", "No workspace membership found.");
  }

  const target = headerWorkspace
    ? memberships.find((m) => m.workspaceId === headerWorkspace)
    : memberships[0]!;

  if (!target) {
    // Do not reveal whether the workspace exists for other users.
    throw new AuthError(403, "not_a_member", "You are not a member of this workspace.");
  }
  if (!isRole(target.role)) {
    throw new AuthError(403, "invalid_role", "Membership role is invalid.");
  }

  return {
    userId,
    userEmail: session?.user?.email ?? null,
    workspaceId: target.workspace.id,
    workspaceName: target.workspace.name,
    role: target.role,
  };
}

export function requirePermission(ctx: WorkspaceContext, permission: Permission): void {
  if (!can(ctx.role, permission)) {
    throw new AuthError(
      403,
      "forbidden",
      `Your role (${ctx.role}) cannot perform this action.`,
    );
  }
}

export function requireMinRole(ctx: WorkspaceContext, min: Role): void {
  if (!atLeast(ctx.role, min)) {
    throw new AuthError(403, "forbidden", `Requires ${min} role or higher.`);
  }
}

/** Convert AuthError to a JSON Response for route handlers. */
export function authErrorResponse(err: unknown): Response | null {
  if (err instanceof AuthError) {
    return Response.json(
      { error: { code: err.code, message: err.message } },
      { status: err.status },
    );
  }
  return null;
}
