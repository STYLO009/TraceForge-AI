/**
 * In-process token-bucket rate limiter for route handlers.
 * Auth routes are limited per-IP; AI proxy routes per-user.
 * Swap the Map for Redis when scaling horizontally (same interface).
 */

type Bucket = { tokens: number; updatedAt: number };

const buckets = new Map<string, Bucket>();

function check(key: string, max: number, windowSec: number, cost = 1): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { tokens: max, updatedAt: now };
    buckets.set(key, bucket);
  }
  // continuous refill
  const refill = ((now - bucket.updatedAt) / 1000) * (max / windowSec);
  bucket.tokens = Math.min(max, bucket.tokens + refill);
  bucket.updatedAt = now;

  if (bucket.tokens >= cost) {
    bucket.tokens -= cost;
    return { ok: true, retryAfter: 0 };
  }
  const retryAfter = Math.ceil(((cost - bucket.tokens) * windowSec) / max);
  return { ok: false, retryAfter };
}

export type LimitKind = "auth" | "ai";

const LIMITS: Record<LimitKind, { max: number; windowSec: number }> = {
  auth: {
    max: Number(process.env.RATE_LIMIT_AUTH_MAX ?? 10),
    windowSec: Number(process.env.RATE_LIMIT_AUTH_WINDOW_SEC ?? 60),
  },
  ai: {
    max: Number(process.env.RATE_LIMIT_AI_MAX ?? 60),
    windowSec: Number(process.env.RATE_LIMIT_AI_WINDOW_SEC ?? 60),
  },
};

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return "local";
}

/**
 * Enforce a rate limit; returns a 429 Response or null when allowed.
 * Usage: const limited = enforceRateLimit(req, "auth"); if (limited) return limited;
 */
export function enforceRateLimit(
  req: Request,
  kind: LimitKind,
  identity?: string,
): NextResponseLike | null {
  const { max, windowSec } = LIMITS[kind];
  const key = `${kind}:${identity ?? clientIp(req)}`;
  const { ok, retryAfter } = check(key, max, windowSec);
  if (ok) return null;
  return {
    status: 429,
    json: {
      error: {
        code: "rate_limited",
        message: "Too many requests. Please retry shortly.",
        retry_after_sec: retryAfter,
      },
    },
    headers: { "Retry-After": String(retryAfter) },
  };
}

interface NextResponseLike {
  status: number;
  json: unknown;
  headers: Record<string, string>;
}

/** Test helper: wipe all buckets. */
export function resetRateLimits(): void {
  buckets.clear();
}
