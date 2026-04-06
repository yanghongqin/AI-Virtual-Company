# AI 虚拟公司 - Tauri Desktop 本地 API 层设计

## 1. 现状判断

### 1.1 已有的核心模块

| 模块 | 位置 | 能力 | 复用可行性 |
|------|------|------|-------------|
| `orchestrator.ts` | `ai-company/` | 任务全生命周期管理 | ✅ 核心调度 |
| `task-router.ts` | `ai-company/` | 任务分类与路由决策 | ✅ 任务创建时调用 |
| `event-log.ts` | `ai-company/` | 事件记录与查询 | ✅ 事件接口复用 |
| `worker-pool.ts` | `ai-company/` | Worker 执行池 | ⚠️ 内部使用 |
| `validator.ts` | `ai-company/` | 结果验证 | ⚠️ 内部使用 |
| `enforcement.ts` | `ai-company/` | 执法/违规处理 | ⚠️ 内部使用 |
| `types.ts` | `ai-company/` | 统一类型定义 | ✅ DTO 基础 |
| `load-company-config.ts` | `ai-company/` | 配置加载 | ✅ 设置接口复用 |
| `档案室/` | `ai-company/` | 任务档案存储 | ✅ 档案接口复用 |

### 1.2 已有服务层

```
api/
└── services/
    └── orchestrator-service.ts  # 简单的服务封装（需扩展）
```

该文件提供了基础的服务单例模式，但缺少：
- 完整的 CRUD 操作
- 事件流支持
- 档案检索能力
- 设置管理
- 引擎控制

### 1.3 缺口分析

```
当前状态                              目标状态
┌─────────────────────────┐          ┌─────────────────────────┐
│  Orchestrator (内部)    │          │  API Layer (HTTP/IPC)   │
│  ┌─────────────────┐    │          │  ┌─────────────────┐    │
│  │ createTask()    │    │    →     │  │ POST /tasks     │    │
│  │ getTask()       │    │          │  │ GET /tasks      │    │
│  │ getAllTasks()   │    │          │  │ GET /tasks/:id  │    │
│  └─────────────────┘    │          │  └─────────────────┘    │
│                         │          │  ┌─────────────────┐    │
│  EventLog (内部)        │          │  │ GET /tasks/:id  │    │
│  ┌─────────────────┐    │    →     │  │     /events     │    │
│  │ getTaskEvents() │    │          │  └─────────────────┘    │
│  │ getRecentEvents │    │          │  ┌─────────────────┐    │
│  └─────────────────┘    │          │  │ GET /archives   │    │
│                         │          │  │ GET /archives/:id    │
│  Config (内部)          │          │  └─────────────────┘    │
│  ┌─────────────────┐    │    →     │  ┌─────────────────┐    │
│  │ loadCompanyConfig()   │          │  │ GET /settings   │    │
│  │ getBudgetRules() │    │          │  │ POST /settings │    │
│  └─────────────────┘    │          │  └─────────────────┘    │
└─────────────────────────┘          │  ┌─────────────────┐    │
                                     │  │ GET /health     │    │
                                     │  │ GET /system/status    │
                                     │  └─────────────────┘    │
                                     └─────────────────────────┘
```

### 1.4 技术选型

- **Tauri 集成**：使用 `@tauri-apps/api` 的 `invoke` 命令模式
- **HTTP 服务器**：可选用 `fastify` 或 Tauri 自带的 HTTP 插件
- **数据传输**：
  - Tauri IPC: 命令调用返回 JSON
  - 可选 WebSocket: 任务事件流推送

---

## 2. 接口设计方案

### 2.1 系统状态接口

#### `GET /health` - 健康检查

