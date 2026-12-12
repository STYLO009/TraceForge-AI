import { describe, expect, it } from "vitest";
import { formatZodError, loginSchema, registerSchema } from "@/lib/validation";

describe("validation", () => {
  it("accepts a strong registration payload", () => {
    const parsed = registerSchema.safeParse({
      name: "Ada Lovelace",
      email: "Ada@Example.COM ",
      password: "Str0ngPass!w",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("ada@example.com"); // normalized
    }
  });

  it("rejects weak passwords with actionable messages", () => {
    const parsed = registerSchema.safeParse({
      name: "Ada",
      email: "ada@example.com",
      password: "short",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const err = formatZodError(parsed.error);
      expect(err.code).toBe("validation_error");
      expect(err.details.length).toBeGreaterThan(0);
    }
  });

  it("rejects invalid emails", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
  });

  it("trims and lowercases emails", () => {
    const parsed = loginSchema.safeParse({ email: "  USER@Domain.io ", password: "secret" });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.email).toBe("user@domain.io");
  });
});
