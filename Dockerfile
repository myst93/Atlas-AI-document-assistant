FROM node:22-alpine AS web-build

WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM ghcr.io/astral-sh/uv:latest AS uv

FROM python:3.14-slim AS app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    HF_HOME=/home/app/.cache/huggingface \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=uv /uv /uvx /bin/

WORKDIR /app

COPY backend/pyproject.toml backend/uv.lock /app/backend/
RUN uv sync --locked --no-dev --project /app/backend

RUN useradd --create-home --uid 10001 app

COPY --chown=app:app backend/__init__.py /app/backend/
COPY --chown=app:app backend/api/ /app/backend/api/
COPY --chown=app:app backend/src/ /app/backend/src/
COPY --chown=app:app backend/data/ /app/backend/data/
COPY --chown=app:app backend/faiss_store/ /app/backend/faiss_store/
COPY --from=web-build --chown=app:app /app/web/dist/ /app/web/dist/
RUN mkdir -p /app/backend/data/uploads /home/app/.cache/huggingface \
    && chown -R app:app /app/backend/data /app/backend/faiss_store /home/app/.cache

USER app

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD ["/app/backend/.venv/bin/python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/api/health', timeout=3)"]

CMD ["/app/backend/.venv/bin/uvicorn", "backend.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