```typescript
// Response
{
  "status": "healthy" | "degraded" | "unhealthy",
  "version": "1.0.0",
  "uptime_seconds": 3600,
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

#### `GET /system/status` - 系统状态

```typescript
// Response
{
  "orchestrator": {
    "initialized": true,
    "tasks_total": 150,
    "tasks_running": 3,
    "tasks_completed": 140,
    "tasks_failed": 7
  },
  "budget": {
    "daily_limit": 10,
    "daily_used": 2.5,
    "daily_remaining": 7.5,
    "weekly_limit": 50,
    "weekly_used": 15.0,
    "monthly_limit": 200,
    "monthly_used": 85.0
  },
  "agents": [
    {
      "id": "programmer",
      "name": "程序员",
      "status": "idle" | "busy" | "disabled",
      "total_tasks": 50,
      "success_rate": 0.94
    }
  ],
  "events": {
    "total_logged": 1250,
    "last_event_time": "2024-01-01T00:00:00.000Z"
  }
}
```

---

### 2.2 任务接口

#### `POST /tasks` - 创建任务

```typescript
// Request
{
  "description": "帮我写一个 hello world 程序",
  "options": {
    "type": "coding",           // 可选: coding | analysis | research | testing | finance | mixed
    "complexity": "low",        // 可选: low | medium | high | very_high
    "budget_level": "low",      // 可选: low | medium | high
    "required_roles": ["programmer", "tester"],  // 可选，指定角色
    "blocking": true            // 可选，是否阻塞等待结果（默认 false）
  }
}

// Response (同步)
{
  "task_id": "TASK-20240101-001",
  "status": "created",
  "created_at": "2024-01-01T00:00:00.000Z"
}

// Response (异步 when blocking=false)
{
  "task_id": "TASK-20240101-001",
  "status": "created",
  "created_at": "2024-01-01T00:00:00.000Z",
  "message": "Task dispatched, use GET /tasks/:id to track status"
}
```

#### `GET /tasks` - 任务列表

```typescript
// Request Query Parameters
?status=completed              // 可选: created | classified | dispatched | running | completed | failed | archived
&type=coding                  // 可选: coding | analysis | research | testing | finance | mixed
&limit=20                     // 可选，默认 20
&offset=0                     // 可选，默认 0

// Response
{
  "tasks": [
    {
      "id": "TASK-20240101-001",
      "description": "帮我写一个 hello world 程序",
      "type": "coding",
      "complexity": "low",
      "risk_level": "low",
      "status": "completed",
      "required_roles": ["programmer"],
      "created_at": "2024-01-01T00:00:00.000Z",
      "completed_at": "2024-01-01T00:00:05.000Z",
      "actual_cost": 0.005
    }
  ],
  "total": 150,
  "limit": 20,
  "offset": 0
}
```

#### `GET /tasks/:id` - 任务详情

```typescript
// Response
{
  "id": "TASK-20240101-001",
  "description": "帮我写一个 hello world 程序",
  "type": "coding",
  "complexity": "low",
  "risk_level": "low",
  "status": "completed",
  "required_roles": ["programmer"],
  "review_required": false,
  "budget_level": "low",
  "assignees": [
    {
      "id": "programmer",
      "name": "程序员",
      "role": "程序员",
      "model": "qwen3.5-plus"
    }
  ],
  "result": "任务已完成...",
  "error": null,
  "created_at": "2024-01-01T00:00:00.000Z",
  "started_at": "2024-01-01T00:00:01.000Z",
  "completed_at": "2024-01-01T00:00:05.000Z",
  "estimated_cost": 0.01,
  "actual_cost": 0.005,
  "retry_count": 0,
  "success": true
}
```

---

### 2.3 任务事件接口

#### `GET /tasks/:id/events` - 任务事件流

```typescript
// Request Query Parameters
?limit=50                     // 可选，默认 50
&event_type=task_completed   // 可选，筛选特定事件类型

