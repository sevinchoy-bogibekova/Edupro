#!/usr/bin/env bash
# EduPro LMS — first-time setup script
# Run this once after importing the project or after resetting the database.
#
# Usage:
#   bash setup.sh          # install deps + push schema + seed data
#   bash setup.sh --seed   # skip install, only push schema + seed
set -e

SEED_ONLY=false
for arg in "$@"; do
  [[ "$arg" == "--seed" ]] && SEED_ONLY=true
done

echo "=== EduPro LMS Setup ==="

if [ "$SEED_ONLY" = false ]; then
  echo "→ Installing dependencies..."
  pnpm install
fi

echo "→ Pushing database schema..."
pnpm --filter @workspace/db push

echo "→ Seeding test data..."
pnpm --filter @workspace/api-server seed

echo ""
echo "✅ Setup complete. Test accounts:"
echo "   admin   / Admin@12345"
echo "   teacher / Teacher@12345"
echo "   student / Student@12345"
echo "   parent  / Parent@12345"
echo ""
echo "Workflows start automatically. Open the Preview pane to see the app."
