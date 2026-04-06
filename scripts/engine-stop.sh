#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/engine-env.sh"

detect_port_pid() {
  ss -ltnp "sport = :${AI_COMPANY_PORT}" 2>/dev/null | awk -F 'pid=' 'NR>1 && NF>1 {split($2,a,","); print a[1]; exit}'
}

if [[ ! -f "$PID_FILE" ]]; then
  port_pid="$(detect_port_pid || true)"
  if [[ -n "${port_pid:-}" ]] && kill -0 "$port_pid" 2>/dev/null; then
    kill "$port_pid"
    sleep 1
    if kill -0 "$port_pid" 2>/dev/null; then
      kill -9 "$port_pid" 2>/dev/null || true
    fi
    echo "API stopped by port detection (pid=$port_pid)."
    exit 0
  fi
  echo "API is not running (pid file missing)."
  exit 0
fi

pid="$(cat "$PID_FILE" 2>/dev/null || true)"
if [[ -z "${pid:-}" ]]; then
  rm -f "$PID_FILE"
  echo "Stale pid file removed."
  exit 0
fi

if kill -0 "$pid" 2>/dev/null; then
  kill "$pid"
  sleep 1
  if kill -0 "$pid" 2>/dev/null; then
    kill -9 "$pid" 2>/dev/null || true
  fi
  echo "API stopped (pid=$pid)."
else
  echo "Process not found (pid=$pid), cleaning stale pid file."
fi

rm -f "$PID_FILE"
