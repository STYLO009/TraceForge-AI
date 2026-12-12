"""In-process token-bucket rate limiting.

Limits are configured via env (see .env.example). Buckets are keyed by
client identity (user id when available, else remote IP) + route class.
For multi-instance deployments swap this for a Redis-backed bucket — the
interface stays the same.
"""

import time
from dataclasses import dataclass, field
from threading import Lock

from fastapi import HTTPException, Request, status

from app.core.config import settings


@dataclass
class _Bucket:
    tokens: float
    updated_at: float


@dataclass
class RateLimiter:
    """Token bucket: `max` requests per `window_sec`, refilled continuously."""

    max_requests: int
    window_sec: int
    _buckets: dict[tuple[str, str], _Bucket] = field(default_factory=dict)
    _lock: Lock = field(default_factory=Lock)

    def _refill(self, bucket: _Bucket, now: float) -> None:
        elapsed = now - bucket.updated_at
        refill = elapsed * (self.max_requests / self.window_sec)
        bucket.tokens = min(self.max_requests, bucket.tokens + refill)
        bucket.updated_at = now

    def check(self, key: str, route: str, cost: float = 1.0) -> tuple[bool, float]:
        """Consume tokens. Returns (allowed, retry_after_seconds)."""
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets.get((key, route))
            if bucket is None:
                bucket = _Bucket(tokens=float(self.max_requests), updated_at=now)
                self._buckets[(key, route)] = bucket
            self._refill(bucket, now)
            if bucket.tokens >= cost:
                bucket.tokens -= cost
                return True, 0.0
            deficit = cost - bucket.tokens
            retry_after = deficit * (self.window_sec / self.max_requests)
            return False, retry_after

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


auth_limiter = RateLimiter(settings.rate_limit_auth_max, settings.rate_limit_auth_window_sec)
ai_limiter = RateLimiter(settings.rate_limit_ai_max, settings.rate_limit_ai_window_sec)


def client_key(request: Request, scope: dict | None = None) -> str:
    """Stable identity for rate limiting: prefer authenticated user, else IP."""
    if scope and scope.get("user_id"):
        return f"user:{scope['user_id']}"
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return f"ip:{forwarded.split(',')[0].strip()}"
    return f"ip:{request.client.host if request.client else 'unknown'}"


def enforce(limiter: RateLimiter, request: Request, route: str, scope: dict | None = None) -> None:
    """Raise 429 with Retry-After when the bucket is empty."""
    allowed, retry_after = limiter.check(client_key(request, scope), route)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "rate_limited",
                "message": "Too many requests. Slow down and retry.",
                "retry_after_sec": round(retry_after, 2),
            },
            headers={"Retry-After": str(max(1, int(retry_after + 0.999)))},
        )
