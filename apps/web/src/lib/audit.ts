import { prisma } from "@/lib/prisma";

/**
 * Audit log writer. Every mutating action in the app calls this.
 * Failures are logged, never propagated — auditing must not break requests,
 * but a failure here is always visible in server logs.
 */

export type AuditInput = {
  workspaceId?: string | null;
  userId?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  meta?: Record<string, unknown>;
  ip?: string | null;
};

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        workspaceId: input.workspaceId ?? null,
        userId: input.userId ?? null,
        action: input.action,
        entity: input.entity ?? null,
        entityId: input.entityId ?? null,
        meta: (input.meta as object | undefined) ?? undefined,
        ip: input.ip ?? null,
      },
    });
  } catch (err) {
    console.error("[audit] failed to write audit log", { action: input.action, err });
  }
}
