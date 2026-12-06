FROM python:3.12-slim

# uv: a fast Python package manager (replaces pip + venv + pip-tools)
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

WORKDIR /app

# Copy only the dependency files first. Docker caches this layer,
# so changing your code doesn't reinstall every package.
COPY pyproject.toml uv.lock* ./
RUN uv sync --no-dev --no-install-project

COPY alembic.ini ./
COPY migrations ./migrations
COPY app ./app

# Use the virtualenv's programs directly: no `uv run` process at runtime (saves memory
# on a 512 MB free server).
ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1

# Hosts like Render pass the port in $PORT; locally it's 8000.
# --proxy-headers: trust X-Forwarded-For from the host's proxy, so the rate limit sees the
# visitor's real IP instead of the proxy's.
EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
