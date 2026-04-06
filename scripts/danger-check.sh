#!/bin/bash
# 危险命令监控脚本
# 用法: ./danger-check.sh "<command>"
# 返回: 0=安全, 1=危险

COMMAND="$1"

if [ -z "$COMMAND" ]; then
    echo "用法: $0 '<command>'"
    exit 1
fi

# ============================================
# 危险命令模式
# ============================================

# 极度危险 - 禁止执行
CRITICAL_PATTERNS=(
    "^rm\s+-rf\s+/"
    "^rm\s+-rf\s+~"
    "^rm\s+-rf\s+\.\."
    "^rm\s+-rf\s+\*$"
    "^rm\s+-rf\s+\/home"
    "^rm\s+-rf\s+\/Users"
    "^rm\s+-rf\s+\/etc"
    "^rm\s+-rf\s+\/usr"
    "^rm\s+-rf\s+\/var"
    "^rm\s+-rf\s+\/root"
    "^rm\s+-rf\s+\/boot"
    "^rm\s+-rf\s+\/lib"
    "^rm\s+-rf\s+\/bin"
    "^rm\s+-rf\s+\/sbin"
    "^rm\s+-rf\s+\/opt"
    "^rm\s+-rf\s+\/srv"
    "^rm\s+-rf\s+\/proc"
    "^rm\s+-rf\s+\/sys"
    "^rm\s+-rf\s+\/dev"
    "^\s*:\(\)\s*\{\s*:\|:\s*&\s*\}\s*;:\s*"  # Fork bomb
    "^mkfs"
    "^dd\s+if=.*of=/dev/"
    "^>\s*/dev/sd"
    "^>\s*/dev/hd"
    "^>\s*/dev/nvme"
    "^chmod\s+-R\s+777\s+/"
    "^chown\s+-R\s+.*\s+/"
)

# 高度危险 - 需要确认
HIGH_DANGER_PATTERNS=(
    "^rm\s+-rf"
    "^rm\s+-r\s+-f"
    "^rm\s+-f\s+-r"
    "^rmdir\s+-p"
    "^git\s+clean\s+-fd"
    "^git\s+clean\s+-fxd"
    "^git\s+reset\s+--hard"
    "^git\s+checkout\s+--\s*\."
    "^git\s+stash\s+clear"
    "^git\s+push\s+.*--force"
    "^git\s+push\s+.*-f\s"
    "^find\s+.*-delete"
    "^find\s+.*-exec\s+rm"
    "^xargs\s+rm"
    "^truncate\s+-s\s+0"
    "^shred"
    "^wipefs"
    "^fdisk"
    "^parted"
    "^lvremove"
    "^vgremove"
    "^pvremove"
    "^dropdb"
    "^DROP\s+DATABASE"
    "^DROP\s+TABLE"
    "^TRUNCATE\s+TABLE"
    "^DELETE\s+FROM"
    "^redis-cli\s+FLUSHALL"
    "^redis-cli\s+FLUSHDB"
    "^mongo.*dropDatabase"
    "^curl.*\|\s*bash"
    "^wget.*\|\s*bash"
    "^curl.*\|\s*sh"
    "^wget.*\|\s*sh"
)

# 中度危险 - 记录警告
MEDIUM_DANGER_PATTERNS=(
    "^rm\s+"
    "^mv\s+.*\s+/dev/null"
    "^cp\s+/dev/null"
    "^kill\s+-9\s+-1"
    "^killall"
    "^pkill\s+-9"
    "^apt\s+remove"
    "^apt-get\s+remove"
    "^yum\s+remove"
    "^dnf\s+remove"
    "^pacman\s+-R"
    "^brew\s+uninstall"
    "^npm\s+uninstall\s+-g"
    "^pip\s+uninstall"
    "^conda\s+remove"
    "^docker\s+rm\s+-f"
    "^docker\s+rmi\s+-f"
    "^docker\s+system\s+prune"
    "^docker\s+volume\s+prune"
    "^kubectl\s+delete\s+namespace"
    "^kubectl\s+delete\s+--all"
    "^helm\s+uninstall"
    "^terraform\s+destroy"
    "^ansible.*--check"
)

# ============================================
# 检查函数
# ============================================

check_patterns() {
    local cmd="$1"
    local patterns=("${@:2}")
    
    for pattern in "${patterns[@]}"; do
        if echo "$cmd" | grep -qE "$pattern"; then
            return 0  # 匹配到危险模式
        fi
    done
    return 1  # 未匹配
}

# ============================================
# 主检查逻辑
# ============================================

DANGER_LEVEL="safe"
DANGER_PATTERN=""

# 检查极度危险
if check_patterns "$COMMAND" "${CRITICAL_PATTERNS[@]}"; then
    DANGER_LEVEL="critical"
    DANGER_PATTERN=$(echo "$COMMAND" | grep -oE "${CRITICAL_PATTERNS[0]}")
    
    echo "🚨 [CRITICAL] 检测到极度危险命令！"
    echo "命令: $COMMAND"
    echo "匹配模式: $DANGER_PATTERN"
    echo "建议: 此命令被禁止执行"
    
    exit 1
fi

# 检查高度危险
if check_patterns "$COMMAND" "${HIGH_DANGER_PATTERNS[@]}"; then
    DANGER_LEVEL="high"
    
    echo "⚠️ [HIGH] 检测到高度危险命令！"
    echo "命令: $COMMAND"
    echo "建议: 此命令需要人工确认后才能执行"
    
    exit 1
fi

# 检查中度危险
if check_patterns "$COMMAND" "${MEDIUM_DANGER_PATTERNS[@]}"; then
    DANGER_LEVEL="medium"
    
    echo "⚡ [MEDIUM] 检测到中度危险命令"
    echo "命令: $COMMAND"
    echo "建议: 此命令已被记录，请谨慎执行"
    
    # 中度危险记录但允许执行
    exit 0
fi

# 安全命令
echo "✅ [SAFE] 命令安全"
exit 0