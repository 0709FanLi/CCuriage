#!/usr/bin/env bash
set -euo pipefail

# One-click production deploy (in-place) to /opt/ccuriage (content.curiage.com).
#
# Why in-place:
# - The server is already running the project from /opt/ccuriage (no releases/current yet).
# - In-place deploy keeps paths stable and provides rollback by snapshotting config + assets.
#
# Includes:
# - Build frontend locally (Vite production build)
# - Package frontend dist + backend source (disable macOS AppleDouble files)
# - Upload to server /opt/ccuriage/.incoming/<timestamp>
# - Snapshot current state to /opt/ccuriage/.rollback/<timestamp>
# - Replace files, docker compose up, run alembic upgrade head, health checks
# - On failure: restore snapshot and restart

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_DIR="/opt/ccuriage"
DOMAIN_HOST="content.curiage.com"
DOMAIN_URL="https://${DOMAIN_HOST}"
CERT_RENEW_THRESHOLD_DAYS=30

log() { printf '%s\n' "$*"; }
die() { log "[ERROR] $*"; exit 1; }

need_cmd() { command -v "$1" >/dev/null 2>&1 || die "missing command: $1"; }

load_env_var() {
  local key="$1"
  local file="${REPO_ROOT}/.env"
  [[ -f "${file}" ]] || die ".env not found in repo root"
  python3 - <<PY
from pathlib import Path
key = "${key}"
text = Path("${file}").read_text(encoding="utf-8")
for line in text.splitlines():
    s = line.strip()
    if not s or s.startswith("#"):
        continue
    if s.startswith(key + "="):
        v = s.split("=", 1)[1].strip().strip('"').strip("'")
        print(v)
        break
PY
}

check_local() {
  need_cmd sshpass
  need_cmd ssh
  need_cmd scp
  need_cmd tar
  need_cmd npm
  need_cmd python3
}

build_frontend() {
  local ver_file="${REPO_ROOT}/VERSION"
  if [[ ! -f "${ver_file}" ]]; then
    echo "1.0" > "${ver_file}"
  fi
  local current_ver=$(cat "${ver_file}")
  local new_ver=$(awk "BEGIN {printf \"%.1f\", $current_ver + 0.1}")
  echo "$new_ver" > "${ver_file}"
  log "[INFO] Bumped version to ${new_ver}"
  export VITE_APP_VERSION="${new_ver}"

  log "[INFO] building frontend with VITE_APP_VERSION=${new_ver}..."
  (cd "${REPO_ROOT}/frontend" && VITE_APP_VERSION="${new_ver}" npm -s run build)
}

make_backend_env() {
  local jwt_secret="$1"
  local out_file="$2"
  local env_path="${REPO_ROOT}/.env"

  python3 - "$out_file" "$jwt_secret" "$env_path" <<'PY'
from __future__ import annotations

import re
import sys
from pathlib import Path

out_file = sys.argv[1]
jwt_secret = sys.argv[2]
env_file = sys.argv[3]

env_path = Path(env_file)
out_path = Path(out_file)

allow = {
    "MYSQL_DATABASE",
    "MYSQL_USER",
    "MYSQL_PASSWORD",
    "MYSQL_ROOT_PASSWORD",
    "DASHSCOPE_API_KEY",
    "QWEN_BASE_URL",
    "QWEN_VL_MODEL",
    "QWEN_VL_TIMEOUT_SECONDS",
    "QWEN_VL_FPS",
    "DEEP_SEEK",
    "GRSAI_KEY",
    "OSS_ACCESS_KEY_ID",
    "OSS_ACCESS_KEY_SECRET",
    "OSS_ENDPOINT",
    "OSS_BUCKET_NAME",
    "COZE_API_KEY",
    "COZE_WORKFLOW_ID",
    "MEDEO_API_KEY",
    "TEMPLATE_API_KEY",
    "VOLC_ACCESS_KEY_ID",
    "VOLC_SECRET_ACCESS_KEY",
    "VOLC_SERVICE_ID",
    "VOLC_CHECK_URL",
    "VOLC_CALLBACK_URL",
    "VOLC_CALLBACK_PROD_URL",
    "VOLC_SIGN_REGION",
    "VOLC_SIGN_SERVICE",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USERNAME",
    "SMTP_PASSWORD",
    "SMTP_FROM",
    "SMTP_SSL",
    "SMTP_STARTTLS",
}

text = env_path.read_text(encoding="utf-8")
kv: dict[str, str] = {}

for line in text.splitlines():
    s = line.strip()
    if not s or s.startswith("#"):
        continue
    if "=" not in s:
        continue
    k, v = s.split("=", 1)
    k = k.strip()
    v = v.strip()
    v = re.sub(r'^(["\'])(.*)\\1$', r"\\2", v)
    if k in allow and v:
        kv[k] = v

lines = [f"APP_JWT_SECRET={jwt_secret}"]
for k in sorted(kv.keys()):
    lines.append(f"{k}={kv[k]}")

out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
print("backend.env written:", out_path)
PY
}

