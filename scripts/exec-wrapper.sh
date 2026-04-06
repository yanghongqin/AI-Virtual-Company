#!/bin/bash
# OpenClaw exec 强制拦截器
# 在执行任何命令前强制检查

# ============================================
# 配置
# ============================================
SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DANGER_CHECK="$SCRIPTS_DIR/danger-check.sh"
LOG_FILE="$SCRIPTS_DIR/../ai-company/档案室/logs/danger-$(date +%Y-%m-%d).log"
ALLOWED_FILE="$SCRIPTS_DIR/allowed-commands.txt"

# ============================================
# 获取命令
# ============================================
COMMAND="$@"

if [ -z "$COMMAND" ]; then
    echo "用法: $0 <command>"
    exit 1
fi

# ============================================
# 强制检查
# ============================================
mkdir -p "$(dirname "$LOG_FILE")"

# 记录所有命令
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
echo "[$TIMESTAMP] [CHECK] $COMMAND" >> "$LOG_FILE"

# 执行危险检查（不使用 set -e，允许命令返回非零）
CHECK_RESULT=$("$DANGER_CHECK" "$COMMAND" 2>&1)
CHECK_EXIT=$?

# 记录检查结果
echo "$CHECK_RESULT" >> "$LOG_FILE"

# ============================================
# 阻止危险命令
# ============================================
if [ $CHECK_EXIT -ne 0 ]; then
    echo ""
    echo "========================================"
    echo "$CHECK_RESULT"
    echo "========================================"
    echo ""
    echo "❌ 此命令已被 AI-Virtual-Company 安全机制阻止！"
    echo "日志: $LOG_FILE"
    echo ""
    
    # 如果在白名单中，允许执行
    if [ -f "$ALLOWED_FILE" ]; then
        COMMAND_HASH=$(echo "$COMMAND" | md5sum | cut -d' ' -f1)
        if grep -q "$COMMAND_HASH" "$ALLOWED_FILE" 2>/dev/null; then
            echo "⚠️ 命令在白名单中，允许执行..."
            echo "[$TIMESTAMP] [WHITELIST] $COMMAND" >> "$LOG_FILE"
        else
            exit 126
        fi
    else
        exit 126
    fi
fi

# ============================================
# 执行命令
# ============================================
echo "[$TIMESTAMP] [EXEC] $COMMAND" >> "$LOG_FILE"

# 使用 eval 执行命令
eval "$COMMAND"
EXEC_EXIT=$?

# 记录执行结果
echo "[$TIMESTAMP] [DONE] exit=$EXEC_EXIT" >> "$LOG_FILE"

exit $EXEC_EXIT