#!/bin/sh
set -e

echo "[CareFund] Running Prisma database migrations..."
./node_modules/.bin/prisma migrate deploy

echo "[CareFund] Running idempotent seed..."
./node_modules/.bin/tsx prisma/seed.ts

echo "[CareFund] Starting Next.js standalone server on port ${PORT:-3000}..."
exec node server.js