make_compose_env() {
  local out_file="$1"
  local env_path="${REPO_ROOT}/.env"

  python3 - "$out_file" "$env_path" <<'PY'
from __future__ import annotations

import re
import sys
from pathlib import Path

out_file = sys.argv[1]
env_file = sys.argv[2]

env_path = Path(env_file)
out_path = Path(out_file)

allow = {
    "MYSQL_DATABASE",
    "MYSQL_USER",
    "MYSQL_PASSWORD",
    "MYSQL_ROOT_PASSWORD",
}

text = env_path.read_text(encoding="utf-8")
kv: dict[str, str] = {}

for line in text.splitlines():
    s = line.strip()
    if not s or s.startswith("#"):
        continue
    if "=" not in s:
        continue
    k, v = s.split("=", 1)
    k = k.strip()
    v = v.strip()
    v = re.sub(r'^(["\'])(.*)\\1$', r"\\2", v)
    if k in allow and v:
        # Compose interpolation uses $VAR / ${VAR}. Escape to keep literal $.
        kv[k] = v.replace("$", "$$")

lines: list[str] = []
for k in sorted(kv.keys()):
    lines.append(f"{k}={kv[k]}")

out_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
print("compose env written:", out_path)
PY
}

deploy() {
  local server_ip server_user server_password
  server_ip="$(load_env_var SERVER_IP)"
  server_user="$(load_env_var SERVER_USER)"
  server_password="$(load_env_var SERVER_PASSWORD)"
  [[ -n "${server_ip}" && -n "${server_user}" && -n "${server_password}" ]] || die "SERVER_* not set in .env"

  local ts
  ts="$(date +%Y%m%d_%H%M%S)"
  local tmp_dir
  tmp_dir="$(mktemp -d)"
  trap "rm -rf '${tmp_dir}'" EXIT

  # Reuse existing JWT secret if present on server to avoid logging users out.
  log "[INFO] fetching current APP_JWT_SECRET (if any)..."
  local current_jwt_secret=""
  current_jwt_secret="$(
    sshpass -p "${server_password}" ssh -o StrictHostKeyChecking=no -o ConnectTimeout=10 "${server_user}@${server_ip}" \
      "set -euo pipefail; (grep -m1 '^APP_JWT_SECRET=' ${DEPLOY_DIR}/backend.env 2>/dev/null || true) | head -n1 | cut -d= -f2-" \
      2>/dev/null || true
  )"
  if [[ -z "${current_jwt_secret}" ]]; then
    current_jwt_secret="$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"
    log "[WARN] no existing APP_JWT_SECRET found; generated a new one (first deploy)."
  else
    log "[INFO] will reuse existing APP_JWT_SECRET."
  fi

  local backend_env_file="${tmp_dir}/backend.env"
  make_backend_env "${current_jwt_secret}" "${backend_env_file}"
  local compose_env_file="${tmp_dir}/compose.env"
  make_compose_env "${compose_env_file}"

  # Package artifacts (disable AppleDouble files on macOS)
  export COPYFILE_DISABLE=1
  export COPY_EXTENDED_ATTRIBUTES_DISABLE=1

  local fe_tgz="${tmp_dir}/frontend-dist.tgz"
  local be_tgz="${tmp_dir}/backend.tgz"

  log "[INFO] packaging artifacts..."
  tar -C "${REPO_ROOT}/frontend/dist" -czf "${fe_tgz}" .
  tar -C "${REPO_ROOT}" -czf "${be_tgz}" backend

  log "[INFO] uploading to server incoming dir..."
  sshpass -p "${server_password}" ssh -o StrictHostKeyChecking=no -o ConnectTimeout=10 "${server_user}@${server_ip}" \
    "set -euo pipefail; mkdir -p ${DEPLOY_DIR}/.incoming/${ts} ${DEPLOY_DIR}/.rollback/${ts}"

  sshpass -p "${server_password}" scp -o StrictHostKeyChecking=no "${fe_tgz}" "${server_user}@${server_ip}:${DEPLOY_DIR}/.incoming/${ts}/frontend-dist.tgz"
  sshpass -p "${server_password}" scp -o StrictHostKeyChecking=no "${be_tgz}" "${server_user}@${server_ip}:${DEPLOY_DIR}/.incoming/${ts}/backend.tgz"
  sshpass -p "${server_password}" scp -o StrictHostKeyChecking=no "${REPO_ROOT}/docker-compose.prod.yml" "${server_user}@${server_ip}:${DEPLOY_DIR}/.incoming/${ts}/docker-compose.prod.yml"
  sshpass -p "${server_password}" scp -o StrictHostKeyChecking=no "${REPO_ROOT}/deploy/frontend-nginx.conf" "${server_user}@${server_ip}:${DEPLOY_DIR}/.incoming/${ts}/frontend-nginx.conf"
  sshpass -p "${server_password}" scp -o StrictHostKeyChecking=no "${backend_env_file}" "${server_user}@${server_ip}:${DEPLOY_DIR}/.incoming/${ts}/backend.env"
  if [[ -s "${compose_env_file}" ]]; then
    sshpass -p "${server_password}" scp -o StrictHostKeyChecking=no "${compose_env_file}" "${server_user}@${server_ip}:${DEPLOY_DIR}/.incoming/${ts}/.env"
  else
    log "[INFO] compose env empty; skip uploading .env (keep server current)."
  fi

  log "[INFO] applying update on server (with rollback snapshot)..."
  sshpass -p "${server_password}" ssh -o StrictHostKeyChecking=no -o ConnectTimeout=10 "${server_user}@${server_ip}" \
    "bash -seuo pipefail" <<EOF
