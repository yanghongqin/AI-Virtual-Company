#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/engine-env.sh"

echo "Root:   $ROOT_DIR"
echo "Config: $OPENCLAW_CONFIG_PATH"
echo "Logs:   $API_LOG_FILE"

if [[ -f "$PID_FILE" ]]; then
  pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ -n "${pid:-}" ]] && kill -0 "$pid" 2>/dev/null; then
    echo "Status: running (pid=$pid)"
    exit 0
  fi
fi

echo "Status: stopped"
