# AI Company V1 验证指南

**目标**：验证 4 大工程化改造已生效，系统"受约束、可验证、不会轻易上下文爆炸"。

---

## 验证 1：工具输出不再撑爆上下文

### 测试任务

```bash
# 1. 创建一个会产生大量输出的任务
cd /home/yanghq/.openclaw/workspace/AI-Virtual-Company_v2/openclaw-main

# 2. 触发一个文件读取任务（读取大文件）
node -e "
const { orchestrator } = require('./ai-company/orchestrator');
const task = orchestrator.createTask('读取大型日志文件并分析', {
  filePath: '/var/log/syslog',  // 或任何大文件
});
orchestrator.dispatchTask(task.id);
"
```

### 预期行为

1. **输出被截断**
   - 检查 `orchestrator` 接收到的结果是否包含 `summary` 而非完整内容
   - 检查是否有 `truncated: true` 标记

2. **关键行被提取**
   - 检查结果中是否有 `important_lines` 数组
   - 应包含错误/警告/成功标记行

3. **原始输出被归档**
   - 检查 `.ai-company/output-archives/` 目录
   - 应有新生成的归档文件

4. **上下文大小可控**
   - 检查子 agent 返回给主上下文的字符数
   - 应 < 2000 字符（默认限制）

### 验证命令

```bash
# 检查归档文件
ls -lh .ai-company/output-archives/

# 检查最近归档内容（前 50 行）
head -50 .ai-company/output-archives/output-*.txt | tail -1

# 检查 orchestrator 日志中的输出长度
grep -A5 "limitOutput\|summarizeSubagentOutput" ai-company/*.ts
```

### 通过标准

- [ ] 大文件读取后，主上下文只收到摘要（< 2000 字符）
- [ ] 存在归档文件包含完整原始输出
- [ ] 摘要中包含 `important_lines` 提取的关键行
- [ ] 无上下文超限错误

---

## 验证 2：Orchestrator 不再直接干活

### 测试任务

```bash
# 创建一个需要执行的任务
node -e "
const { orchestrator } = require('./ai-company/orchestrator');
const task = orchestrator.createTask('执行代码格式化', {
  targetPath: './src/agents/usage.ts',
});
orchestrator.dispatchTask(task.id);
"
```

### 预期行为

1. **Orchestrator 调用 Worker**
   - 检查 `orchestrator.ts` 中是否有 `workerPool.executeTask()` 调用
   - 不应有直接调用 `spawnSubagentDirect` 的代码

2. **Worker 返回结构化摘要**
   - 检查返回结果类型是否为 `TaskResultSummary`
   - 应包含 `summary`, `important_lines`, `status`, `cost`, `duration_ms`

3. **Orchestrator 只汇总摘要**
   - 检查 Orchestrator 处理结果的代码
   - 应只消费 `result.summary`，不消费 `result.raw_output`

### 验证命令

```bash
# 检查 orchestrator.ts 是否调用 workerPool
grep -n "workerPool\|WorkerPool" ai-company/orchestrator.ts

# 检查是否还有直接 spawn 调用（应该没有）
grep -n "spawnSubagentDirect" ai-company/orchestrator.ts

# 检查 worker-pool.ts 是否存在
ls -la ai-company/worker-pool.ts
```

### 通过标准

- [ ] `orchestrator.ts` 调用 `workerPool.executeTask()`
- [ ] `orchestrator.ts` 无直接 `spawnSubagentDirect` 调用
- [ ] `worker-pool.ts` 存在且包含执行逻辑
- [ ] Orchestrator 只消费 `TaskResultSummary.summary`

---

## 验证 3：统一验证入口已生效

### 测试任务

```bash
# 创建一个需要验证的任务
node -e "
const { orchestrator } = require('./ai-company/orchestrator');
const task = orchestrator.createTask('修复 TypeScript 语法错误', {
  targetPath: './src/agents/usage.ts',
  validationType: 'syntax',
});
orchestrator.dispatchTask(task.id);
"
```

