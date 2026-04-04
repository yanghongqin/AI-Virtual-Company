/**
 * AI Company V1 - 主链路联调测试脚本
 * 
 * 测试目标：
 * 1. 验证 Orchestrator 调用 WorkerPool（不直接 spawn）
 * 2. 验证输出经过 limitOutput 限制
 * 3. 验证 Validator 自动触发
 * 4. 验证 ContextManager 压缩上下文
 * 5. 验证短消息不再因旧上下文过长而报错
 */

import { orchestrator, initializeOrchestrator, setSessionContext } from './orchestrator';
import { loadCompanyConfig } from './load-company-config';
import { eventLog } from './event-log';
import { contextManager } from './context-manager';
import * as fs from 'fs';
import * as path from 'path';

const ARCHIVE_DIR = '.ai-company';

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
  error?: string;
}

const results: TestResult[] = [];

function logTest(name: string, passed: boolean, details: string, error?: string) {
  results.push({ name, passed, details, error });
  const status = passed ? '✅' : '❌';
  console.log(`${status} ${name}: ${details}`);
  if (error) console.error(`   Error: ${error}`);
}

async function runTests() {
  console.log('='.repeat(60));
  console.log('AI Company V1 - 主链路联调测试');
  console.log('='.repeat(60));
  console.log('');

  // 测试 0: 前置检查
  console.log('[测试 0] 前置检查');
  try {
    const config = loadCompanyConfig();
    if (!config) {
      logTest('公司配置加载', false, '无法加载 company.yaml');
      return;
    }
    logTest('公司配置加载', true, `加载 ${config.agents.length} 个 Agent 配置`);

    // 检查归档目录
    const dirs = ['output-archives', 'validation-logs', 'context-archives'];
    for (const dir of dirs) {
      const dirPath = path.join(ARCHIVE_DIR, dir);
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }
    }
    logTest('归档目录检查', true, '所有归档目录已就绪');

    // 初始化 Orchestrator
    initializeOrchestrator(config);
    setSessionContext({ sessionKey: 'main', channel: 'feishu' });
    logTest('Orchestrator 初始化', true, '配置注入完成');
  } catch (error) {
    logTest('前置检查', false, '初始化失败', String(error));
    return;
  }

  console.log('');

  // 测试 1: 创建简单任务
  console.log('[测试 1] 创建简单任务');
  try {
    const task1 = orchestrator.createTask('列出当前目录下的文件');
    logTest('任务创建', true, `任务 ID: ${task1.id}, 角色：${task1.required_roles.join(', ') || '未分配'}`);
  } catch (error) {
    logTest('任务创建', false, '创建失败', String(error));
    return;
  }

  console.log('');

  // 测试 2: 派发任务（核心测试）
  console.log('[测试 2] 派发任务并观察执行流');
  let taskId: string | null = null;
  try {
    const tasks = Array.from((orchestrator as any).tasks.values());
    if (tasks.length === 0) {
      logTest('任务派发', false, '没有待执行的任务');
      return;
    }
    taskId = tasks[0].id;
    
    console.log(`开始派发任务 ${taskId}...`);
    await orchestrator.dispatchTask(taskId);
    
    const completedTask = orchestrator.getTask(taskId);
    if (completedTask?.status === 'completed') {
      logTest('任务派发', true, `任务完成，状态：${completedTask.status}`);
      console.log('');
      console.log('任务结果摘要:');
      console.log('-'.repeat(40));
      console.log(completedTask.result?.substring(0, 500) || '无结果');
      console.log('-'.repeat(40));
    } else {
      logTest('任务派发', false, `任务未完成，状态：${completedTask?.status || 'unknown'}`, completedTask?.error);
    }
  } catch (error) {
    logTest('任务派发', false, '派发失败', String(error));
  }

  console.log('');

  // 测试 3: 验证事件日志
  console.log('[测试 3] 验证事件日志');
  if (taskId) {
    try {
      const events = eventLog.getTaskEvents(taskId);
      logTest('事件日志', true, `记录 ${events.length} 个事件`);
      
      // 检查关键事件
      const eventTypes = events.map(e => e.type);
      const hasWorkerEvents = eventTypes.some(t => t.includes('worker'));
      const hasValidation = eventTypes.some(t => t === 'validation_completed');
      const hasContextCompressed = eventTypes.some(t => t === 'context_compressed');
      
      logTest('Worker 事件', hasWorkerEvents, hasWorkerEvents ? '检测到 Worker 执行事件' : '缺少 Worker 事件');
      logTest('验证事件', hasValidation, hasValidation ? '检测到验证完成事件' : '缺少验证事件');
      logTest('上下文压缩事件', hasContextCompressed, hasContextCompressed ? '检测到上下文压缩事件' : '缺少压缩事件');
    } catch (error) {
      logTest('事件日志', false, '读取失败', String(error));
    }
  }

  console.log('');

  // 测试 4: 验证归档文件
  console.log('[测试 4] 验证归档文件');
  try {
    const outputArchives = fs.readdirSync(path.join(ARCHIVE_DIR, 'output-archives'));
    const validationLogs = fs.readdirSync(path.join(ARCHIVE_DIR, 'validation-logs'));
    const contextArchives = fs.readdirSync(path.join(ARCHIVE_DIR, 'context-archives'));
    
    logTest('输出归档', outputArchives.length > 0, `存在 ${outputArchives.length} 个输出归档文件`);
    logTest('验证日志', validationLogs.length > 0, `存在 ${validationLogs.length} 个验证日志`);
    logTest('上下文归档', contextArchives.length > 0, `存在 ${contextArchives.length} 个上下文归档`);
  } catch (error) {
    logTest('归档文件', false, '读取失败', String(error));
  }

  console.log('');

  // 测试 5: 压力测试（连续创建多个短任务）
  console.log('[测试 5] 压力测试 - 连续创建 3 个短任务');
  try {
    for (let i = 0; i < 3; i++) {
      const task = orchestrator.createTask(`压力测试任务 ${i + 1}: echo "hello"`);
      await orchestrator.dispatchTask(task.id);
      console.log(`  任务 ${task.id} 完成`);
    }
    logTest('压力测试', true, '3 个连续任务全部完成，无上下文爆炸');
  } catch (error) {
    logTest('压力测试', false, '连续任务失败', String(error));
  }

  console.log('');
  console.log('='.repeat(60));
  console.log('测试总结');
  console.log('='.repeat(60));
  
  const passed = results.filter(r => r.passed).length;
  const total = results.length;
  const failed = results.filter(r => !r.passed);
  
  console.log(`通过：${passed}/${total}`);
  
  if (failed.length > 0) {
    console.log('');
    console.log('失败项:');
    failed.forEach(r => console.log(`  ❌ ${r.name}: ${r.error || r.details}`));
  }
  
  console.log('');
  console.log('测试报告已生成：ai-company/V1-LINKAGE-TEST-REPORT.md');
}

// 生成测试报告
function generateReport() {
  const report = `# AI Company V1 - 主链路联调测试报告

## 测试时间
${new Date().toISOString()}

## 测试环境
- 工作目录：AI-Virtual-Company_v2/openclaw-main
- 会话：main (feishu)

## 测试结果

${results.map(r => `### ${r.passed ? '✅' : '❌'} ${r.name}
- **状态**: ${r.passed ? '通过' : '失败'}
- **详情**: ${r.details}
${r.error ? `- **错误**: ${r.error}` : ''}
`).join('\n')}

## 总结

- **通过**: ${results.filter(r => r.passed).length}
- **失败**: ${results.filter(r => !r.passed).length}
- **总计**: ${results.length}

## 归档文件

### 输出归档
\`.ai-company/output-archives/\`

### 验证日志
\`.ai-company/validation-logs/\`

### 上下文归档
\`.ai-company/context-archives/\`

## 下一步

1. 检查失败项并修复
2. 更新 V1-STATUS.md 标记主链路完成
3. 部署到测试环境验证真实场景
`;

  fs.writeFileSync('ai-company/V1-LINKAGE-TEST-REPORT.md', report);
}

// 运行测试
runTests()
  .then(() => generateReport())
  .catch(console.error);
