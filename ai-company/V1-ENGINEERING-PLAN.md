# AI Company V1 工程化改造方案

**目标**：把 AI Company 从"会调度"推进到"能稳定运行"，受约束、可验证、不会轻易上下文爆炸。

---

## 第一部分：现状判断

### 问题 1：工具输出限制（❌ 不存在）

**现状**：
- `subagent-spawn.ts` 有附件大小限制，但无通用输出截断
- `subagent-announce.ts` 有 `readLatestSubagentOutput` 但无系统性截断
- 文件读取、命令执行、子 agent 返回结果**直接进入主上下文**
- 无 `raw_output` / `truncated` / `summary` / `important_lines` 分层结构

**影响文件**：
- `ai-company/orchestrator.ts` - 直接消费子 agent 完整输出
- `ai-company/openclaw-integration.ts` - 无输出限制包装
- `src/agents/subagent-announce.ts` - 读取完整输出无摘要

**严重性**：🔴 **P0** - 上下文爆炸首要原因

---

### 问题 2：Orchestrator 角色收口（⚠️ 部分存在）

**现状**：
- `orchestrator.executeTask()` 已调用 `spawnSubagentDirect`（真执行）✅
- 但 Orchestrator 仍**直接持有完整结果**，无摘要层
- 无独立 Worker 层，执行逻辑散落在 `executeTask` 内
- 绩效/成本计算在 Orchestrator 内，职责过重

**影响文件**：
- `ai-company/orchestrator.ts` - 需剥离执行细节，只消费摘要
- `ai-company/performance-tracker.ts` - 应独立调用，非 Orchestrator 内部逻辑

**严重性**：🟡 **P1** - 架构清晰度问题

---

### 问题 3：统一验证入口（❌ 不存在）

**现状**：
- **完全缺失**
- 无 `syntax/lint/test/verify` 统一验证层
- 每个 Agent 可能各自跑验证命令
- 验证结果无结构化返回（`check_type` / `success` / `summary` / `key_failures`）

**影响文件**：
- 需新增 `ai-company/validator.ts`
- `ai-company/orchestrator.ts` - 需调用统一验证入口

**严重性**：🔴 **P0** - 质量保障缺失

---

### 问题 4：上下文压缩机制（⚠️ 部分存在）

**现状**：
- OpenClaw 底层有 auto-compaction，但**AI Company 层无主动管理**
- 无 `active context` / `archived context` / `summarized context` 区分
- 任务结束后详细过程仍挂在活跃上下文
- 无"只保留最近 N 轮原文，更早内容压缩为摘要"逻辑

**影响文件**：
- 需新增 `ai-company/context-manager.ts`
- `ai-company/event-log.ts` - 应支持上下文归档标记

**严重性**：🔴 **P0** - "一句话请求也超限"的根本原因

---

## 第二部分：改造方案

### 方向 1：工具输出限制

**目标**：所有工具输出必须经过截断/摘要层

**改造点**：
1. 新增 `ai-company/output-limiter.ts`：
   - `limitOutput(raw, options)` - 统一截断入口
   - 默认限制：文件读取 500 行/50KB，命令执行 1000 字符
   - 返回结构：`{ raw_output, truncated, summary, important_lines }`

2. 修改 `orchestrator.executeTask()`：
   - 调用 `limitOutput()` 处理子 agent 返回
   - Orchestrator 只消费 `summary`，不消费 `raw_output`

3. 修改 `openclaw-integration.ts`：
   - 包装 `read` / `exec` 工具调用
   - 自动应用输出限制

**调用链变化**：
```
子 agent 返回 → limitOutput() → { summary, important_lines } → Orchestrator
                              → { raw_output } → 归档文件（不进入上下文）
```

---

### 方向 2：Orchestrator 角色收口

**目标**：Orchestrator 只派单、汇总、验收，不直接干活

**改造点**：
1. 新增 `ai-company/worker-pool.ts`：
   - `executeWorkerTask(roleId, task)` - 真正执行逻辑
   - 负责调用 `spawnSubagentDirect`
   - 返回结构化结果（含摘要）

2. 重构 `orchestrator.executeTask()`：
   - 剥离执行逻辑到 `worker-pool.ts`
   - 只调用 `workerPool.execute()`
   - 只接收 `TaskResultSummary`（不含原始输出）

3. 绩效/成本计算外移：
   - `performance-tracker.recordTaskComplete()` 由 Worker 调用
   - Orchestrator 只读取最终状态

**调用链变化**：
```
Orchestrator.dispatchTask()
  → WorkerPool.execute()
    → spawnSubagentDirect()
    → limitOutput()
    → performanceTracker.record()
    → return TaskResultSummary
  → Orchestrator 只汇总摘要
```

---

### 方向 3：统一验证入口

**目标**：所有验证走统一层，结构化返回