// Response
{
  "task_id": "TASK-20240101-001",
  "events": [
    {
      "event_id": "evt_1704067200000_abc123",
      "task_id": "TASK-20240101-001",
      "event_type": "task_created",
      "timestamp": "2024-01-01T00:00:00.000Z",
      "actor": "sean",
      "payload": {
        "description": "帮我写一个 hello world 程序"
      }
    },
    {
      "event_id": "evt_1704067200001_def456",
      "task_id": "TASK-20240101-001",
      "event_type": "task_classified",
      "timestamp": "2024-01-01T00:00:00.100Z",
      "actor": "orchestrator",
      "payload": {
        "task_type": "coding",
        "complexity": "low",
        "risk_level": "low"
      }
    }
  ],
  "total": 6
}
```

**事件类型参考**（来自 `types.ts`）：
- `task_created` - 任务创建
- `task_classified` - 任务分类
- `task_dispatched` - 任务派发
- `task_started` - 任务开始
- `subtask_started` - 子任务开始
- `subtask_completed` - 子任务完成
- `task_completed` - 任务完成
- `task_failed` - 任务失败
- `worker_started` - Worker 开始
- `worker_completed` - Worker 完成
- `worker_failed` - Worker 失败
- `validation_completed` - 验证完成

---

### 2.4 档案接口

#### `GET /archives` - 档案列表

```typescript
// Request Query Parameters
?task_id=TASK-20240101-001    // 可选，精确搜索
&status=completed             // 可选，状态筛选
&date_from=2024-01-01         // 可选，日期范围
&date_to=2024-01-31           // 可选
&limit=20                     // 可选
&offset=0                     // 可选

// Response
{
  "archives": [
    {
      "id": "TASK-20240101-001",
      "status": "completed",
      "type": "coding",
      "created_at": "2024-01-01T00:00:00.000Z",
      "completed_at": "2024-01-01T00:00:05.000Z",
      "archive_path": "ai-company/档案室/tasks/TASK-20240101-001.json"
    }
  ],
  "total": 140,
  "limit": 20,
  "offset": 0
}
```

#### `GET /archives/:id` - 档案详情

```typescript
// Response
{
  "id": "TASK-20240101-001",
  "description": "帮我写一个 hello world 程序",
  "type": "coding",
  "complexity": "low",
  "risk_level": "low",
  "status": "completed",
  "required_roles": ["programmer"],
  "review_required": false,
  "budget_level": "low",
  "assignees": [...],
  "result": "任务已完成...",
  "error": null,
  "created_at": "2024-01-01T00:00:00.000Z",
  "started_at": "2024-01-01T00:00:01.000Z",
  "completed_at": "2024-01-01T00:00:05.000Z",
  "estimated_cost": 0.01,
  "actual_cost": 0.005,
  "retry_count": 0,
  "success": true,
  "events": [
    // 内嵌事件（精简版）
    {
      "event_type": "task_created",
      "timestamp": "2024-01-01T00:00:00.000Z",
      "actor": "sean"
    }
  ]
}
```

---

### 2.5 设置接口

#### `GET /settings` - 获取设置

```typescript
// Response
{
  "company": {
    "name": "AI 虚拟公司"
  },
  "boss": {
    "name": "Sean"
  },
  "secretary": {
    "name": "花枝鼠",
    "model": "MiniMax-M2.5"
  },
  "budget": {
    "daily_limit_usd": 10,
    "weekly_limit_usd": 50,
    "monthly_limit_usd": 200,
    "alert_thresholds": [0.5, 0.8, 1.0],
    "enforcement": {
      "soft_limit": "warn",
      "hard_limit": "block"
    }
  },
  "governance": {
    "consecutive_errors": {
      "same_type_count": 3,
      "action": "training_flag"
    },
    "appeal": {
      "enabled": true,
      "channel": "enforcement"
    }
  },
  "archive": {
    "retention_days": 30
  }
}
```

#### `POST /settings` - 更新设置

```typescript
// Request
{
  "budget": {
    "daily_limit_usd": 15,     // 可选，更新预算限制
    "alert_thresholds": [0.6, 0.85, 1.0]
  },
  "governance": {
    "consecutive_errors": {
      "same_type_count": 5
    }
  }
}

// Response
{
  "success": true,
  "message": "Settings updated successfully",
  "updated_at": "2024-01-01T00:00:00.000Z"
}
```

#### `POST /settings/test` - 测试设置

```typescript
// Request
{
  "type": "api_key" | "model_connection" | "budget",
  "config": {
    "api_key": "sk-xxx",       // 仅用于测试
    "model": "qwen3.5-plus"
  }
}

// Response
{
  "success": true,
  "message": "API key validated successfully",
  "details": {
    "quota_remaining": 1000000,
    "expires_at": "2024-02-01T00:00:00.000Z"
  }
}

