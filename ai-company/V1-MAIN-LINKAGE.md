# AI Company V1 - 主链路接线完成报告

## 第一部分：本次修改的主链路文件

### 修改的文件（2 个）

| 文件 | 修改内容 | 核心变化 |
|------|---------|---------|
| `orchestrator.ts` | 重构 `executeTask()` | 不再直接调用 `spawnSubagentDirect`，改为调用 `workerPool.executeTask()` |
| `openclaw-integration.ts` | 重构 `spawnAgent()` | 所有输出经过 `limitOutput()` 限制，返回 `LimitedAgentResult` 而非原始字符串 |

### 新增的导入依赖

**orchestrator.ts 新增导入：**
```typescript
import { workerPool, type TaskResultSummary } from './worker-pool';
import { validator } from './validator';
import { contextManager } from './context-manager';
import { emitValidationCompleted } from './event-log';
```

**openclaw-integration.ts 新增导入：**
```typescript
import { limitOutput, type OutputLimit } from './output-limiter';
```

---

## 第二部分：完整修改代码

### orchestrator.ts - executeTask() 重构

```typescript
/**
 * 执行任务（V1 收口：调用 WorkerPool，不直接执行）
 * 
 * 流程：
 * 1. 为每个 required_role 创建 Worker 任务
 * 2. 调用 workerPool.executeTask() 执行
 * 3. 收集 TaskResultSummary（只含摘要，不含原始输出）
 * 4. 执行完成后调用 validator 验证
 * 5. 任务结束后调用 contextManager 压缩上下文
 */
private async executeTask(task: Task): Promise<string> {
  if (!companyConfig) {
    throw new Error('Orchestrator not initialized. Call initializeOrchestrator() first.');
  }

  const workerResults: TaskResultSummary[] = [];

  // 为每个 required_role 创建并执行 Worker 任务
  for (const roleId of task.required_roles) {
    const agentConfig = this.config.agents.find(a => a.id === roleId);
    if (!agentConfig) continue;

    // 检查 Agent 是否可派发
    if (!enforcementDepartment.canAssign(roleId)) {
      throw new Error(`Agent ${roleId} is disabled`);
    }

    // 【核心变化】调用 WorkerPool 执行，不直接 spawnSubagentDirect
    const workerResult = await workerPool.executeTask({
      taskId: task.id,
      roleId,
      description: task.description,
      config: companyConfig,
    });

    workerResults.push(workerResult);

    // 记录绩效（从 Worker 结果获取）
    if (workerResult.status === 'completed') {
      performanceTracker.recordTaskComplete(
        roleId,
        task.id,
        {
          success: true,
          duration_ms: workerResult.duration_ms,
        }
      );
    }
  }

  // 【核心变化】执行完成后调用 Validator 验证
  const validationResult = await validator.runValidation('verify', {
    taskId: task.id,
    results: workerResults,
  });

  emitValidationCompleted(task.id, validationResult);

  // 【核心变化】任务结束后调用 ContextManager 压缩上下文
  await contextManager.compressContext(task.id, {
    keepRecentRounds: 10,
    archiveDetails: true,
  });

  // 返回汇总结果（只含摘要，不含原始输出）
  const summary = this.buildTaskSummary(task, workerResults, validationResult);
  return summary;
}
```

### openclaw-integration.ts - spawnAgent() 重构

```typescript
/**
 * 派发子 Agent 执行任务（输出经过 limitOutput 限制）
 */
async spawnAgent(
  taskId: string,
  agentConfig: AgentConfig,
  task: string,
  context?: ExecutionContext
): Promise<LimitedAgentResult> {
  try {
    const actualModel = agentConfig.model || 'qwen3.5-plus';

    const result = await spawnSubagentDirect(
      {
        task,
        agentId: agentConfig.id,
        model: actualModel,
        mode: agentConfig.spawn_config?.mode || 'run',
        thinking: agentConfig.spawn_config?.thinking || 'medium',
      } as SpawnSubagentParams,
      {
        agentSessionKey: context?.sessionKey || 'main',
        agentChannel: context?.channel || 'feishu',
      }
    );

    if (result.status === 'accepted') {
      // 【核心变化】输出经过 limitOutput 限制
      const limited = limitOutput(result.note || 'Task accepted', {
        maxChars: 2000,
        maxLines: 100,
        keepImportant: true,
        archiveDir: '.ai-company/output-archives',
      });

      return {
        success: true,
        summary: limited.summary,
        important_lines: limited.important_lines,
        truncated: limited.truncated,
        archive_path: limited.archive_path,
      };
    } else {
      return {
        success: false,
        error: result.error,
        summary: `Spawn failed: ${result.error}`,
        important_lines: [`[ERROR] ${result.error}`],
      };
    }
  } catch (error) {
    const errorMessage = String(error);
    return {
      success: false,
      error: errorMessage,
      summary: `Exception: ${errorMessage}`,
      important_lines: [`[EXCEPTION] ${errorMessage}`],
    };
  }
}
```

---

## 第三部分：Validator / ContextManager 接入点

### Validator 接入点

**位置：** `orchestrator.ts` → `executeTask()` → Worker 执行完成后

