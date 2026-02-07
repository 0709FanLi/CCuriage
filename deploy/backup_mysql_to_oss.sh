#!/usr/bin/env bash
set -euo pipefail

DEPLOY_DIR="/opt/ccuriage"
COMPOSE_FILE="${DEPLOY_DIR}/docker-compose.prod.yml"
ENV_FILE="${DEPLOY_DIR}/backend.env"
BACKUP_DIR="${DEPLOY_DIR}/backups"
LOG_FILE="${BACKUP_DIR}/backup.log"

mkdir -p "${BACKUP_DIR}"

if [[ ! -f "${COMPOSE_FILE}" ]]; then
  echo "[ERROR] compose file not found: ${COMPOSE_FILE}" | tee -a "${LOG_FILE}"
  exit 1
fi
if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERROR] env file not found: ${ENV_FILE}" | tee -a "${LOG_FILE}"
  exit 1
fi

# Load OSS configuration (no secrets in script)
set +u
source "${ENV_FILE}"
set -u

if [[ -z "${OSS_ACCESS_KEY_ID:-}" || -z "${OSS_ACCESS_KEY_SECRET:-}" || -z "${OSS_ENDPOINT:-}" || -z "${OSS_BUCKET_NAME:-}" ]]; then
  echo "[ERROR] OSS env not configured in ${ENV_FILE} (need OSS_ACCESS_KEY_ID/OSS_ACCESS_KEY_SECRET/OSS_ENDPOINT/OSS_BUCKET_NAME)" | tee -a "${LOG_FILE}"
  exit 1
fi

MYSQL_ROOT_PASSWORD="${MYSQL_ROOT_PASSWORD:-root}"

TS="$(date +%F_%H%M%S)"
LOCAL_FILE="${BACKUP_DIR}/ccuriage_${TS}.sql.gz"
OSS_KEY="backups/mysql/ccuriage_${TS}.sql.gz"
LOCAL_BASENAME="ccuriage_${TS}.sql.gz"

echo "[INFO] $(date -Is) starting backup -> ${LOCAL_FILE}" | tee -a "${LOG_FILE}"

# Logical backup
docker compose -f "${COMPOSE_FILE}" exec -T db \
  mysqldump -uroot -p"${MYSQL_ROOT_PASSWORD}" --single-transaction --routines --triggers --databases ccuriage \
  | gzip > "${LOCAL_FILE}"

BYTES="$(wc -c < "${LOCAL_FILE}" | tr -d ' ')"
if [[ "${BYTES}" -lt 1024 ]]; then
  echo "[ERROR] backup file too small (${BYTES} bytes), abort upload" | tee -a "${LOG_FILE}"
  exit 1
fi

echo "[INFO] $(date -Is) upload to OSS bucket=${OSS_BUCKET_NAME} key=${OSS_KEY} bytes=${BYTES}" | tee -a "${LOG_FILE}"

# Upload via backend image (already has oss2 dependency).
# Note: `docker compose run` does NOT inherit env from the calling shell by default,
# so we pass LOCAL_FILE/OSS_KEY explicitly and rely on backend.env for OSS_* vars.
OSS_KEY="${OSS_KEY}" LOCAL_BASENAME="${LOCAL_BASENAME}" docker compose -f "${COMPOSE_FILE}" run --rm -T --no-deps \
  -e OSS_KEY -e LOCAL_BASENAME \
  -v "${BACKUP_DIR}:/host_backups:ro" \
  backend python - <<'PY'
import os
import sys

import oss2

local_basename = os.environ.get("LOCAL_BASENAME", "")
local_file = f"/host_backups/{local_basename}" if local_basename else ""
endpoint = os.environ.get("OSS_ENDPOINT", "")
bucket_name = os.environ.get("OSS_BUCKET_NAME", "")
access_key_id = os.environ.get("OSS_ACCESS_KEY_ID", "")
access_key_secret = os.environ.get("OSS_ACCESS_KEY_SECRET", "")
oss_key = os.environ.get("OSS_KEY", "")

if not all([local_file, endpoint, bucket_name, access_key_id, access_key_secret, oss_key]):
    print("missing required env for upload", file=sys.stderr)
    sys.exit(2)

auth = oss2.Auth(access_key_id, access_key_secret)
bucket = oss2.Bucket(auth, endpoint, bucket_name)
bucket.put_object_from_file(oss_key, local_file)

# Verify exists
bucket.head_object(oss_key)
print("uploaded_ok", oss_key)
PY

echo "[INFO] $(date -Is) upload verified: oss://${OSS_BUCKET_NAME}/${OSS_KEY}" | tee -a "${LOG_FILE}"

# Retention: keep local backups for 30 days
find "${BACKUP_DIR}" -type f -name 'ccuriage_*.sql.gz' -mtime +30 -delete || true

echo "[INFO] $(date -Is) done" | tee -a "${LOG_FILE}"