// Response (失败)
{
  "success": false,
  "message": "Invalid API key",
  "error_code": "INVALID_API_KEY"
}
```

---

### 2.6 引擎控制接口

#### `GET /engine/info` - 引擎信息

```typescript
// Response
{
  "version": "1.0.0",
  "name": "AI 虚拟公司引擎",
  "build_time": "2024-01-01T00:00:00.000Z",
  "modules": [
    {
      "name": "orchestrator",
      "status": "ready",
      "version": "1.0.0"
    },
    {
      "name": "task-router",
      "status": "ready",
      "version": "1.0.0"
    },
    {
      "name": "worker-pool",
      "status": "ready",
      "version": "1.0.0"
    },
    {
      "name": "validator",
      "status": "ready",
      "version": "1.0.0"
    },
    {
      "name": "enforcement",
      "status": "ready",
      "version": "1.0.0"
    }
  ],
  "config": {
    "loaded_from": "ai-company/company.yaml",
    "last_reload": "2024-01-01T00:00:00.000Z"
  }
}
```

#### `POST /engine/reload` - 重载配置

```typescript
// Request (可选)
{
  "force": false,              // 是否强制重载
  "target": "budget" | "all"   // 可选，重载特定部分
}

// Response
{
  "success": true,
  "message": "Configuration reloaded successfully",
  "reloaded_at": "2024-01-01T00:00:00.000Z",
  "details": {
    "budget": true,
    "governance": true,
    "agents": true,
    "models": true
  }
}
```

---

## 3. 目录结构建议

```
api/
├── API-DESIGN.md              # 本文档
├── index.ts                   # API 入口，导出所有路由
├── server.ts                  # HTTP Server (可选，如不使用 Tauri IPC)
├── routes/                    # 路由层
│   ├── index.ts               # 路由汇总
│   ├── health.ts              # 系统状态接口
│   ├── tasks.ts               # 任务接口
│   ├── events.ts              # 任务事件接口
│   ├── archives.ts            # 档案接口
│   ├── settings.ts            # 设置接口
│   └── engine.ts              # 引擎控制接口
├── services/                  # 业务服务层
│   ├── orchestrator-service.ts  # 已存在，扩展
│   ├── task-service.ts        # 任务服务（新建）
│   ├── event-service.ts       # 事件服务（新建）
│   ├── archive-service.ts     # 档案服务（新建）
│   ├── settings-service.ts    # 设置服务（新建）
│   └── engine-service.ts      # 引擎服务（新建）
├── dto/                       # Data Transfer Objects
│   ├── index.ts
│   ├── task.dto.ts
│   ├── event.dto.ts
│   ├── archive.dto.ts
│   ├── settings.dto.ts
│   └── engine.dto.ts
├── middleware/                # 中间件
│   ├── index.ts
│   ├── error-handler.ts
│   ├── validate.ts
│   └── rate-limit.ts
└── tauri/                     # Tauri 专用
    ├── commands.ts            # Tauri 命令定义
    └── ipc.ts                 # IPC 通信层
```

**关键设计原则**：
1. **分层清晰**：routes → services → core modules
2. **DTO 隔离**：API 请求/响应与内部类型解耦
3. **Tauri 兼容**：使用 `commands.ts` 暴露给前端

---

## 4. 数据结构定义（DTO）

### 4.1 Task DTOs

```typescript
// api/dto/task.dto.ts

import { TaskType, TaskComplexity, TaskStatus, TaskRiskLevel } from '../../ai-company/types';

// 创建任务请求
export interface CreateTaskRequest {
  description: string;
  options?: {
    type?: TaskType;
    complexity?: TaskComplexity;
    budget_level?: 'low' | 'medium' | 'high';
    required_roles?: string[];
    blocking?: boolean;
  };
}

// 任务列表查询
export interface TaskListQuery {
  status?: TaskStatus;
  type?: TaskType;
  limit?: number;
  offset?: number;
}

// 任务列表响应
export interface TaskListResponse {
  tasks: TaskSummary[];
  total: number;
  limit: number;
  offset: number;
}

