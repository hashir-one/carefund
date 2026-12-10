#!/bin/sh
set -e

echo "[CareFund] Running Prisma database migrations..."
attempt=0
until ./node_modules/.bin/prisma migrate deploy; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 15 ]; then
    echo "[CareFund] Failed to connect/migrate database after 15 attempts."
    exit 1
  fi
  echo "[CareFund] Waiting for PostgreSQL (attempt $attempt/15)..."
  sleep 2
done

echo "[CareFund] Running idempotent seed..."
./node_modules/.bin/tsx prisma/seed.ts

echo "[CareFund] Starting Next.js standalone server on port ${PORT:-3000}..."
exec node server.js
