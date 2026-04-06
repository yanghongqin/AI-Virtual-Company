#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/engine-env.sh"

mkdir -p "$(dirname "$API_LOG_FILE")"
touch "$API_LOG_FILE"

tail -n 120 -f "$API_LOG_FILE"
