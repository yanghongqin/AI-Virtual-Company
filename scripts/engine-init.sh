#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/engine-env.sh"

mkdir -p "$RUN_DIR" "$LOG_DIR" "$CONFIG_DIR" "$OPENCLAW_PATH" "$ARCHIVE_PATH" "$LOG_PATH"

cat > "$OPENCLAW_CONFIG_FILE" <<EOF
{
  "executionPermissionMode": "approval_required",
  "openclawPath": "$OPENCLAW_PATH",
  "workspacePath": "$WORKSPACE_PATH",
  "archivePath": "$ARCHIVE_PATH",
  "logPath": "$LOG_PATH",
  "apiBaseUrl": "$API_BASE_URL",
  "defaultModel": "glm-5",
  "multiAgentEnabled": true,
  "archiveEnabled": true,
  "governanceEnabled": true
}
EOF

echo "Initialized runtime config:"
echo "  $OPENCLAW_CONFIG_FILE"
