#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/engine-env.sh"

bash "$SCRIPT_DIR/engine-init.sh" >/dev/null

detect_port_pid() {
  ss -ltnp "sport = :${AI_COMPANY_PORT}" 2>/dev/null | awk -F 'pid=' 'NR>1 && NF>1 {split($2,a,","); print a[1]; exit}'
}

if [[ -f "$PID_FILE" ]]; then
  old_pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ -n "${old_pid:-}" ]] && kill -0 "$old_pid" 2>/dev/null; then
    echo "API already running (pid=$old_pid)"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

port_pid="$(detect_port_pid || true)"
if [[ -n "${port_pid:-}" ]] && kill -0 "$port_pid" 2>/dev/null; then
  echo "$port_pid" > "$PID_FILE"
  echo "API already running on port ${AI_COMPANY_PORT} (pid=$port_pid)"
  echo "  log: $API_LOG_FILE"
  exit 0
fi

cd "$ROOT_DIR/api"
nohup node --import tsx server.ts >>"$API_LOG_FILE" 2>&1 &
new_pid=$!
echo "$new_pid" > "$PID_FILE"

sleep 1
if kill -0 "$new_pid" 2>/dev/null; then
  echo "API started."
  echo "  pid: $new_pid"
  echo "  url: http://${AI_COMPANY_HOST}:${AI_COMPANY_PORT}"
  echo "  log: $API_LOG_FILE"
else
  echo "API failed to start. Check log: $API_LOG_FILE"
  exit 1
fi
