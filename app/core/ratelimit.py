"""A small per-visitor rate limit for a public demo.

Why: /ask, /agent and /documents spend Gemini quota. Without a limit, one visitor (or a bot)
could use the whole free quota in minutes.

How: a sliding window in memory. For each visitor (IP address) we keep the times of their recent
requests; if there are already `per_minute` in the last 60 s, the request is refused with 429.

Limits: memory is per process, so with several servers each one counts separately, and a
restart forgets everything. Fine for one small free server; with more servers, use Redis.
"""

import threading
import time
from collections import deque
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse

WINDOW = 60.0  # seconds


class RateLimiter:
    def __init__(self, per_minute: int, clock: Callable[[], float] = time.monotonic) -> None:
        self.per_minute = per_minute
        self.clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def retry_after(self, key: str) -> int:
        """Records a request. Returns 0 if allowed, else how many seconds to wait."""
        now = self.clock()
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= WINDOW:  # forget requests older than the window
                hits.popleft()
            if len(hits) >= self.per_minute:
                return max(1, int(WINDOW - (now - hits[0])) + 1)
            hits.append(now)
            if len(self._hits) > 10_000:  # don't grow forever: drop visitors with no recent hits
                self._hits = {k: v for k, v in self._hits.items() if v}
            return 0


LIMITED = ("/ask", "/agent", "/documents")


def client_key(request: Request) -> str:
    # Behind a host's proxy (Render), the visitor's IP is the first one in X-Forwarded-For.
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit_middleware(
    limiter: RateLimiter,
) -> Callable[[Request, Callable[[Request], Awaitable[Response]]], Awaitable[Response]]:
    async def middleware(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        # Only actions that cost something: POST/PATCH on the expensive routes. Reads are free.
        if request.method in ("POST", "PATCH") and request.url.path.startswith(LIMITED):
            wait = limiter.retry_after(client_key(request))
            if wait:
                return JSONResponse(
                    {"detail": f"Too many requests. Try again in {wait} seconds."},
                    status_code=429,
                    headers={"Retry-After": str(wait)},
                )
        return await call_next(request)

    return middleware
