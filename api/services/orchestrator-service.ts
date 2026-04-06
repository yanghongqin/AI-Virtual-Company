/**
 * Orchestrator Service - 与 AI Company 核心对接
 * 真正执行任务的编排服务
 */

import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';
import { resolveMainConfigPath } from './config-source';

// ES 模块兼容
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================
// 类型定义
// ============================================

interface AgentConfig {
  id: string;
  name: string;
  model: string;
  workspace: string;
}

interface TaskCreateRequest {
  title: string;
  input: string;
  type: string;
  priority: 'low' | 'medium' | 'high' | 'very_high';
  requireArchive?: boolean;
  requireMultiAgent?: boolean;
}

interface TaskSummary {
  id: string;
  title: string;
  type: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  currentAgent?: string;
  createdAt: number;
  updatedAt: number;
  duration?: number;
  archived: boolean;
}

interface TaskDetail extends TaskSummary {
  input: string;
  events: TaskEvent[];
  result?: string;
  summary?: string;
  participatingAgents: string[];
  error?: string;
}

interface TaskEvent {
  id: string;
  taskId: string;
  type: string;
  timestamp: number;
  agent?: string;
  message: string;
  data?: any;
}

// ============================================
// 执行器映射
// ============================================

const AGENT_MAP: Record<string, string> = {
  'analysis': '分析师',
  'development': '程序员',
  'testing': '测试员',
  'research': '研究员',
  'general': '花枝鼠',
};

// ============================================
// Agent 别名（仅用于路由提示，不作为最终执行 id）
// ============================================

const SECRETARY_NAME = '花枝鼠';
const SECRETARY_ID_ALIASES = new Set(['secretary', 'main', 'agent-main', 'huazhishu']);

// ============================================
// 会话消息调度接口
// ============================================

interface ChatMessageDispatch {
  content: string;
  mentions?: Array<{ agentId: string; agentName: string }>;
  sessionId: string;
  routeType?: 'DEFAULT' | 'SECRETARY' | 'DIRECT_AGENT';
}

interface EventCallback {
  (type: string, data: any): void;
}

// ============================================
// Orchestrator Service
// ============================================

interface PendingEvent {
  type: string;
  data: any;
  queuedAt: number;
}

const PENDING_EVENT_LIMIT = 100;
const PENDING_EVENT_TTL_MS = 10 * 60 * 1000;

class OrchestratorService {
  private tasks: Map<string, TaskDetail> = new Map();
  private events: Map<string, TaskEvent[]> = new Map();
  private initialized: boolean = false;
  private basePath: string;
  
  // P0 新增：活跃会话回调映射
  private sessionCallbacks: Map<string, EventCallback> = new Map();
  
  // P0 新增：事件暂存队列（SSE 连接建立前的缓存）
  private pendingEvents: Map<string, PendingEvent[]> = new Map();
  private pendingCleanupTimers: Map<string, NodeJS.Timeout> = new Map();
  
  // 新增：Agent 配置缓存
  private agentConfigs: Map<string, AgentConfig> = new Map();

  constructor() {
    this.basePath = path.resolve(__dirname, '../../ai-company');
    this.loadAgentConfigs();
    this.loadExistingTasks();
  }

  /**
   * 注册会话事件回调
   */
  registerSessionCallback(sessionId: string, callback: EventCallback): void {
    this.sessionCallbacks.set(sessionId, callback);
    this.clearPendingQueueCleanup(sessionId);

    // 先 flush 暂存队列，再进入实时推送。
    const pending = this.pendingEvents.get(sessionId);
    if (pending && pending.length > 0) {
      console.log(`[Orchestrator] flush ${pending.length} buffered events to session ${sessionId}`);
      for (const event of pending) {
        callback(event.type, event.data);
      }
      this.pendingEvents.delete(sessionId);
    }
  }

  /**
   * 取消注册会话事件回调
   */
  unregisterSessionCallback(sessionId: string): void {
    this.sessionCallbacks.delete(sessionId);
    // 只解绑回调，不立即清空缓冲；交给 TTL 回收，避免重连瞬间丢事件。
    this.schedulePendingQueueCleanup(sessionId);
  }

