import { beforeEach, describe, expect, it, vi } from "vitest";
import { clientIp, enforceRateLimit, resetRateLimits } from "@/lib/rate-limit";

function req(ip?: string): Request {
  return new Request("http://localhost/api", {
    headers: ip ? { "x-forwarded-for": ip } : {},
  });
}

describe("rate limit", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.useRealTimers();
  });

  it("allows traffic under the limit", () => {
    for (let i = 0; i < 10; i++) {
      expect(enforceRateLimit(req("1.1.1.1"), "auth")).toBeNull();
    }
  });

  it("blocks the 11th request with 429 + Retry-After", () => {
    for (let i = 0; i < 10; i++) enforceRateLimit(req("2.2.2.2"), "auth");
    const blocked = enforceRateLimit(req("2.2.2.2"), "auth");
    expect(blocked).not.toBeNull();
    expect(blocked!.status).toBe(429);
    expect(blocked!.json).toMatchObject({ error: { code: "rate_limited" } });
    expect(Number(blocked!.headers["Retry-After"])).toBeGreaterThan(0);
  });

  it("isolates buckets per client IP", () => {
    for (let i = 0; i < 10; i++) enforceRateLimit(req("3.3.3.3"), "auth");
    expect(enforceRateLimit(req("3.3.3.3"), "auth")).not.toBeNull();
    expect(enforceRateLimit(req("4.4.4.4"), "auth")).toBeNull();
  });

  it("isolates auth and ai limits per identity", () => {
    for (let i = 0; i < 10; i++) enforceRateLimit(req("5.5.5.5"), "auth");
    expect(enforceRateLimit(req("5.5.5.5"), "auth")).not.toBeNull();
    expect(enforceRateLimit(req("5.5.5.5"), "ai")).toBeNull();
  });

  it("extracts the first forwarded IP", () => {
    expect(clientIp(req("9.9.9.9, 8.8.8.8"))).toBe("9.9.9.9");
    expect(clientIp(req())).toBe("local");
  });

  it("refills over time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    for (let i = 0; i < 10; i++) enforceRateLimit(req("6.6.6.6"), "auth");
    expect(enforceRateLimit(req("6.6.6.6"), "auth")).not.toBeNull();
    vi.advanceTimersByTime(61_000); // window passed -> full bucket
    expect(enforceRateLimit(req("6.6.6.6"), "auth")).toBeNull();
    vi.useRealTimers();
  });
});
