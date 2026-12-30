# =========================================================================
# Multi-stage Dockerfile для промышленного развёртывания ZAYCHICK 2.0
# Стек: FastAPI + PostgreSQL + React/Vite
# =========================================================================

# --- ЭТАП 1: Сборка фронтенда (React + Vite) ---
FROM node:22-alpine AS frontend-builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

COPY . .
RUN npm run build

# --- ЭТАП 2: Production Backend (FastAPI + Python 3.12) ---
FROM python:3.12-slim AS backend

WORKDIR /app/backend

# Установка системных зависимостей для сборки и healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Копируем исходный код бэкенда и миграции Alembic и устанавливаем пакет в production-режиме
COPY backend/ ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir . greenlet httpx && \
    apt-get purge -y --auto-remove build-essential && \
    rm -rf /var/lib/apt/lists/*

# Копируем собранный фронтенд (на случай прямой раздачи статики)
COPY --from=frontend-builder /app/dist /app/dist

ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH=/app/backend

EXPOSE 8000

# Healthcheck API и БД
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://127.0.0.1:8000/api/health || exit 1

# Запуск миграций, идемпотентный bootstrap первого администратора и запуск сервера FastAPI
CMD ["sh", "-c", "alembic upgrade head && python -m app.cli.bootstrap_admin && uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips='*'"]

# --- ЭТАП 3: Production Frontend & Reverse Proxy (Nginx + собранный SPA) ---
FROM nginx:alpine AS frontend

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend-builder /app/dist /usr/share/nginx/html

EXPOSE 80 443
CMD ["nginx", "-g", "daemon off;"]
