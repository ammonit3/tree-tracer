#!/usr/bin/env bash
# Canonical deploy: lint -> typecheck -> commit -> push.
# Vercel auto-deploys on push to main.

set -e

if [ -z "$1" ]; then
  echo "usage: ./ship.sh \"commit message\""
  exit 1
fi

# Clear stale lock from interrupted runs
if [ -f .git/index.lock ]; then
  echo "removing stale .git/index.lock"
  rm -f .git/index.lock
fi

echo "==> eslint"
npx eslint app lib

echo "==> tsc --noEmit"
npx tsc --noEmit

echo "==> git add / commit / push"
git add -A
git commit -m "$1"
git push origin main

echo "==> shipped. Vercel will build in ~60s."
