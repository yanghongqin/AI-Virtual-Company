/**
 * AI Virtual Company - Local API Server
 * 本地引擎服务，供 Tauri Desktop 调用
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// ES 模块兼容
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 路由
import healthRoutes from './routes/health';
import systemRoutes from './routes/system';
import taskRoutes from './routes/tasks';
import archiveRoutes from './routes/archives';
import settingsRoutes from './routes/settings';
import engineRoutes from './routes/engine';
import chatRoutes from './routes/chat';
import agentsRoutes from './routes/agents';
import executionActionsRoutes from './routes/execution-actions';

// 配置
const PORT = process.env.AI_COMPANY_PORT || 3100;
const HOST = process.env.AI_COMPANY_HOST || 'localhost';

// 创建 Express 应用
const app: Express = express();

// ============================================
// 中间件
// ============================================

// CORS 中间件 - 允许 Tauri Desktop 跨域调用
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (_req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// JSON 解析
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 请求日志
app.use((req: Request, _res: Response, next: NextFunction) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next();
});

// ============================================
// 路由注册
// ============================================

app.use('/health', healthRoutes);
app.use('/system', systemRoutes);
app.use('/tasks', taskRoutes);
app.use('/archives', archiveRoutes);
app.use('/settings', settingsRoutes);
app.use('/engine', engineRoutes);
app.use('/chat', chatRoutes);
app.use('/agents', agentsRoutes);
app.use('/execution-actions', executionActionsRoutes);

// ============================================
// 错误处理
// ============================================

// 404 处理
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'Not Found',
    path: req.path,
    timestamp: Date.now(),
  });
});

// 全局错误处理
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  console.error('Error:', err.message);
  res.status(500).json({
    success: false,
    error: err.message,
    timestamp: Date.now(),
  });
});

// ============================================
// 启动服务器
// ============================================

async function startServer() {
  try {
    // 检查配置文件
    const configPath = path.resolve(__dirname, '../ai-company/company.yaml');
    if (!fs.existsSync(configPath)) {
      console.warn('⚠️ company.yaml not found at:', configPath);
    }

    // 启动监听
    app.listen(PORT, HOST, () => {
      console.log('');
      console.log('========================================');
      console.log('🚀 AI Virtual Company Engine API');
      console.log('========================================');
      console.log(`地址: http://${HOST}:${PORT}`);
      console.log('');
      console.log('可用接口:');
      console.log(`  GET  /health              - 健康检查`);
      console.log(`  GET  /system/status       - 系统状态`);
      console.log(`  POST /tasks               - 创建任务`);
      console.log(`  GET  /tasks               - 任务列表`);
      console.log(`  GET  /tasks/:id           - 任务详情`);
      console.log(`  GET  /tasks/:id/events    - 任务事件`);
      console.log(`  GET  /archives            - 档案列表`);
      console.log(`  GET  /archives/:id        - 档案详情`);
      console.log(`  GET  /settings            - 获取设置`);
      console.log(`  POST /settings            - 更新设置`);
      console.log(`  POST /settings/test       - 测试设置`);
      console.log(`  GET  /engine/info         - 引擎信息`);
      console.log(`  POST /engine/reload       - 重载配置`);
      console.log(`  GET  /chat/stream         - 聊天 SSE 流`);
      console.log(`  POST /execution-actions/submit        - 提交高风险动作`);
      console.log(`  POST /execution-actions/:id/approve   - 审批并执行动作`);
      console.log(`  POST /execution-actions/:id/cancel    - 取消动作`);
      console.log(`  GET  /execution-actions               - 动作列表`);
      console.log(`  GET  /execution-actions/:id           - 动作详情`);
      console.log('========================================');
      console.log('');
    });
  } catch (error) {
    console.error('启动失败:', error);
    process.exit(1);
  }
}

startServer();

export default app;
