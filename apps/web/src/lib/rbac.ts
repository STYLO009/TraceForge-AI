/**
 * Role-based access control (RBAC) for workspace-scoped resources.
 * Roles: OWNER > ADMIN > MEMBER > VIEWER. Enforced server-side only —
 * the UI mirrors these rules but never relies on them for security.
 */

export type Role = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";

export const ROLE_RANK: Record<Role, number> = {
  VIEWER: 1,
  MEMBER: 2,
  ADMIN: 3,
  OWNER: 4,
};

export type Permission =
  | "incident.read"
  | "incident.investigate"
  | "incident.approve" // destructive recovery — ADMIN+
  | "incident.resolve"
  | "knowledge.read"
  | "knowledge.write"
  | "report.read"
  | "report.write"
  | "settings.read"
  | "settings.write"
  | "member.manage"
  | "model.manage"
  | "audit.read";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  VIEWER: ["incident.read", "knowledge.read", "report.read", "settings.read"],
  MEMBER: [
    "incident.read",
    "incident.investigate",
    "incident.resolve",
    "knowledge.read",
    "report.read",
    "report.write",
    "settings.read",
  ],
  ADMIN: [
    "incident.read",
    "incident.investigate",
    "incident.approve",
    "incident.resolve",
    "knowledge.read",
    "knowledge.write",
    "report.read",
    "report.write",
    "settings.read",
    "settings.write",
    "audit.read",
    "model.manage",
  ],
  OWNER: [
    "incident.read",
    "incident.investigate",
    "incident.approve",
    "incident.resolve",
    "knowledge.read",
    "knowledge.write",
    "report.read",
    "report.write",
    "settings.read",
    "settings.write",
    "member.manage",
    "audit.read",
    "model.manage",
  ],
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && value in ROLE_RANK;
}

export function atLeast(role: Role, min: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[min];
}

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
