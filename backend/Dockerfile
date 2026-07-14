FROM node:22.21.1-bookworm-slim AS web-build

WORKDIR /build/web

COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web/ ./
RUN npm run build


FROM python:3.13.14-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    APP_ENV=production \
    DATABASE_PATH=/app/data/paralife-ai.db \
    UPLOAD_DIR=/app/data/uploads

WORKDIR /app

RUN useradd --create-home --uid 10001 kendali

COPY backend/requirements.txt .
RUN python -m pip install --no-cache-dir --retries 10 --timeout 120 -r requirements.txt

COPY backend/app ./app
COPY --from=web-build /build/backend/app/static/web-app ./app/static/web-app

RUN mkdir -p /app/data/uploads /app/backups && chown -R kendali:kendali /app

USER kendali

EXPOSE 8000

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1 --log-level \"${LOG_LEVEL:-info}\" --proxy-headers --forwarded-allow-ips \"${PROXY_TRUSTED_IPS:-127.0.0.1}\""]