// 任务摘要
export interface TaskSummary {
  id: string;
  description: string;
  type: TaskType;
  complexity: TaskComplexity;
  risk_level: TaskRiskLevel;
  status: TaskStatus;
  required_roles: string[];
  created_at: string;
  completed_at?: string;
  actual_cost?: number;
}

// 任务详情响应
export interface TaskDetailResponse extends TaskSummary {
  assignees: AgentSummary[];
  result?: string;
  error?: string;
  started_at?: string;
  estimated_cost?: number;
  retry_count: number;
  success: boolean;
  review_required: boolean;
  budget_level: 'low' | 'medium' | 'high';
}

// Agent 摘要
interface AgentSummary {
  id: string;
  name: string;
  role: string;
  model: string;
}
```

### 4.2 Event DTOs

```typescript
// api/dto/event.dto.ts

import { EventType } from '../../ai-company/types';

// 事件查询
export interface EventQuery {
  limit?: number;
  offset?: number;
  event_type?: EventType;
}

// 事件响应
export interface EventResponse {
  task_id: string;
  events: EventItem[];
  total: number;
}

// 事件项
export interface EventItem {
  event_id: string;
  task_id: string;
  event_type: EventType;
  timestamp: string;
  actor: string;
  payload: Record<string, any>;
}
```

### 4.3 Settings DTOs

```typescript
// api/dto/settings.dto.ts

// 设置响应
export interface SettingsResponse {
  company: {
    name: string;
  };
  boss: {
    name: string;
  };
  secretary: {
    name: string;
    model: string;
  };
  budget: {
    daily_limit_usd: number;
    weekly_limit_usd: number;
    monthly_limit_usd: number;
    alert_thresholds: number[];
    enforcement: {
      soft_limit: 'warn' | 'block';
      hard_limit: 'warn' | 'block';
    };
  };
  governance: {
    consecutive_errors: {
      same_type_count: number;
      action: string;
    };
    appeal: {
      enabled: boolean;
      channel: string;
    };
  };
  archive: {
    retention_days: number;
  };
}

// 更新设置请求
export interface UpdateSettingsRequest {
  budget?: Partial<SettingsResponse['budget']>;
  governance?: Partial<SettingsResponse['governance']>;
  archive?: Partial<SettingsResponse['archive']>;
}

// 测试设置请求
export interface TestSettingsRequest {
  type: 'api_key' | 'model_connection' | 'budget';
  config: Record<string, any>;
}
```

---

## 5. 与现有模块的调用关系

### 5.1 调用图

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              API Layer (Tauri/IPC)                          │
├─────────────────────────────────────────────────────────────────────────────┤
│  routes/                                                                    │
│  ├── tasks.ts ──────────────► services/task-service.ts                     │
│  │                                 │                                        │
│  │                                 ▼                                        │
│  │                    ┌────────────────────────┐                           │
│  │                    │   Orchestrator         │                           │
│  │                    │ (ai-company/)          │                           │
│  │                    └────────────────────────┘                           │
│  │                                 │                                        │
│  │                    ┌────────────┴────────────┐                          │
│  │                    ▼                         ▼                          │
│  │          task-router.ts            worker-pool.ts                       │
│  │                    │                         │                          │
│  │                    └────────────┬────────────┘                          │
│  │                                 │                                        │
│  │                                 ▼                                        │
│  │                         validator.ts                                    │
│  │                                 │                                        │
│  │                                 ▼                                        │
│  │                         enforcement.ts                                  │
│  │                                                                      │
│  ├── events.ts ───────────────► services/event-service.ts                  │
│  │                                 │                                        │
│  │                                 ▼                                        │
│  │                         event-log.ts                                    │
│  │                                                                      │
│  ├── archives.ts ─────────────► services/archive-service.ts                │
│  │                                 │                                        │
│  │                                 ▼                                        │
│  │                         档案室/ (文件系统)                               │
│  │                                                                      │
│  ├── settings.ts ─────────────► services/settings-service.ts               │
│  │                                 │                                        │
│  │                                 ▼                                        │
│  │                    load-company-config.ts                              │
│  │                                                                      │
│  ├── engine.ts ───────────────► services/engine-service.ts                 │
│  │                                 │                                        │
│  │                                 ▼                                        │
│  │                    load-company-config.ts                              │
│  │                         + orchestrator.ts                               │
│  │                                                                      │
│  └── health.ts ───────────────► services/health-service.ts                 │
│                                    │                                        │
│              ┌─────────────────────┼─────────────────────┐                │
│              ▼                     ▼                     ▼                │
│     cost-tracker.ts       performance-tracker.ts   event-log.ts           │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 服务层实现要点

#### TaskService (`services/task-service.ts`)

```typescript
import { orchestrator } from '../../ai-company/orchestrator';
import { taskRouter } from '../../ai-company/task-router';
import { loadCompanyConfig } from '../../ai-company/load-company-config';

