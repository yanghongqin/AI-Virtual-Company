# AI 虚拟公司系统 - 源码二开版

## 项目结构

```
ai-company/
├── index.ts                    # 统一入口
├── types.ts                    # 类型定义
├── load-company-config.ts      # 配置加载器（统一配置源）
├── company.yaml                # 公司配置主源
├── orchestrator.ts             # 调度中枢（任务总线）
├── task-router.ts              # 任务分类器与路由器
├── agent-management.ts         # Agent 注册/选择/策略
├── enforcement.ts              # 执法部（治理模块）
├── performance-tracker.ts      # 绩效追踪
├── event-log.ts                # 事件日志系统
├── openclaw-integration.ts     # OpenClaw 集成层
├── 档案室/
│   ├── tasks/                  # 任务档案
│   ├── performance/            # 绩效档案
│   └── events/                 # 事件日志
└── tests/
    └── integration.test.ts     # 集成测试
```

## 模块职责

| 模块 | 职责 |
|------|------|
| **types.ts** | 统一类型定义（Task, Event, Agent 等） |
| **load-company-config.ts** | 从 company.yaml 加载配置，消除多配置源冲突 |
| **orchestrator.ts** | 任务总线：创建→分类→派发→执行→汇总→归档 |
| **task-router.ts** | 任务分类、路由决策、复杂度评估 |
| **agent-management.ts** | Agent 注册、选择、策略三层分离 |
| **enforcement.ts** | 执法部：错误记录、限制应用、直报老板 |
| **performance-tracker.ts** | 绩效追踪：agent 维度和 role×task_type 维度 |
| **event-log.ts** | 事件日志：记录任务生命周期所有事件 |

## 配置流向

```
company.yaml (唯一配置源)
    ↓
load-company-config.ts (解析/验证)
    ↓
orchestrator / agent-management / enforcement
```

## 调用关系

```
老板输入任务
    ↓
orchestrator.createTask()
    ↓
taskRouter.route() → 分类/路由决策
    ↓
agentSelector.select() → 选择 Agent
    ↓
agentPolicy.canAssign() → 检查限制
    ↓
spawnSubagentDirect() → 执行任务
    ↓
performanceTracker.record() → 更新绩效
    ↓
enforcementDepartment.check() → 治理检查
    ↓
eventLog.emit() → 记录事件
    ↓
返回结果给老板
```

## V1 最小可运行闭环

### 启动

```typescript
import { CompanyRuntime } from './ai-company';

// 加载历史数据
CompanyRuntime.loadHistory();

// 执行任务
const task = await CompanyRuntime.executeTask(
  '帮我写一个 Python 爬虫',
  'sean'
);

console.log(task.status);    // completed
console.log(task.result);    // 执行结果
console.log(task.actual_cost); // 成本
```

### 联调步骤

1. **编译检查**
```bash
cd /home/yanghq/.openclaw/workspace/AI-Virtual-Company_v2/openclaw-main
pnpm build
```

2. **运行测试**
```bash
npx ts-node ai-company/tests/integration.test.ts
```

3. **验证点**
- 任务创建成功
- 分类正确
- Agent 选择正确
- 事件日志记录
- 绩效更新
- 档案写入

### 最小测试任务

```typescript
// 测试脚本
import { CompanyRuntime } from './ai-company';

async function test() {
  const task = await CompanyRuntime.executeTask(
    '实现一个简单的计算器',
    'sean'
  );

  console.log('任务状态:', task.status);
  console.log('任务结果:', task.result);
  console.log('执行成本:', task.actual_cost);

  // 查看事件
  const events = CompanyRuntime.getTaskEvents(task.id);
  console.log('事件数量:', events.length);

  // 查看绩效
  const perf = CompanyRuntime.getAgentPerformance('coder');
  console.log('程序员绩效:', perf);
}

test();
```

## 后续升级预留 (V2)

- 动态选模
- Web UI 仪表盘
- 多群聊可见
- 绩效可视化
- 预算实时监控
- 审核复核流程
- API 开放接口