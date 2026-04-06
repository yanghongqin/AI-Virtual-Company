# AI Virtual Company - Local API Engine

本地 AI 引擎服务，供 Tauri Desktop 调用。

## 快速启动

```bash
# 安装依赖（如果还没有）
pnpm install

# 启动 API 服务
npx tsx api/server.ts
```

## 默认端口

- 端口: 3100
- 地址: http://localhost:3100

## 可用接口

### 健康检查
- `GET /health` - 健康检查

### 系统状态
- `GET /system/status` - 系统状态

### 任务管理
- `POST /tasks` - 创建任务
- `GET /tasks` - 任务列表
- `GET /tasks/:id` - 任务详情

### 事件流
- `GET /tasks/:id/events` - 任务事件

### 档案
- `GET /archives` - 档案列表
- `GET /archives/:id` - 档案详情

### 设置
- `GET /settings` - 获取设置
- `POST /settings` - 更新设置
- `POST /settings/test` - 测试设置

### 引擎控制
- `GET /engine/info` - 引擎信息
- `POST /engine/reload` - 重载配置

### 聊天调度（SSE）
- `POST /chat/message` - 发送消息并触发路由
- `GET /chat/stream/:sessionId` - 订阅会话事件流

说明：当 `/chat/message` 先于 SSE 建连时，后端会暂存会话事件；
`/chat/stream/:sessionId` 建立后先 flush 缓冲事件，再实时推送。
路由冲突（`@秘书 + @直连agent` 或 `@多个直连agent`）统一返回 400：`只能指定一个执行 agent`。

## 测试接口

```bash
# 健康检查
curl http://localhost:3100/health

# 系统状态
curl http://localhost:3100/system/status

# 创建任务
curl -X POST http://localhost:3100/tasks \
  -H "Content-Type: application/json" \
  -d '{"input": "帮我分析一下项目代码", "taskType": "analysis"}'

# 任务列表
curl http://localhost:3100/tasks

# 引擎信息
curl http://localhost:3100/engine/info
```

## 目录结构

```
api/
├── server.ts          # HTTP 服务入口
├── routes/            # 路由定义
│   ├── health.ts
│   ├── system.ts
│   ├── tasks.ts
│   ├── events.ts
│   ├── archives.ts
│   ├── settings.ts
│   └── engine.ts
├── controllers/       # 控制器
├── services/          # 服务层
├── dto/               # 数据传输对象
└── mappers/           # 格式转换
```

## 与 Tauri Desktop 集成

在 Tauri Desktop 中配置 API 地址：

```typescript
const API_BASE = 'http://localhost:3100';

// 创建任务
const response = await fetch(`${API_BASE}/tasks`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ input: '任务描述' }),
});
```

---

*AI Virtual Company Engine v1.0.0*