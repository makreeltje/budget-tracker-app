# syntax=docker/dockerfile:1

# ---------------------------------------------------------------- frontend build
FROM node:22-alpine AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --------------------------------------------------------------------- runtime
FROM python:3.12-slim AS runtime

# Set by CI to the build number; stays "dev" for a local build.
ARG APP_VERSION=dev

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    APP_VERSION=${APP_VERSION}

LABEL org.opencontainers.image.version=${APP_VERSION}

WORKDIR /app

# libxml2/libxslt back lxml, which reads the HTML-table variant of the KNAB export.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libxml2 libxslt1.1 curl \
    && rm -rf /var/lib/apt/lists/*

# Installs exactly what uv.lock says, so two builds of the same code get the same
# packages. Without the project itself, so this layer stays cached until the lock changes.
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
COPY backend/pyproject.toml backend/uv.lock ./
ENV UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_PYTHON_DOWNLOADS=never \
    PATH=/opt/venv/bin:$PATH
RUN uv sync --frozen --no-dev --no-install-project --no-cache

COPY backend/app ./app
COPY backend/alembic ./alembic
COPY backend/alembic.ini ./
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

# The SPA is served by the API process, so one container covers the whole app.
COPY --from=frontend /build/dist ./static

RUN useradd --create-home --uid 10001 budget && chown -R budget:budget /app
USER budget

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS http://localhost:8000/api/health || exit 1

ENTRYPOINT ["entrypoint.sh"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