### 预期行为

1. **任务完成后自动验证**
   - 检查 `orchestrator.dispatchTask()` 是否调用 `validator.runValidation()`
   - 验证类型应与任务匹配（syntax/lint/test）

2. **验证结果结构化**
   - 检查结果是否包含 `check_type`, `success`, `summary`, `key_failures`
   - 验证日志应归档到 `.ai-company/validation-logs/`

3. **验证失败触发错误记录**
   - 检查验证失败时是否调用 `enforcementDepartment.recordError()`
   - 检查是否发出 `validation_completed` 事件

### 验证命令

```bash
# 检查 validator.ts 是否存在
ls -la ai-company/validator.ts

# 检查 orchestrator 是否调用 validator
grep -n "validator\|runValidation" ai-company/orchestrator.ts

# 检查验证日志目录
ls -lh .ai-company/validation-logs/

# 检查验证事件
grep -n "emitValidationCompleted" ai-company/event-log.ts
```

### 通过标准

- [ ] `validator.ts` 存在且包含 `runValidation` 方法
- [ ] `orchestrator.ts` 在任务完成后调用验证
- [ ] 验证结果包含结构化字段
- [ ] 验证日志归档到指定目录
- [ ] 发出 `validation_completed` 事件

---

## 验证 4：旧上下文已被压缩

### 测试任务

```bash
# 创建一个多轮对话任务
node -e "
const { orchestrator } = require('./ai-company/orchestrator');
const task = orchestrator.createTask('多轮对话测试');

// 模拟多轮事件
for (let i = 0; i < 15; i++) {
  eventLog.emitWorkerCompleted(task.id, 'test-role', {
    status: 'completed',
    summary: \`Round \${i} completed\`,
    duration_ms: 100,
    cost: 0.01,
  });
}

// 触发上下文压缩
const { contextManager } = require('./ai-company/context-manager');
contextManager.compressContext(task.id, {
  keepRecentRounds: 10,
  archiveDetails: true,
});
"
```

### 预期行为

1. **上下文被压缩**
   - 检查 `context-manager.ts` 是否保留最近 N 轮
   - 更早内容应压缩为摘要

2. **详细内容被归档**
   - 检查 `.ai-company/context-archives/` 目录
   - 应有 JSON 归档文件包含完整事件历史

3. **发出压缩事件**
   - 检查是否发出 `context_compressed` 事件
   - 事件应包含 `originalCount`, `activeCount`, `archivedCount`

### 验证命令

```bash
# 检查 context-manager.ts 是否存在
ls -la ai-company/context-manager.ts

# 检查上下文归档目录
ls -lh .ai-company/context-archives/

# 检查归档内容（事件数量）
cat .ai-company/context-archives/context-*.json | jq '.eventCount'

# 检查压缩事件
grep -n "emitContextCompressed" ai-company/event-log.ts
```

### 通过标准

- [ ] `context-manager.ts` 存在且包含 `compressContext` 方法
- [ ] 上下文归档目录有新生成的文件
- [ ] 归档文件包含完整事件历史
- [ ] 活跃上下文只保留最近 N 轮
- [ ] 发出 `context_compressed` 事件

---

## 最小集成测试

### 测试脚本

创建测试文件 `ai-company/v1-integration-test.ts`：