export COMPOSE_PROJECT_NAME=ccuriage
DEPLOY="${DEPLOY_DIR}"
TS="${ts}"
INCOMING="\${DEPLOY}/.incoming/\${TS}"
ROLLBACK="\${DEPLOY}/.rollback/\${TS}"
DOMAIN_HOST="${DOMAIN_HOST}"
CERT_RENEW_THRESHOLD_DAYS="${CERT_RENEW_THRESHOLD_DAYS}"

rollback() {
  echo "[WARN] rollback..."
  # Restore previous files if snapshot exists.
  if [[ -d "\${ROLLBACK}/frontend-dist" ]]; then
    rm -rf "\${DEPLOY}/frontend-dist" "\${DEPLOY}/backend" "\${DEPLOY}/deploy"
    cp -a "\${ROLLBACK}/frontend-dist" "\${DEPLOY}/frontend-dist"
    cp -a "\${ROLLBACK}/backend" "\${DEPLOY}/backend"
    cp -a "\${ROLLBACK}/deploy" "\${DEPLOY}/deploy"
    cp -a "\${ROLLBACK}/docker-compose.prod.yml" "\${DEPLOY}/docker-compose.prod.yml" 2>/dev/null || true
    cp -a "\${ROLLBACK}/backend.env" "\${DEPLOY}/backend.env" 2>/dev/null || true
    cp -a "\${ROLLBACK}/.env" "\${DEPLOY}/.env" 2>/dev/null || true
  fi
  (cd "\${DEPLOY}" && docker compose -f docker-compose.prod.yml up -d --build) || true
}

trap rollback ERR

