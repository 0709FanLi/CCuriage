#!/usr/bin/env bash
set -euo pipefail

DEPLOY_DIR="/opt/ccuriage"
COMPOSE_FILE="${DEPLOY_DIR}/docker-compose.prod.yml"
ENV_FILE="${DEPLOY_DIR}/backend.env"
BACKUP_DIR="${DEPLOY_DIR}/backups"

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <oss_key_or_filename>"
  echo ""
  echo "Examples:"
  echo "  $0 backups/mysql/ccuriage_2026-02-01_231603.sql.gz"
  echo "  $0 ccuriage_2026-02-01_231603.sql.gz"
  exit 2
fi

INPUT="$1"

mkdir -p "${BACKUP_DIR}"

if [[ ! -f "${COMPOSE_FILE}" ]]; then
  echo "[ERROR] compose file not found: ${COMPOSE_FILE}"
  exit 1
fi
if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERROR] env file not found: ${ENV_FILE}"
  exit 1
fi

set +u
source "${ENV_FILE}"
set -u

if [[ -z "${OSS_ACCESS_KEY_ID:-}" || -z "${OSS_ACCESS_KEY_SECRET:-}" || -z "${OSS_ENDPOINT:-}" || -z "${OSS_BUCKET_NAME:-}" ]]; then
  echo "[ERROR] OSS env not configured in ${ENV_FILE} (need OSS_ACCESS_KEY_ID/OSS_ACCESS_KEY_SECRET/OSS_ENDPOINT/OSS_BUCKET_NAME)"
  exit 1
fi

MYSQL_ROOT_PASSWORD="${MYSQL_ROOT_PASSWORD:-root}"

if [[ "${INPUT}" == backups/* ]]; then
  OSS_KEY="${INPUT}"
  BASENAME="$(basename "${OSS_KEY}")"
else
  BASENAME="${INPUT}"
  OSS_KEY="backups/mysql/${BASENAME}"
fi

LOCAL_FILE="${BACKUP_DIR}/${BASENAME}"

echo "[WARN] This will RESTORE database 'ccuriage' from:"
echo "       oss://${OSS_BUCKET_NAME}/${OSS_KEY}"
echo "       into MySQL container (will overwrite data in target db)."
echo ""
read -r -p "Type RESTORE to continue: " CONFIRM
if [[ "${CONFIRM}" != "RESTORE" ]]; then
  echo "[INFO] cancelled."
  exit 0
fi

echo "[INFO] downloading from OSS -> ${LOCAL_FILE}"
OSS_KEY="${OSS_KEY}" LOCAL_BASENAME="${BASENAME}" docker compose -f "${COMPOSE_FILE}" run --rm -T --no-deps \
  -e OSS_KEY -e LOCAL_BASENAME \
  -v "${BACKUP_DIR}:/host_backups" \
  backend python - <<'PY'
import os
import sys

import oss2

endpoint = os.environ.get("OSS_ENDPOINT", "")
bucket_name = os.environ.get("OSS_BUCKET_NAME", "")
access_key_id = os.environ.get("OSS_ACCESS_KEY_ID", "")
access_key_secret = os.environ.get("OSS_ACCESS_KEY_SECRET", "")
oss_key = os.environ.get("OSS_KEY", "")
basename = os.environ.get("LOCAL_BASENAME", "")
local_file = f"/host_backups/{basename}" if basename else ""

if not all([endpoint, bucket_name, access_key_id, access_key_secret, oss_key, local_file]):
    print("missing required env for download", file=sys.stderr)
    sys.exit(2)

auth = oss2.Auth(access_key_id, access_key_secret)
bucket = oss2.Bucket(auth, endpoint, bucket_name)
bucket.get_object_to_file(oss_key, local_file)
print("download_ok", oss_key, "->", local_file)
PY

if [[ ! -f "${LOCAL_FILE}" ]]; then
  echo "[ERROR] download failed, file not found: ${LOCAL_FILE}"
  exit 1
fi

echo "[INFO] restoring into MySQL..."
gunzip -c "${LOCAL_FILE}" | docker compose -f "${COMPOSE_FILE}" exec -T db mysql -uroot -p"${MYSQL_ROOT_PASSWORD}"

echo "[INFO] restore done."

