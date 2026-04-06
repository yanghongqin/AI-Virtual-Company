# AI Virtual Company 安全机制

## 概述

防止危险命令破坏项目文件，强制检查所有命令执行。

## 文件位置

```
AI-Virtual-Company_v2/scripts/
├── danger-check.sh      # Shell 危险检测
├── exec-wrapper.sh      # Shell 执行拦截器
├── danger-checker.ts    # TypeScript 危险检测
└── README.md            # 本文件
```

## 使用方法

### 方法一：Shell 命令

```bash
# 直接检查
./scripts/danger-check.sh "rm -rf /"

# 安全执行
./scripts/exec-wrapper.sh "ls -la"
```

### 方法二：添加到 ~/.bashrc

```bash
# 添加函数
echo '
# AI Virtual Company 安全拦截
function ai-exec() {
    /home/yanghq/workspace/AI-Virtual-Company_v2/scripts/exec-wrapper.sh "$@"
}
' >> ~/.bashrc

source ~/.bashrc

# 使用
ai-exec "ls -la"
ai-exec "rm -rf /"  # 会被阻止
```

### 方法三：TypeScript/Node.js

```typescript
import { checkDanger } from './scripts/danger-checker';

const result = checkDanger('rm -rf /');
if (result.blocked) {
  console.log('命令被阻止:', result.message);
}
```

## 危险等级

| 等级 | 说明 | 行为 |
|------|------|------|
| 🔴 CRITICAL | 极度危险 | 禁止执行 |
| 🟠 HIGH | 高度危险 | 阻止执行 |
| 🟡 MEDIUM | 中度危险 | 记录警告 |
| 🟢 SAFE | 安全 | 正常执行 |

## 检测的危险命令

### 🔴 CRITICAL（禁止）
- `rm -rf /`, `rm -rf ~`, `rm -rf /home`
- `mkfs`, `dd if=... of=/dev/...`
- Fork 炸弹

### 🟠 HIGH（阻止）
- `rm -rf <目录>`
- `git clean -fd`, `git reset --hard`
- `DROP DATABASE`, `TRUNCATE TABLE`
- `curl ... | bash`

### 🟡 MEDIUM（记录）
- `rm <文件>`
- `kill -9`
- `docker rm -f`

## 日志位置

```
ai-company/档案室/logs/danger-YYYY-MM-DD.log
```

## 白名单

如需允许特定命令，创建 `scripts/allowed-commands.txt`，每行一个命令的 MD5 哈希：

```bash
echo "rm -rf ./node_modules" | md5sum | cut -d' ' -f1 >> scripts/allowed-commands.txt
```

## 测试

```bash
# 测试危险命令
./scripts/danger-check.sh "rm -rf /"
# 输出: 🚨 [CRITICAL] 检测到极度危险命令！

# 测试安全命令
./scripts/exec-wrapper.sh "echo 'Hello'"
# 输出: Hello
```

---

*创建时间: 2026-04-04*
*维护: 花枝鼠 🐹*