ensure_https_cert() {
  local cert_path="/etc/letsencrypt/live/\${DOMAIN_HOST}/fullchain.pem"
  local need_renew="0"

  if ! command -v certbot >/dev/null 2>&1; then
    echo "[WARN] certbot not found; skip cert auto-renew. install certbot to enable."
    return 0
  fi

  if [[ ! -f "\${cert_path}" ]]; then
    echo "[WARN] cert not found at \${cert_path}; skip renew in deploy script."
    return 0
  fi

  local check_seconds
  check_seconds=\$((CERT_RENEW_THRESHOLD_DAYS * 24 * 3600))
  if ! openssl x509 -checkend "\${check_seconds}" -noout -in "\${cert_path}" >/dev/null 2>&1; then
    need_renew="1"
  fi

  if [[ "\${need_renew}" == "1" ]]; then
    echo "[INFO] cert expires within \${CERT_RENEW_THRESHOLD_DAYS} days, renewing..."
    certbot renew --cert-name "\${DOMAIN_HOST}" --quiet --no-random-sleep-on-renew
  else
    echo "[INFO] cert valid for more than \${CERT_RENEW_THRESHOLD_DAYS} days."
  fi

  # Always try reload; harmless if cert unchanged, useful after renew.
  if command -v systemctl >/dev/null 2>&1; then
    systemctl reload nginx || true
  else
    service nginx reload || true
  fi
}

# Snapshot current
if [[ -d "\${DEPLOY}/frontend-dist" ]]; then
  cp -a "\${DEPLOY}/frontend-dist" "\${ROLLBACK}/frontend-dist"
  cp -a "\${DEPLOY}/backend" "\${ROLLBACK}/backend"
  cp -a "\${DEPLOY}/deploy" "\${ROLLBACK}/deploy"
  cp -a "\${DEPLOY}/docker-compose.prod.yml" "\${ROLLBACK}/docker-compose.prod.yml" 2>/dev/null || true
  cp -a "\${DEPLOY}/backend.env" "\${ROLLBACK}/backend.env" 2>/dev/null || true
  cp -a "\${DEPLOY}/.env" "\${ROLLBACK}/.env" 2>/dev/null || true
fi

mkdir -p "\${DEPLOY}/frontend-dist" "\${DEPLOY}/deploy"

# Replace config
cp -f "\${INCOMING}/docker-compose.prod.yml" "\${DEPLOY}/docker-compose.prod.yml"
cp -f "\${INCOMING}/backend.env" "\${DEPLOY}/backend.env"
cp -f "\${INCOMING}/frontend-nginx.conf" "\${DEPLOY}/deploy/frontend-nginx.conf"
if [[ -f "\${INCOMING}/.env" ]]; then
  cp -f "\${INCOMING}/.env" "\${DEPLOY}/.env"
fi

# Replace app files
rm -rf "\${DEPLOY}/frontend-dist" "\${DEPLOY}/backend"
mkdir -p "\${DEPLOY}/frontend-dist" "\${DEPLOY}/backend"
tar -xzf "\${INCOMING}/frontend-dist.tgz" -C "\${DEPLOY}/frontend-dist"
tar -xzf "\${INCOMING}/backend.tgz" -C "\${DEPLOY}"

# Clean macOS metadata if any
find "\${DEPLOY}" -type d -name "__MACOSX" -prune -exec rm -rf {} + || true
find "\${DEPLOY}" -type f -name "._*" -delete || true
find "\${DEPLOY}" -type f -name ".DS_Store" -delete || true

cd "\${DEPLOY}"
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml run --rm --no-deps backend bash -lc 'alembic upgrade head'
ensure_https_cert

# Health
curl -fsS http://127.0.0.1:8001/health >/dev/null
curl -fsS http://127.0.0.1:8002/healthz >/dev/null
curl -fsS http://127.0.0.1:8002/readyz >/dev/null
curl -kfsS ${DOMAIN_URL}/api/healthz >/dev/null

echo "[INFO] deploy ok: ${DOMAIN_URL}"
EOF

  log "[INFO] deploy completed: ${DOMAIN_URL}"
}

main() {
  cd "${REPO_ROOT}"
  check_local
  build_frontend
  deploy
}

main "$@"