```typescript
import { orchestrator } from './orchestrator';
import { eventLog } from './event-log';
import { contextManager } from './context-manager';
import { validator } from './validator';

async function runIntegrationTest() {
  console.log('=== V1 Integration Test ===\n');

  // 1. 创建任务
  const task = orchestrator.createTask('V1 集成测试任务', {
    description: '测试工具输出限制、Worker 执行、统一验证、上下文压缩',
    targetPath: './ai-company/output-limiter.ts',
  });
  console.log(`✓ Task created: ${task.id}`);

  // 2. 派发任务（触发 Worker 执行）
  await orchestrator.dispatchTask(task.id);
  console.log('✓ Task dispatched (Worker executed)');

  // 3. 检查验证结果
  const events = eventLog.getTaskEvents(task.id);
  const validationEvent = events.find(e => e.event_type === 'validation_completed');
  if (validationEvent) {
    console.log(`✓ Validation completed: ${validationEvent.payload.success}`);
  } else {
    console.log('✗ Validation event not found');
  }

  // 4. 检查上下文压缩
  const contextEvent = events.find(e => e.event_type === 'context_compressed');
  if (contextEvent) {
    console.log(`✓ Context compressed: ${contextEvent.payload.archivedCount} events archived`);
  } else {
    console.log('⚠ Context compression not triggered (may be normal for short tasks)');
  }

  // 5. 检查输出限制
  const outputEvent = events.find(e => e.event_type === 'output_limited');
  if (outputEvent) {
    console.log(`✓ Output limited: ${outputEvent.payload.truncated ? 'truncated' : 'not truncated'}`);
  }

  console.log('\n=== Test Complete ===');
}

runIntegrationTest().catch(console.error);
```

### 运行测试

```bash
cd /home/yanghq/.openclaw/workspace/AI-Virtual-Company_v2/openclaw-main
npx ts-node ai-company/v1-integration-test.ts
```

### 预期输出

```
=== V1 Integration Test ===

✓ Task created: task_xxx
✓ Task dispatched (Worker executed)
✓ Validation completed: true
✓ Context compressed: 0 events archived
✓ Output limited: truncated

=== Test Complete ===
```

---

## 检查清单

### 文件存在性

- [ ] `ai-company/output-limiter.ts`
- [ ] `ai-company/worker-pool.ts`
- [ ] `ai-company/validator.ts`
- [ ] `ai-company/context-manager.ts`
- [ ] `ai-company/V1-ENGINEERING-PLAN.md`
- [ ] `ai-company/V1-VERIFICATION-GUIDE.md`

### 目录存在性

- [ ] `.ai-company/output-archives/`
- [ ] `.ai-company/validation-logs/`
- [ ] `.ai-company/context-archives/`

### 代码修改

- [ ] `orchestrator.ts` 调用 `workerPool.executeTask()`
- [ ] `orchestrator.ts` 调用 `validator.runValidation()`
- [ ] `orchestrator.ts` 调用 `contextManager.compressContext()`
- [ ] `event-log.ts` 新增 V1 事件函数
- [ ] `types.ts` 新增 V1 事件类型

### 功能验证

- [ ] 大文件输出被截断并归档
- [ ] Orchestrator 不直接执行任务
- [ ] 验证结果结构化返回
- [ ] 上下文压缩生效

---

## 故障排查

### 问题：输出未被截断

**检查**：
```bash
grep -n "limitOutput\|summarizeSubagentOutput" ai-company/orchestrator.ts
```

**解决**：确保 `executeTask` 中调用 `limitOutput()` 处理子 agent 返回

### 问题：Orchestrator 仍直接 spawn

**检查**：
```bash
grep -n "spawnSubagentDirect" ai-company/orchestrator.ts
```

**解决**：移除直接调用，改为 `workerPool.executeTask()`

### 问题：验证未触发

**检查**：
```bash
grep -n "validator.runValidation" ai-company/orchestrator.ts
```

**解决**：在任务完成后添加验证调用

### 问题：上下文未压缩

**检查**：
```bash
grep -n "contextManager.compressContext" ai-company/orchestrator.ts
```

**解决**：在任务归档前调用压缩

---

## 下一步

验证通过后：

1. 运行实际业务任务测试稳定性
2. 监控上下文大小变化趋势
3. 收集归档文件大小和数量
4. 调整限制参数（maxChars/maxLines）优化体验
5. 准备部署到运行环境（独立于本轮）
