#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env}"

API_HEALTH_URL="${API_HEALTH_URL:-http://localhost:5001/api/health}"
WS_URL="${WS_URL:-http://localhost:5001}"
VERCEL_HEALTH_URL="${VERCEL_HEALTH_URL:-}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

print_ok() {
  printf "${GREEN}[OK]${NC} %s\n" "$1"
}

print_warn() {
  printf "${YELLOW}[WARN]${NC} %s\n" "$1"
}

print_fail() {
  printf "${RED}[FAIL]${NC} %s\n" "$1"
}

require_cmd() {
  local cmd="$1"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    print_fail "Missing required command: $cmd"
    exit 1
  fi
}

load_env_file() {
  if [[ -f "$ENV_FILE" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "$ENV_FILE"
    set +a
    print_ok "Loaded env file: $ENV_FILE"
  else
    print_warn "Env file not found at $ENV_FILE (using current shell env only)"
  fi
}

check_required_env() {
  local missing=0

  if [[ -z "${JUDGE0_API_KEY:-}" ]]; then
    print_fail "JUDGE0_API_KEY is missing"
    missing=1
  else
    print_ok "JUDGE0_API_KEY is set"
  fi

  if [[ -z "${REACT_APP_WEB_SOCKET_URL:-}" ]]; then
    print_warn "REACT_APP_WEB_SOCKET_URL is not set in env file"
  else
    print_ok "REACT_APP_WEB_SOCKET_URL is set"
  fi

  if [[ "$missing" -ne 0 ]]; then
    exit 1
  fi
}

check_http_health() {
  local url="$1"
  local label="$2"
  local response

  if ! response="$(curl -fsS --max-time 12 "$url")"; then
    print_fail "$label failed: $url"
    exit 1
  fi

  if [[ "$response" == *"\"status\":\"ok\""* ]]; then
    print_ok "$label is healthy: $url"
  else
    print_warn "$label responded but status marker not found: $url"
  fi
}

check_socket_handshake() {
  local base="$1"
  local handshake_url="${base%/}/socket.io/?EIO=4&transport=polling"
  local response

  if ! response="$(curl -fsS --max-time 12 "$handshake_url")"; then
    print_fail "Socket handshake failed: $handshake_url"
    exit 1
  fi

  if [[ "$response" == *"sid"* ]]; then
    print_ok "Socket handshake succeeded: $handshake_url"
  else
    print_warn "Socket endpoint responded, but handshake payload looked unexpected"
  fi
}

main() {
  echo "Running deploy checks from: $ROOT_DIR"
  require_cmd curl
  load_env_file
  check_required_env
  check_http_health "$API_HEALTH_URL" "Realtime/API health endpoint"
  check_socket_handshake "$WS_URL"

  if [[ -n "$VERCEL_HEALTH_URL" ]]; then
    check_http_health "$VERCEL_HEALTH_URL" "Vercel health endpoint"
  else
    print_warn "VERCEL_HEALTH_URL not provided, skipping remote health check"
  fi

  print_ok "All deploy checks passed."
}

main "$@"
