#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
SCRIPT_DIR="$ROOT_DIR/scripts"

bash "$SCRIPT_DIR/engine-init.sh" >/dev/null

cd "$ROOT_DIR/api"
echo "Starting AI Virtual Company API in foreground..."
echo "Root:   $ROOT_DIR"
echo "Config: $ROOT_DIR/.runtime/config/openclaw.json"
echo "Press Ctrl+C to stop."
exec node --import tsx server.ts