**改造点**：
1. 新增 `ai-company/validator.ts`：
   - `runValidation(type, target, options)` - 统一验证入口
   - 支持类型：`syntax` / `lint` / `test` / `verify`
   - 返回结构：
     ```typescript
     {
       check_type: string,
       success: boolean,
       summary: string,
       key_failures: string[],
       raw_output_path?: string,  // 归档路径
       truncated_output?: string  // 截断输出（可选）
     }
     ```

2. 修改 `orchestrator.dispatchTask()`：
   - 任务完成后自动调用 `validator.run()`
   - 验证失败触发 `enforcementDepartment.recordError()`

3. 修改 `event-log.ts`：
   - 新增 `emitValidationCompleted()` 事件
   - 记录验证结果（不含大量原始日志）

**调用链变化**：
```
Worker 执行完成
  → Validator.run(type, target)
    → 执行验证命令（自动限长）
    → 写入归档文件
    → 返回结构化结果
  → EventLog.record()
  → PerformanceTracker.update()
```

---

### 方向 4：上下文压缩机制

**目标**：主动管理上下文，区分活跃/归档/摘要

**改造点**：
1. 新增 `ai-company/context-manager.ts`：
   - `compressContext(taskId, options)` - 压缩任务上下文
   - `archiveContext(taskId)` - 归档到文件
   - `getActiveContext(limit)` - 获取最近 N 轮原文
   - `getSummarizedContext(taskId)` - 获取摘要版本

2. 修改 `orchestrator.archiveTask()`：
   - 调用 `contextManager.compressContext()`
   - 详细过程写档，不长期挂上下文

3. 修改 `event-log.ts`：
   - 事件记录支持 `context_archived` 标记
   - 归档后事件不再计入活跃上下文

**调用链变化**：
```
任务完成
  → ContextManager.compressContext(taskId)
    → 保留最近 10 轮原文
    → 更早内容压缩为摘要
    → 工具输出只保留结论/定位点
  → 写入归档文件
  → 活跃上下文清理
```

---

## 第三部分：文件级清单

### 新增文件

| 文件 | 职责 |
|------|------|
| `ai-company/output-limiter.ts` | 工具输出截断/摘要统一层 |
| `ai-company/worker-pool.ts` | Worker 执行池，隔离 Orchestrator 与执行细节 |
| `ai-company/validator.ts` | 统一验证入口（syntax/lint/test/verify） |
| `ai-company/context-manager.ts` | 上下文压缩/归档管理 |
| `ai-company/V1-ENGINEERING-PLAN.md` | 本文档 |

### 修改文件

| 文件 | 修改内容 |
|------|----------|
| `ai-company/orchestrator.ts` | 剥离执行逻辑到 Worker，只消费摘要；调用统一验证；调用上下文压缩 |
| `ai-company/openclaw-integration.ts` | 包装 read/exec 调用，应用输出限制 |
| `ai-company/event-log.ts` | 新增验证事件、上下文归档事件 |
| `ai-company/performance-tracker.ts` | 由 Worker 调用，非 Orchestrator 内部逻辑 |
| `ai-company/types.ts` | 新增 `TaskResultSummary` / `ValidationResult` / `OutputLimit` 类型 |

---

## 第四部分：实际代码

### 4.1 工具输出限制实现

文件：`ai-company/output-limiter.ts`

```typescript
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface OutputLimit {
  raw_output: string;
  truncated: boolean;
  summary: string;
  important_lines: string[];
  char_count: number;
  line_count: number;
  archive_path?: string;
}

export interface LimitOptions {
  maxChars?: number;      // 默认 2000
  maxLines?: number;      // 默认 100
  keepImportant?: boolean; // 是否提取关键行（默认 true）
  archiveDir?: string;    // 归档目录（可选）
}

const DEFAULT_MAX_CHARS = 2000;
const DEFAULT_MAX_LINES = 100;

/**
 * 限制输出长度，自动摘要
 */
export function limitOutput(raw: string, options: LimitOptions = {}): OutputLimit {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const maxLines = options.maxLines ?? DEFAULT_MAX_LINES;
  
  const lines = raw.split('\n');
  const lineCount = lines.length;
  const charCount = raw.length;
  
  let truncated = false;
  let processedLines = lines;
  
  // 行数截断
  if (lines.length > maxLines) {
    truncated = true;
    processedLines = [
      ...lines.slice(0, Math.floor(maxLines * 0.4)),  // 前 40%
      '\n... [truncated] ...',
      ...lines.slice(-Math.floor(maxLines * 0.6)),    // 后 60%
    ];
  }
  
  let processedText = processedLines.join('\n');
  
  // 字符数截断
  if (processedText.length > maxChars) {
    truncated = true;
    processedText = processedText.slice(0, maxChars) + '\n\n... [truncated due to char limit]';
  }
  
  // 提取关键行（错误、警告、成功标记）
  const importantLines: string[] = [];
  if (options.keepImportant !== false) {
    for (const line of lines) {
      if (
        line.match(/error|fail|exception|❌/i) ||
        line.match(/warning|warn|⚠️/i) ||
        line.match(/success|pass|✅/i) ||
        line.match(/^[▶➜\$#]/)  // 命令提示符
      ) {
        importantLines.push(line);
      }
    }
  }
  
  // 生成摘要（前 5 行 + 关键行 + 后 3 行）
  const summaryLines = [
    ...lines.slice(0, 5),
    ...(importantLines.length > 0 ? ['\n--- Key Points ---', ...importantLines] : []),
    ...(lines.length > 8 ? ['\n--- End ---', ...lines.slice(-3)] : []),
  ];
  const summary = summaryLines.join('\n');
  
  // 归档原始输出（可选）
  let archivePath: string | undefined;
  if (options.archiveDir && truncated) {
    if (!fs.existsSync(options.archiveDir)) {
      fs.mkdirSync(options.archiveDir, { recursive: true });
    }
    const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 8);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    archivePath = path.join(options.archiveDir, `output-${timestamp}-${hash}.txt`);
    fs.writeFileSync(archivePath, raw, 'utf-8');
  }
  
  return {
    raw_output: raw,
    truncated,
    summary,
    important_lines: importantLines,
    char_count: charCount,
    line_count: lineCount,
    archive_path: archivePath,
  };
}
```

