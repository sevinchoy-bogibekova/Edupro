# ---------- 1. Frontend (Vite SPA) ----------
FROM node:22-slim AS web

RUN npm install -g pnpm@11

WORKDIR /app

# Workspace manifestlari
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json tsconfig.json ./
COPY lib/api-client-react/package.json ./lib/api-client-react/
COPY lib/api-zod/package.json ./lib/api-zod/
COPY lib/api-spec/package.json ./lib/api-spec/
COPY lib/artifacts/lms/package.json ./lib/artifacts/lms/
COPY lib/artifacts/api-server/package.json ./lib/artifacts/api-server/
COPY lib/db/package.json ./lib/db/

RUN pnpm install --frozen-lockfile

# Manba fayllar
COPY lib ./lib

RUN PORT=5000 BASE_PATH=/ NODE_ENV=production \
    pnpm --filter @workspace/lms build

# ---------- 2. Backend (Django + gunicorn) ----------
FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=5000 \
    BASE_PATH=/

WORKDIR /app

COPY lib/artifacts/api-server/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY lib/artifacts/api-server ./api-server
COPY lib/db/drizzle ./schema
COPY --from=web /app/lib/artifacts/lms/dist ./lms/dist

WORKDIR /app/api-server

EXPOSE 5000

CMD ["sh", "-c", "python manage.py migrate --run-syncdb && python manage.py ensure_schema && python manage.py ensure_owner && gunicorn edupro.wsgi:application --bind 0.0.0.0:${PORT:-5000} --workers 2 --timeout 120"]
