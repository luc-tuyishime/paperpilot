"""Entry point. `uvicorn app.main:app` imports this file and serves `app`."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.agent.runtime import close_pools
from app.api.routes import agent, ask, documents, health, search
from app.core.config import Settings, get_settings
from app.core.ratelimit import RateLimiter, rate_limit_middleware

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield  # the app runs here
    close_pools()  # on shutdown: close the agent's database connections


def create_app(settings: Settings | None = None) -> FastAPI:
    """App factory: builds a fresh FastAPI app. Tests call it to get a clean instance."""
    settings = settings or get_settings()
    app = FastAPI(title=settings.app_name, version=settings.version, lifespan=lifespan)

    if settings.rate_limit_per_minute > 0:
        limiter = RateLimiter(settings.rate_limit_per_minute)
        app.middleware("http")(rate_limit_middleware(limiter))
    if settings.cors_origin_list:
        # Added last = outermost, so even a 429 answer carries the CORS headers
        # (otherwise the browser hides it and the front end only sees "network error").
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origin_list,
            allow_methods=["GET", "POST", "PATCH"],
            allow_headers=["Content-Type", "X-Access-Code"],
        )

    app.include_router(health.router)
    app.include_router(documents.router)
    app.include_router(search.router)
    app.include_router(ask.router)
    app.include_router(agent.router)
    return app


app = create_app()