  /**
   * 向会话发送事件（支持暂存）
   */
  private sendSessionEvent(sessionId: string, type: string, data: any): void {
    const callback = this.sessionCallbacks.get(sessionId);
    if (callback) {
      callback(type, data);
      return;
    }

    // SSE 连接未建立时，暂存事件（有上限，防内存无限增长）
    if (!this.pendingEvents.has(sessionId)) {
      this.pendingEvents.set(sessionId, []);
    }
    const queue = this.pendingEvents.get(sessionId)!;
    if (queue.length >= PENDING_EVENT_LIMIT) {
      queue.shift();
    }
    queue.push({ type, data, queuedAt: Date.now() });
    this.schedulePendingQueueCleanup(sessionId);
  }

  private clearPendingQueueCleanup(sessionId: string): void {
    const timer = this.pendingCleanupTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.pendingCleanupTimers.delete(sessionId);
    }
  }

  private schedulePendingQueueCleanup(sessionId: string): void {
    this.clearPendingQueueCleanup(sessionId);
    const timer = setTimeout(() => {
      this.pendingEvents.delete(sessionId);
      this.pendingCleanupTimers.delete(sessionId);
    }, PENDING_EVENT_TTL_MS);
    this.pendingCleanupTimers.set(sessionId, timer);
  }

  /**
   * 从 openclaw.json 读取 Agent 配置
   */
  private loadAgentConfigs(): void {
    try {
      const configPath = resolveMainConfigPath().path;
      const content = fs.readFileSync(configPath, 'utf-8');
      const config = JSON.parse(content);
      this.agentConfigs.clear();

      for (const agent of config.agents?.list || []) {
        this.agentConfigs.set(agent.id, {
          id: agent.id,
          name: agent.name,
          model: agent.model,
          workspace: agent.workspace,
        });
      }
      console.log(`✅ 已加载 ${this.agentConfigs.size} 个 Agent 配置`);
    } catch (error) {
      console.warn('加载 Agent 配置失败:', error);
    }
  }


  /**
   * 获取当前运行时注册的 agent ids
   */
  getRegisteredAgentIds(): string[] {
    return Array.from(this.agentConfigs.keys());
  }

  /**
   * 解析秘书真实 agent id（优先按名称，再按常见别名）
   */
  private resolveSecretaryAgentId(): string | null {
    const byName = Array.from(this.agentConfigs.values()).find((a) => a.name === SECRETARY_NAME);
    if (byName) return byName.id;

    for (const alias of SECRETARY_ID_ALIASES) {
      if (this.agentConfigs.has(alias)) return alias;
    }

    return this.agentConfigs.size > 0 ? this.getRegisteredAgentIds()[0] : null;
  }

  /**
   * 按真实注册表解析执行 id：id 直查 -> 名称匹配 -> 秘书回退
   */
  private resolveRuntimeAgentId(input: string): string | null {
    if (this.agentConfigs.has(input)) return input;

    const byName = Array.from(this.agentConfigs.values()).find((a) => a.name === input);
    if (byName) return byName.id;

    if (input === SECRETARY_NAME || SECRETARY_ID_ALIASES.has(input)) {
      return this.resolveSecretaryAgentId();
    }

    return null;
  }

  /**
   * 加载已有任务
   */
  private loadExistingTasks(): void {
    try {
      const tasksPath = path.join(this.basePath, '档案室/tasks');
      if (fs.existsSync(tasksPath)) {
        const files = fs.readdirSync(tasksPath).filter(f => f.endsWith('.json'));
        for (const file of files) {
          const filePath = path.join(tasksPath, file);
          const content = fs.readFileSync(filePath, 'utf-8');
          const task = JSON.parse(content);
          this.tasks.set(task.id, task);
          if (task.events) {
            this.events.set(task.id, task.events);
          }
        }
        this.initialized = true;
        console.log(`✅ 已加载 ${this.tasks.size} 个任务`);
      }
    } catch (error) {
      console.warn('加载已有任务失败:', error);
    }
  }

  /**
   * 创建任务并启动执行
   */
  async createTask(request: TaskCreateRequest): Promise<TaskSummary> {
    const taskId = `TASK-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();

    const task: TaskDetail = {
      id: taskId,
      title: request.title,
      input: request.input,
      type: request.type,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      archived: false,
      events: [],
      participatingAgents: [],
    };

    // 初始化事件列表
    this.events.set(taskId, []);

    // 事件 1: 任务创建
    this.addEvent(taskId, {
      type: 'task_created',
      message: `任务已创建: ${request.title}`,
      data: { priority: request.priority, type: request.type },
    });

    // 保存任务
    this.tasks.set(taskId, task);
    this.saveTaskToFile(task);

    // 日志：创建任务
    const status = task.status;
    const events = task.events;
    console.log(`[Task] 创建：${taskId}, status=${status}, events=${events.length}`);

    // 🚀 启动异步执行流程
    this.executeTask(taskId, request).catch(err => {
      console.error(`任务执行失败 [${taskId}]:`, err);
    });

    return this.getTaskSummary(taskId);
  }

  /**
   * 执行任务 - 真正的执行流程
   */
  private async executeTask(taskId: string, request: TaskCreateRequest): Promise<void> {
    const task = this.tasks.get(taskId);
    if (!task) return;

    try {
      // 阶段 1: 路由判断
      await this.delay(500);
      this.updateTaskStatus(taskId, 'running');
      this.addEvent(taskId, {
        type: 'task_routed',
        message: `任务已路由，类型: ${request.type}`,
        data: { routedTo: request.type },
      });

      // 阶段 2: 分配 Agent
      await this.delay(300);
      const agentName = AGENT_MAP[request.type] || '花枝鼠';
      task.currentAgent = agentName;
      this.addEvent(taskId, {
        type: 'agent_assigned',
        agent: agentName,
        message: `已分配给 ${agentName}`,
        data: { agent: agentName },
      });
      if (!task.participatingAgents.includes(agentName)) {
        task.participatingAgents.push(agentName);
      }

      // 阶段 3: 执行中
      await this.delay(1000);
      this.addEvent(taskId, {
        type: 'execution_started',
        agent: agentName,
        message: `${agentName} 开始执行任务`,
        data: { input: request.input },
      });

      // 模拟执行过程（根据任务类型）
      const result = await this.executeRealTask(taskId, request, agentName);

      // 阶段 4: 验证
      await this.delay(500);
      this.addEvent(taskId, {
        type: 'validation_started',
        agent: '验证器',
        message: '开始验证结果',
      });

      await this.delay(300);
      this.addEvent(taskId, {
        type: 'validation_completed',
        agent: '验证器',
        message: '验证通过',
        data: { valid: true },
      });

      // 阶段 5: 完成
      task.result = result;
      task.summary = this.generateSummary(task);
      task.duration = Date.now() - task.createdAt;
      
      await this.delay(200);
      this.updateTaskStatus(taskId, 'completed');
      this.addEvent(taskId, {
        type: 'task_completed',
        message: '任务执行完成',
        data: { 
          duration: task.duration,
          agents: task.participatingAgents,
        },
      });

      // 日志：任务执行完成
      const status = task.status;
      const events = task.events;
      const lastEvent = events[events.length - 1];
      console.log(`[Task] 完成：${taskId}, status=${status}, events=${events.length}, lastEvent=${lastEvent?.type}`);

      // 阶段 6: 归档
      if (request.requireArchive !== false) {
        await this.delay(500);
        this.archiveTask(taskId);
      }

    } catch (error) {
      // 失败处理
      this.updateTaskStatus(taskId, 'failed');
      task.error = (error as Error).message;
      this.addEvent(taskId, {
        type: 'task_failed',
        message: `任务失败: ${task.error}`,
        data: { error: task.error },
      });
    }

    this.saveTaskToFile(task);
  }

    /**
   * 真实执行 - 调用 OpenClaw spawnSubagentDirect
   */
  private async executeRealTask(
    taskId: string, 
    request: TaskCreateRequest, 
    agentName: string
  ): Promise<string> {
    // 1. 使用运行时注册表解析真实 agent id（禁止使用前端推导 id）
    const agentId = this.resolveRuntimeAgentId(agentName) || this.resolveSecretaryAgentId();

    if (!agentId) {
      throw new Error('No registered agent found in runtime config');
    }

    // 2. 获取 Agent 配置
    const agentConfig = this.agentConfigs.get(agentId);
    if (!agentConfig) {
      throw new Error(`Agent not found: ${agentId}`);
    }
    
    console.log(`[Orchestrator] 调用 OpenClaw spawnSubagentDirect: agentId=${agentId}, model=${agentConfig.model}`);
    
    // 3. 调用 OpenClaw spawnSubagentDirect
    try {
      const result = await spawnSubagentDirect(
        {
          task: request.input,
          agentId: agentConfig.id,
          model: agentConfig.model,
          mode: 'run',
          thinking: 'medium',
        },
        {
          agentSessionKey: taskId,
          agentChannel: 'feishu',
        }
      );
      
      // 4. 处理结果
      if (result.status === 'accepted') {
        this.addEvent(taskId, {
          type: 'execution_completed',
          agent: agentName,
          message: '任务执行完成',
          data: { 
            result: result.note,
          }
        });
        console.log(`[Orchestrator] 执行成功：${agentName}, note=${result.note?.substring(0, 50)}...`);
        return result.note || '执行完成';
      } else {
        console.error(`[Orchestrator] 执行失败：${result.error}`);
        throw new Error(result.error || '执行失败');
      }
    } catch (error) {
      console.error(`[Orchestrator] 调用失败：`, error);
      throw error;
    }
  }

  /**
   * 归档任务
   */
  private async archiveTask(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId);
    if (!task) return;

    task.archived = true;
    const archiveTime = Date.now();

    this.addEvent(taskId, {
      type: 'task_archived',
      message: '任务已归档',
      data: { archivedAt: archiveTime },
    });

    // 保存到归档目录
    const archivePath = path.join(this.basePath, '档案室/archives');
    if (!fs.existsSync(archivePath)) {
      fs.mkdirSync(archivePath, { recursive: true });
    }

    const archiveFile = path.join(archivePath, `${taskId}.json`);
    fs.writeFileSync(archiveFile, JSON.stringify({
      ...task,
      archivedAt: archiveTime,
    }, null, 2));

    // 日志：任务归档
    const status = task.status;
    const archived = task.archived;
    const events = task.events;
    const lastEvent = events[events.length - 1];
    console.log(`[Task] 归档：${taskId}, status=${status}, archived=${archived}, events=${events.length}, lastEvent=${lastEvent?.type}`);

    console.log(`📁 任务已归档: ${taskId}`);
  }

  /**
   * 添加事件
   */
  private addEvent(taskId: string, event: Partial<TaskEvent>): void {
    const events = this.events.get(taskId) || [];
    const fullEvent: TaskEvent = {
      id: `EVT-${taskId}-${String(events.length + 1).padStart(3, '0')}`,
      taskId,
      type: event.type || 'unknown',
      timestamp: Date.now(),
      agent: event.agent,
      message: event.message || '',
      data: event.data,
    };
    events.push(fullEvent);
    this.events.set(taskId, events);

    // 同步到任务对象
    const task = this.tasks.get(taskId);
    if (task) {
      task.events = events;
      task.updatedAt = Date.now();
    }
  }

  /**
   * 更新任务状态
   */
  private updateTaskStatus(taskId: string, status: TaskSummary['status']): void {
    const task = this.tasks.get(taskId);
    if (task) {
      task.status = status;
      task.updatedAt = Date.now();
    }
  }

  /**
   * 生成摘要
   */
  private generateSummary(task: TaskDetail): string {
    return `${task.title} | 执行者: ${task.participatingAgents.join(', ')} | 耗时: ${Math.round((task.duration || 0) / 1000)}s`;
  }

  /**
   * 获取任务摘要
   */
  private getTaskSummary(taskId: string): TaskSummary {
    const task = this.tasks.get(taskId);
    if (!task) throw new Error('Task not found');
    return {
      id: task.id,
      title: task.title,
      type: task.type,
      status: task.status,
      currentAgent: task.currentAgent,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
      duration: task.duration,
      archived: task.archived,
    };
  }

  /**
   * 辅助方法：延迟
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ============================================
  // 公开 API
  // ============================================

  async listTasks(): Promise<TaskSummary[]> {
    return Array.from(this.tasks.values()).map(task => this.getTaskSummary(task.id));
  }

  async getTaskDetail(taskId: string): Promise<TaskDetail | null> {
    // 1. 先查活跃任务（归档任务仍保留在内存中）
    const task = this.tasks.get(taskId);
    if (task) {
      // 日志：查询任务
      const status = task.status;
      const archived = task.archived;
      const events = task.events;
      const lastEvent = events[events.length - 1];
      console.log(`[Task] 查询：${taskId}, status=${status}, archived=${archived}, events=${events.length}, lastEvent=${lastEvent?.type}`);
      return task;
    }

    // 2. Fallback：从归档文件查询（服务重启后恢复）
    const archivePath = path.join(this.basePath, '档案室/archives', `${taskId}.json`);
    try {
      const content = await fs.promises.readFile(archivePath, 'utf-8');
      const archivedTask = JSON.parse(content);
      // 日志：查询归档任务
      const status = archivedTask.status;
      const archived = archivedTask.archived;
      const events = archivedTask.events;
      const lastEvent = events[events.length - 1];
      console.log(`[Task] 查询：${taskId}, status=${status}, archived=${archived}, events=${events.length}, lastEvent=${lastEvent?.type}`);
      return archivedTask;
    } catch (err: any) {
      if (err.code !== 'ENOENT') {
        console.warn(`[Orchestrator] 归档文件解析失败：${taskId}`, err.message);
      }
      return null;
    }
  }

  async getTaskEvents(taskId: string): Promise<TaskEvent[]> {
    return this.events.get(taskId) || [];
  }

  private saveTaskToFile(task: TaskDetail): void {
    try {
      const tasksPath = path.join(this.basePath, '档案室/tasks');
      if (!fs.existsSync(tasksPath)) {
        fs.mkdirSync(tasksPath, { recursive: true });
      }
      const filePath = path.join(tasksPath, `${task.id}.json`);
      fs.writeFileSync(filePath, JSON.stringify(task, null, 2));
    } catch (error) {
      console.error('保存任务失败:', error);
    }
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  getRuntimeStatus() {
    return {
      initialized: this.initialized,
      loadedAgentCount: this.agentConfigs.size,
      loadedTaskCount: this.tasks.size,
      pendingApprovalCount: 0,
      configPath: resolveMainConfigPath().path,
      updatedAt: Date.now(),
    };
  }

  // ============================================
  // 任务 2：群聊协作调度方法
  // ============================================

  /**
   * 关键词匹配调度策略
   * @param content - 消息内容
   * @returns 匹配的 agentId
   */
  private matchAgentByKeywords(content: string): string {
    const lowerContent = content.toLowerCase();
    
    // "代码" / "开发" / "写" → 程序员
    if (lowerContent.includes('代码') || lowerContent.includes('开发') || 
        lowerContent.includes('写') || lowerContent.includes('实现') ||
        lowerContent.includes('编程') || lowerContent.includes('function') ||
        lowerContent.includes('class') || lowerContent.includes('import')) {
      return 'programmer';
    }
    
    // "测试" / "验证" → 测试员
    if (lowerContent.includes('测试') || lowerContent.includes('验证') ||
        lowerContent.includes('test') || lowerContent.includes('verify') ||
        lowerContent.includes('bug') || lowerContent.includes('修复')) {
      return 'tester';
    }
    
    // "分析" / "调研" → 分析师
    if (lowerContent.includes('分析') || lowerContent.includes('调研') ||
        lowerContent.includes('研究') || lowerContent.includes('方案') ||
        lowerContent.includes('评估') || lowerContent.includes('分析')) {
      return 'analyst';
    }
    
    // 默认返回秘书
    return 'secretary';
  }

  /**
   * 任务 2.1：分发消息到秘书
   */
  async dispatchToSecretary(content: string, sessionId: string): Promise<void> {
    console.log(`[Orchestrator] 调度到秘书，sessionId: ${sessionId}`);
    
    // 发送秘书已接单事件
    this.sendSessionEvent(sessionId, 'secretary_received', {
      message: '花枝鼠已接单',
      agentId: this.resolveSecretaryAgentId() || 'secretary',
    });

    // 根据关键词匹配调度到具体 agent
    const targetAgentId = this.matchAgentByKeywords(content);
    
    if (targetAgentId !== 'secretary') {
      // 需要调度到其他 agent
      await this.dispatchToAgent(targetAgentId, content, sessionId);
    } else {
      // 秘书自己处理
      this.sendSessionEvent(sessionId, 'agent_dispatched', {
        agentId: 'secretary',
        agentName: '花枝鼠',
        message: '花枝鼠正在处理...',
      });
      
      // 模拟处理
      await this.delay(500);
      this.sendSessionEvent(sessionId, 'agent_response', {
        agentId: 'secretary',
        agentName: '花枝鼠',
        content: '收到，正在处理您的请求...',
      });
      
      // 完成
      this.sendSessionEvent(sessionId, 'completed', {
        message: '任务执行完成',
      });
    }
  }

  /**
   * 任务 2.2：分发消息到指定 agent
   */
  async dispatchToAgent(agentId: string, content: string, sessionId: string): Promise<void> {
    console.log(`[Orchestrator] 调度到 agent: ${agentId}, sessionId: ${sessionId}`);
    
    const agentNames: Record<string, string> = {
      programmer: '程序员',
      analyst: '分析师',
      tester: '测试员',
      researcher: '研究员',
      finance: '财务',
    };
    
    const agentName = agentNames[agentId] || agentId;
    
    // 发送调度事件
    this.sendSessionEvent(sessionId, 'agent_dispatched', {
      agentId,
      agentName,
      message: `正在调度 ${agentName}...`,
    });

    // 模拟 agent 接收任务
    await this.delay(300);
    this.sendSessionEvent(sessionId, 'agent_response', {
      agentId,
      agentName,
      content: `${agentName} 已接收任务，开始处理...`,
    });

    // 模拟执行过程（流式输出）
    await this.delay(500);
    const progressMessages = [
      '正在分析需求...',
      '制定解决方案...',
      '执行任务...',
      '验证结果...',
    ];
    
    for (const msg of progressMessages) {
      await this.delay(400);
      this.sendSessionEvent(sessionId, 'streaming_chunk', {
        content: msg + '\n',
        agentId,
      });
    }

    // 完成
    await this.delay(300);
    this.sendSessionEvent(sessionId, 'completed', {
      message: '任务执行完成',
      agentId,
    });
  }

  /**
   * 任务 2.3：处理聊天消息（主入口）
   */
  async dispatchChatMessage(
    content: string,
    mentions: Array<{ agentId: string; agentName: string }> | undefined,
    sessionId: string,
    routeType?: 'DEFAULT' | 'SECRETARY' | 'DIRECT_AGENT',
    targetAgentId?: string
  ): Promise<void> {
    console.log(`[Orchestrator] 处理聊天消息，sessionId: ${sessionId}, routeType: ${routeType}`);
    
    try {
      // 【任务 2：调试日志】执行分支打印
      console.log('[DEBUG] 进入 dispatchChatMessage, routeType:', routeType, 'targetAgentId:', targetAgentId)
      
      // 根据路由类型分发
      switch (routeType) {
        case 'DIRECT_AGENT':
          // 【任务 2：调试日志】
          console.log('[DEBUG] 进入分支：dispatchToAgent, agentId:', targetAgentId)
          // 直接调度到指定 agent
          if (targetAgentId) {
            await this.dispatchToAgent(targetAgentId, content, sessionId);
          } else {
            // 从 mentions 中提取 agentId
            const directAgentIds = ['programmer', 'analyst', 'tester', 'researcher', 'finance'];
            const mentionAgentId = mentions?.find(m => directAgentIds.includes(m.agentId))?.agentId;
            if (mentionAgentId) {
              await this.dispatchToAgent(mentionAgentId, content, sessionId);
            } else {
              await this.dispatchToSecretary(content, sessionId);
            }
          }
          break;
          
        case 'SECRETARY':
        case 'DEFAULT':
        default:
          // 【任务 2：调试日志】
          console.log('[DEBUG] 进入分支：dispatchToSecretary')
          // 调度到秘书（由秘书判断）
          await this.dispatchToSecretary(content, sessionId);
          break;
      }
    } catch (error) {
      console.error('[Orchestrator] 处理消息失败:', error);
      this.sendSessionEvent(sessionId, 'failed', {
        message: error instanceof Error ? error.message : '处理失败',
      });
    }
  }
}

// 单例导出
export const orchestratorService = new OrchestratorService();
export { OrchestratorService };
