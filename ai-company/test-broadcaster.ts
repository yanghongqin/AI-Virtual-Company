// 测试Broadcaster类的简单示例
import { Broadcaster, Task } from './broadcaster';

// 模拟sessions_send函数
global.sessions_send = async (message: string) => {
  console.log(`[SESSION_SEND MOCK] ${message}`);
};

// 创建Broadcaster实例
const broadcaster = new Broadcaster();

// 创建一个测试任务
const testTask: Task = {
  id: 'TASK-001',
  title: '开发API接口',
  description: '实现用户管理API接口',
  assignee: '程序员',
  status: 'in_progress',
  createdAt: new Date(),
  cost: 1.25
};

// 测试各种广播功能
console.log('=== 测试Broadcaster功能 ===');

// 测试通用广播
await broadcaster.broadcast('这是一个测试消息', '测试代理');

// 测试任务开始广播
await broadcaster.broadcastTaskStart(testTask);

// 测试任务完成广播
await broadcaster.broadcastTaskComplete(testTask, 'API接口已成功实现');

// 测试成本更新广播
await broadcaster.broadcastCostUpdate(1.25, '财务');

console.log('=== 测试完成 ===');