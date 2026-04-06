#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUNTIME_DIR="$ROOT_DIR/.runtime"
RUN_DIR="$RUNTIME_DIR/run"
LOG_DIR="$RUNTIME_DIR/logs"
CONFIG_DIR="$RUNTIME_DIR/config"

PID_FILE="$RUN_DIR/api.pid"
API_LOG_FILE="$LOG_DIR/api-server.log"
OPENCLAW_CONFIG_FILE="$CONFIG_DIR/openclaw.json"

export ROOT_DIR RUNTIME_DIR RUN_DIR LOG_DIR CONFIG_DIR
export PID_FILE API_LOG_FILE OPENCLAW_CONFIG_FILE

# 统一运行环境变量（全部锁定到 AI-Virtual-Company 主目录）
export AI_COMPANY_HOST="${AI_COMPANY_HOST:-127.0.0.1}"
export AI_COMPANY_PORT="${AI_COMPANY_PORT:-3100}"
export API_BASE_URL="${API_BASE_URL:-http://127.0.0.1:${AI_COMPANY_PORT}}"
export OPENCLAW_CONFIG_PATH="${OPENCLAW_CONFIG_PATH:-$OPENCLAW_CONFIG_FILE}"
export COMPANY_CONFIG_PATH="${COMPANY_CONFIG_PATH:-$ROOT_DIR/ai-company/company.yaml}"

export OPENCLAW_PATH="${OPENCLAW_PATH:-$ROOT_DIR/.openclaw-home}"
export WORKSPACE_PATH="${WORKSPACE_PATH:-$ROOT_DIR}"
export ARCHIVE_PATH="${ARCHIVE_PATH:-$ROOT_DIR/ai-company/档案室/archives}"
export LOG_PATH="${LOG_PATH:-$ROOT_DIR/ai-company/档案室/logs}"