export class TaskService {
  async createTask(req: CreateTaskRequest): Promise<TaskDetailResponse> {
    // 1. 调用 orchestrator.createTask()
    const task = orchestrator.createTask(req.description);
    
    // 2. 如果指定了选项，更新任务属性
    if (req.options) {
      // ... 更新任务配置
    }
    
    // 3. 如果非阻塞，立即返回；否则等待完成
    if (!req.options?.blocking) {
      // 异步派发
      orchestrator.dispatchTask(task.id).catch(console.error);
    } else {
      await orchestrator.dispatchTask(task.id);
    }
    
    return this.getTaskById(task.id);
  }

  async getTaskById(taskId: string): Promise<TaskDetailResponse | null> {
    const task = orchestrator.getTask(taskId);
    if (!task) return null;
    return this.toDetailResponse(task);
  }

  async listTasks(query: TaskListQuery): Promise<TaskListResponse> {
    const tasks = orchestrator.getAllTasks();
    // ... 过滤、分页
    return { tasks: summary, total, limit, offset };
  }

  private toDetailResponse(task: Task): TaskDetailResponse {
    // 转换内部类型到 DTO
  }
}
```

#### EventService (`services/event-service.ts`)

```typescript
import { 
  getTaskEvents, 
  getRecentEvents 
} from '../../ai-company/event-log';

export class EventService {
  async getTaskEvents(taskId: string, query: EventQuery) {
    let events = getTaskEvents(taskId);
    
    if (query.event_type) {
      events = events.filter(e => e.event_type === query.event_type);
    }
    
    // 分页处理
    const total = events.length;
    const start = query.offset || 0;
    const end = start + (query.limit || 50);
    
    return {
      task_id: taskId,
      events: events.slice(start, end).map(this.toEventItem),
      total
    };
  }

  private toEventItem(event: Event): EventItem {
    return {
      ...event,
      timestamp: event.timestamp.toISOString()
    };
  }
}
```

#### ArchiveService (`services/archive-service.ts`)

```typescript
import * as fs from 'fs';
import * as path from 'path';

const ARCHIVE_DIR = path.join(__dirname, '../../ai-company/档案室/tasks');

export class ArchiveService {
  async listArchives(query: ArchiveQuery) {
    const files = fs.readdirSync(ARCHIVE_DIR);
    // ... 读取、过滤、分页
  }

  async getArchiveById(taskId: string) {
    const filePath = path.join(ARCHIVE_DIR, `${taskId}.json`);
    if (!fs.existsSync(filePath)) return null;
    
    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content);
  }
}
```

#### SettingsService (`services/settings-service.ts`)

```typescript
import { 
  loadCompanyConfig, 
  refreshConfig, 
  validateConfig 
} from '../../ai-company/load-company-config';

export class SettingsService {
  async getSettings(): Promise<SettingsResponse> {
    const config = loadCompanyConfig();
    return this.toSettingsResponse(config);
  }