---

### 4.2 Orchestrator 收口实现（核心片段）

文件：`ai-company/orchestrator.ts`（重构后）

```typescript
import { workerPool, TaskResultSummary } from './worker-pool';
import { validator } from './validator';
import { contextManager } from './context-manager';
import { limitOutput } from './output-limiter';

export class Orchestrator {
  private config = loadCompanyConfig();

  async dispatchTask(taskId: string): Promise<void> {
    const task = tasks.get(taskId);
    if (!task) throw new Error(`Task not found: ${taskId}`);
    
    task.status = 'dispatched';
    task.started_at = new Date();
    tasks.set(taskId, task);
    
    emitTaskDispatched(taskId, task.required_roles);
    broadcaster.broadcastTaskStart(task);
    
    try {
      // 【收口】Orchestrator 只调用 Worker，不直接执行
      const results: TaskResultSummary[] = [];
      
      for (const roleId of task.required_roles) {
        const workerResult = await workerPool.executeTask({
          taskId,
          roleId,
          description: task.description,
          config: this.config,
        });
        results.push(workerResult);
      }
      
      // 【收口】只消费摘要，不消费原始输出
      const summary = results.map(r => r.summary).join('\n');
      
      // 【新增】统一验证
      const validationResult = await validator.runValidation('task', {
        taskId,
        results,
      });
      
      task.result = summary;
      task.validation = validationResult;  // 新增字段
      task.status = validationResult.success ? 'completed' : 'failed';
      task.success = validationResult.success;
      task.completed_at = new Date();
      task.actual_cost = results.reduce((sum, r) => sum + r.cost, 0);
      
      emitTaskCompleted(taskId, summary, task.actual_cost);
      emitValidationCompleted(taskId, validationResult);
      broadcaster.broadcastTaskComplete(task, summary);
      
      // 【新增】上下文压缩
      if (validationResult.success) {
        await contextManager.compressContext(taskId, {
          keepRecentRounds: 10,
          archiveDetails: true,
        });
      }
      
    } catch (error) {
      task.status = 'failed';
      task.error = String(error);
      task.completed_at = new Date();
      
      emitTaskFailed(taskId, 'orchestrator', String(error));
      enforcementDepartment.recordError('orchestrator', 'Orchestrator', String(error), taskId);
    }
    
    tasks.set(taskId, task);
    this.archiveTask(taskId);
  }
}
```

---

### 4.3 统一验证入口实现

文件：`ai-company/validator.ts`

```typescript
import * as fs from 'fs';
import * as path from 'path';
import { execWithLimit, limitOutput } from './output-limiter';
import { TaskResultSummary } from './worker-pool';

export interface ValidationResult {
  check_type: string;
  success: boolean;
  summary: string;
  key_failures: string[];
  raw_output_path?: string;
  truncated_output?: string;
  duration_ms?: number;
}

export interface ValidationOptions {
  taskId?: string;
  results?: TaskResultSummary[];
  targetPath?: string;
  customCommand?: string;
}

export class Validator {
  private archiveDir = path.join(process.cwd(), '.ai-company', 'validation-logs');

  async runValidation(
    type: 'syntax' | 'lint' | 'test' | 'verify' | 'custom',
    options: ValidationOptions
  ): Promise<ValidationResult> {
    const startTime = Date.now();
    let command = '';
    
    switch (type) {
      case 'syntax':
        command = options.customCommand || this.buildSyntaxCheck(options.targetPath);
        break;
      case 'lint':
        command = options.customCommand || 'npm run lint';
        break;
      case 'test':
        command = options.customCommand || 'npm