import { describe, expect, it } from "vitest";
import { atLeast, can, isRole, ROLE_RANK, type Role } from "@/lib/rbac";

describe("rbac", () => {
  it("ranks roles OWNER > ADMIN > MEMBER > VIEWER", () => {
    expect(ROLE_RANK.OWNER).toBeGreaterThan(ROLE_RANK.ADMIN);
    expect(ROLE_RANK.ADMIN).toBeGreaterThan(ROLE_RANK.MEMBER);
    expect(ROLE_RANK.MEMBER).toBeGreaterThan(ROLE_RANK.VIEWER);
  });

  it("only accepts known roles", () => {
    expect(isRole("ADMIN")).toBe(true);
    expect(isRole("owner")).toBe(false);
    expect(isRole("SUPERUSER")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });

  it("atLeast compares inclusively", () => {
    expect(atLeast("ADMIN", "ADMIN")).toBe(true);
    expect(atLeast("MEMBER", "ADMIN")).toBe(false);
    expect(atLeast("OWNER", "VIEWER")).toBe(true);
  });

  it("only ADMIN+ can approve destructive recovery", () => {
    expect(can("OWNER", "incident.approve")).toBe(true);
    expect(can("ADMIN", "incident.approve")).toBe(true);
    expect(can("MEMBER", "incident.approve")).toBe(false);
    expect(can("VIEWER", "incident.approve")).toBe(false);
  });

  it("VIEWER is strictly read-only", () => {
    const viewerPerms: Array<Parameters<typeof can>[1]> = [
      "incident.read",
      "knowledge.read",
      "report.read",
      "settings.read",
    ];
    for (const p of viewerPerms) expect(can("VIEWER", p)).toBe(true);
    expect(can("VIEWER", "incident.investigate")).toBe(false);
    expect(can("VIEWER", "knowledge.write")).toBe(false);
    expect(can("VIEWER", "report.write")).toBe(false);
    expect(can("VIEWER", "member.manage")).toBe(false);
  });

  it("only OWNER can manage members", () => {
    expect(can("OWNER", "member.manage")).toBe(true);
    expect(can("ADMIN", "member.manage")).toBe(false);
  });

  it("every role can read incidents", () => {
    const roles: Role[] = ["OWNER", "ADMIN", "MEMBER", "VIEWER"];
    for (const r of roles) expect(can(r, "incident.read")).toBe(true);
  });
});
