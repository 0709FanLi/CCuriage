#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Run migrations inside the running backend container.
exec docker compose exec -T backend alembic upgrade head

