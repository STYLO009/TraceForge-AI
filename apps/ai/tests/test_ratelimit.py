"""Token-bucket rate limiter behavior."""

import time

from app.core.ratelimit import RateLimiter


def test_allows_up_to_max_then_blocks():
    limiter = RateLimiter(max_requests=3, window_sec=60)
    for _ in range(3):
        allowed, _ = limiter.check("ip:1.2.3.4", "auth")
        assert allowed
    allowed, retry_after = limiter.check("ip:1.2.3.4", "auth")
    assert not allowed
    assert retry_after > 0


def test_buckets_are_isolated_per_key_and_route():
    limiter = RateLimiter(max_requests=1, window_sec=60)
    assert limiter.check("a", "auth")[0]
    # different identity is unaffected
    assert limiter.check("b", "auth")[0]
    # different route for same identity is a separate bucket
    assert limiter.check("a", "ai")[0]
    assert not limiter.check("a", "auth")[0]


def test_refills_over_time():
    limiter = RateLimiter(max_requests=2, window_sec=1)
    assert limiter.check("k", "r")[0]
    assert limiter.check("k", "r")[0]
    assert not limiter.check("k", "r")[0]
    time.sleep(0.6)  # ~1.2 tokens refilled at 2/s
    assert limiter.check("k", "r")[0]