  async updateSettings(req: UpdateSettingsRequest): Promise<UpdateResponse> {
    // 1. 读取当前配置
    const config = loadCompanyConfig();
    
    // 2. 合并更新
    const updated = { ...config, ...req };
    
    // 3. 验证配置
    const errors = validateConfig(updated);
    if (errors.length > 0) {
      throw new Error(`Invalid config: ${errors.join(', ')}`);
    }
    
    // 4. 写回 company.yaml（需要 fs 操作）
    // ... 写回配置
    
    // 5. 刷新缓存
    refreshConfig();
    
    return { success: true, updated_at: new Date().toISOString() };
  }

  async testSettings(req: TestSettingsRequest): Promise<TestResponse> {
    // 根据 type 执行不同测试
    switch (req.type) {
      case 'api_key':
        return this.testApiKey(req.config);
      case 'model_connection':
        return this.testModelConnection(req.config);
      default:
        throw new Error(`Unknown test type: ${req.type}`);
    }
  }
}
```

---

## 6. Tauri 集成说明

### 6.1 命令定义 (`api/tauri/commands.ts`)

```typescript
import { invoke } from '@tauri-apps/api/core';

// 系统状态
export async function healthCheck() {
  return invoke('health_check');
}

export async function getSystemStatus() {
  return invoke('get_system_status');
}

// 任务
export async function createTask(description: string, options?: any) {
  return invoke('create_task', { description, options });
}

export async function getTasks(query?: any) {
  return invoke('get_tasks', { query });
}

export async function getTaskById(taskId: string) {
  return invoke('get_task_by_id', { taskId });
}

// 事件
export async function getTaskEvents(taskId: string, query?: any) {
  return invoke('get_task_events', { taskId, query });
}

// 档案
export async function getArchives(query?: any) {
  return invoke('get_archives', { query });
}

export async function getArchiveById(taskId: string) {
  return invoke('get_archive_by_id', { taskId });
}

// 设置
export async function getSettings() {
  return invoke('get_settings');
}

export async function updateSettings(settings: any) {
  return invoke('update_settings', { settings });
}

export async function testSettings(testType: string, config: any) {
  return invoke('test_settings', { testType, config });
}

// 引擎
export async function getEngineInfo() {
  return invoke('get_engine_info');
}

export async function reloadEngine(options?: any) {
  return invoke('reload_engine', { options });
}
```

### 6.2 Rust 后端注册 (`src-tauri/src/commands.rs`)

```rust
use tauri::command;

#[command]
pub fn health_check() -> Result<serde_json::Value, String> {
    // 调用 Rust 或 Node.js 服务
}

#[command]
pub fn create_task(description: String, options: Option<serde_json::Value>) -> Result<serde_json::Value, String> {
    // 调用 api/services/task-service.ts
}

// ... 其他命令
```

---

## 7. 总结

### 7.1 需要新建的文件

| 文件 | 类型 | 说明 |
|------|------|------|
| `api/routes/*.ts` | 路由 | 6 个路由文件 |
| `api/services/task-service.ts` | 服务 | 任务服务 |
| `api/services/event-service.ts` | 服务 | 事件服务 |
| `api/services/archive-service.ts` | 服务 | 档案服务 |
| `api/services/settings-service.ts` | 服务 | 设置服务 |
| `api/services/engine-service.ts` | 服务 | 引擎服务 |
| `api/services/health-service.ts` | 服务 | 健康服务 |
| `api/dto/*.ts` | DTO | 数据传输对象 |
| `api/middleware/*.ts` | 中间件 | 错误处理、验证等 |
| `api/tauri/commands.ts` | Tauri | IPC 命令定义 |

### 7.2 需要修改的文件

| 文件 | 修改内容 |
|------|----------|
| `api/services/orchestrator-service.ts` | 扩展功能，集成新服务 |
| `src-tauri/src/main.rs` | 注册 Tauri 命令 |

### 7.3 安全考虑

1. **敏感信息过滤**：API 响应中过滤敏感配置（如真实 API Key）
2. **输入验证**：所有请求参数需校验
3. **速率限制**：防止滥用（可选）
4. **Tauri 沙盒**：命令在安全上下文中执行

### 7.4 后续扩展

- **WebSocket 支持**：任务事件实时推送
- **文件上传**：支持代码文件作为任务输入
- **批量操作**：批量创建/查询任务
- **插件系统**：可插拔的验证器/处理器