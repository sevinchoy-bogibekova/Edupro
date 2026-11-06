
#!/usr/bin/env bash
# EduPro LMS — single-command start: builds the frontend, then runs the
# Django backend which serves both the API (/api/...) and the built SPA.
#
# Usage:
#   bash run.sh               # build frontend + start server on :5000
#   bash run.sh --no-build    # skip the frontend build (use existing dist)
#   bash run.sh --push-db     # also apply DB schema changes (drizzle push)
#
# Eslatma: baza sxemasi (drizzle push) sukut bo'yicha ishga tushmaydi, chunki u
# mavjud jadval ma'lumotlarini o'chirish haqida interaktiv savol berishi mumkin.
# Sxemani yangilash kerak bo'lsa, ataylab --push-db bilan ishga tushiring.
set -e
 
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-5000}"
BUILD=true
PUSH_DB=false
for arg in "$@"; do
  [[ "$arg" == "--no-build" ]] && BUILD=false
  [[ "$arg" == "--push-db" ]] && PUSH_DB=true
done
 
if [ "$BUILD" = true ]; then
  if [ ! -d "$ROOT_DIR/node_modules" ]; then
    echo "→ Installing JS dependencies (pnpm install)..."
    pnpm install
  fi
  echo "→ Building frontend..."
  # Cap Node's heap so it fits inside Replit's container memory limit
  # instead of over-allocating (based on host RAM) and getting OOM-killed.
  # Override with BUILD_MEMORY_MB if your Repl has more/less RAM available.
  BUILD_MEMORY_MB="${BUILD_MEMORY_MB:-1536}"
  MSYS_NO_PATHCONV=1 PORT="$PORT" BASE_PATH="/" NODE_ENV=production \
    NODE_OPTIONS="--max-old-space-size=${BUILD_MEMORY_MB}" \
    pnpm --filter @workspace/lms build
fi
 
cd "$ROOT_DIR/lib/artifacts/api-server"
 
# Windows venvs put the interpreter under .venv/Scripts, POSIX under .venv/bin.
# Detect whichever layout exists so this works in Git Bash / WSL / Linux / Mac.
if [ -x ".venv/Scripts/python.exe" ]; then
  VENV_PY=".venv/Scripts/python.exe"
elif [ -x ".venv/bin/python" ]; then
  VENV_PY=".venv/bin/python"
else
  VENV_PY=""
fi
 
if [ -z "$VENV_PY" ] || ! "$VENV_PY" -c "import django" >/dev/null 2>&1; then
  echo "→ Creating Python virtualenv and installing backend dependencies..."
  if [ -z "$VENV_PY" ]; then
    python -m venv .venv
    if [ -x ".venv/Scripts/python.exe" ]; then
      VENV_PY=".venv/Scripts/python.exe"
    else
      VENV_PY=".venv/bin/python"
    fi
  fi
  env -u PIP_USER -u PIP_CONFIG_FILE "$VENV_PY" -m pip install --isolated -q -r requirements.txt
fi
 
if [ -z "$DATABASE_URL" ]; then
  if [ -f "$ROOT_DIR/.env" ]; then
    export $(grep -v '^#' "$ROOT_DIR/.env" | xargs)
  fi
fi
 
if [ -z "$DATABASE_URL" ]; then
  echo "⚠️  DATABASE_URL is not set. Set it in .env or your environment"
  echo "   (e.g. postgresql://user:pass@localhost:5432/edupro) before running."
  exit 1
fi
 
# Apply database schema (ixtiyoriy: faqat --push-db berilganda)
if [ "$PUSH_DB" = true ]; then
  echo "→ Applying database schema (Drizzle push)..."
  cd "$ROOT_DIR"
  pnpm --filter @workspace/db push
else
  echo "→ DB schema push o'tkazib yuborildi (kerak bo'lsa: bash run.sh --push-db)"
fi
 
# Apply Django's built-in migrations (auth, contenttypes, sessions — idempotent)
cd "$ROOT_DIR/lib/artifacts/api-server"
echo "→ Applying Django migrations..."
"$VENV_PY" manage.py migrate --run-syncdb 2>&1 | grep -v "^No migrations" || true
 
echo "→ Starting Django (API + frontend) on http://0.0.0.0:$PORT ..."
cd "$ROOT_DIR/lib/artifacts/api-server"
"$VENV_PY" manage.py runserver "0.0.0.0:$PORT"