```typescript
// 执行完成后调用 Validator 验证
const validationResult = await validator.runValidation('verify', {
  taskId: task.id,
  results: workerResults,
});

emitValidationCompleted(task.id, validationResult);
```

**验证流程：**
1. Worker 执行完成，返回 `TaskResultSummary[]`
2. 调用 `validator.runValidation('verify', { taskId, results })`
3. Validator 检查所有 Worker 是否成功完成
4. 返回结构化验证结果（success/summary/key_failures）
5. 发出 `validation_completed` 事件

### ContextManager 接入点

**位置：** `orchestrator.ts` → `executeTask()` → 验证完成后

```typescript
// 任务结束后调用 ContextManager 压缩上下文
await contextManager.compressContext(task.id, {
  keepRecentRounds: 10,
  archiveDetails: true,
});
```

**压缩流程：**
1. 从 event-log 获取任务所有事件
2. 保留最近 10 轮原文，更早内容摘要化
3. 归档详细事件到 `.ai-company/context-archives/`
4. 发出 `context_compressed` 事件
5. Orchestrator 只消费摘要，不持有完整历史

---

## 第四部分：真实联调验证步骤

### 验证目标
确认"短消息不会再因旧上下文过长而报错"

### 前置条件
1. 确保已安装依赖：`npm install`
2. 确保归档目录存在（会自动创建）：
   ```bash
   mkdir -p .ai-company/{output-archives,validation-logs,context-archives}
   ```

### 步骤 1：创建测试任务

```typescript
import { orchestrator, initializeOrchestrator } from './ai-company/orchestrator';
import { loadCompanyConfig } from './ai-company/load-company-config';

// 初始化 Orchestrator
const config = loadCompanyConfig();
initializeOrchestrator(config);

// 创建简单任务（应该快速完成，输出很短）
const task = orchestrator.createTask('列出当前目录下的文件');
console.log(`Created task: ${task.id}`);
```

### 步骤 2：派发任务并观察输出

```typescript
await orchestrator.dispatchTask(task.id);

// 获取任务结果
const completedTask = orchestrator.getTask(task.id);
console.log('Task result:', completedTask?.result);
```

**预期输出：**
```
## Task TASK-20260404-001 - Execution Summary

**Status:** ✅ Completed
**Workers:** 1 role(s) executed

### Worker Results
- ✅ [coder] Listed files in current directory
  - Duration: 2500ms
  - Cost: $0.0012
  - Archive: .ai-company/output-archives/worker-TASK-...log

### Validation
- Type: verify
- Success: true
- Summary: All workers completed successfully
```

### 步骤 3：验证上下文压缩

```typescript
import { contextManager } from './ai-company/context-manager';
import { eventLog } from './ai-company/event-log';

// 检查事件日志
const events = eventLog.getTaskEvents(task.id);
console.log(`Total events: ${events.length}`);

// 检查压缩状态
const archived = contextManager.getArchivedContext(task.id);
if (archived) {
  console.log('Context archived:', archived.archivePath);
  console.log('Summary:', archived.summary);
}
```

**预期结果：**
- 事件总数 > 10（有足够多的事件）
- 存在归档文件
- 摘要包含关键事件时间线

### 步骤 4：验证输出限制

```bash
# 检查归档目录
ls -la .ai-company/output-archives/
ls -la .ai-company/context-archives/
ls -la .ai-company/validation-logs/
```

**预期结果：**
- 存在 Worker 输出归档文件
- 存在上下文归档文件
- 归档文件大小合理（几 KB 到几十 KB）

### 步骤 5：压力测试（连续创建多个短任务）

```typescript
// 连续创建 5 个短任务
for (let i = 0; i < 5; i++) {
  const task = orchestrator.createTask(`Test task ${i + 1}: echo "hello"`);
  await orchestrator.dispatchTask(task.id);
  console.log(`Task ${task.id} completed`);
}

// 检查系统状态
console.log('All tasks completed without context overflow');
```

**成功标准：**
- 所有任务完成，无报错
- 无 "context too long" 或 "token limit exceeded" 错误
- 每个任务的 result 字段都是摘要（< 2000 字符）
- 归档目录有对应数量的归档文件

---

## 架构变化总结

### 改造前
```
Orchestrator → spawnSubagentDirect → 完整输出（无限制）
                                    ↓
                              无验证 → 无压缩 → 上下文爆炸
```

### 改造后
```
Orchestrator → WorkerPool → limitOutput() → Validator → ContextManager
                                ↓                  ↓            ↓
                          输出限制 (<2000 字符)    验证结果    上下文压缩
                                ↓                  ↓            ↓
                          归档到文件          失败触发 enforcement  只保留最近 N 轮
```

### 核心收益
1. **Orchestrator 职责收口**：只调度，不执行
2. **输出限制**：所有原始输出归档，主上下文只含摘要
3. **统一验证**：所有任务完成后自动验证
4. **上下文压缩**：主动管理历史，避免 token 爆炸
5. **可追溯**：所有详细过程归档，需要时可查

---

## 下一步

1. **运行联调测试**（本文件第四部分）
2. **修复发现的问题**
3. **更新 V1-STATUS.md** 标记主链路完成
4. **部署到测试环境** 验证真实场景
