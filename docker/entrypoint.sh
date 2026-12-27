#!/bin/sh
set -e

# Schema migrations run on every start: the app is single-user and the migrations are
# additive, so this keeps a deploy to "pull and restart".
echo "Running database migrations…"
alembic upgrade head

exec "$@"
