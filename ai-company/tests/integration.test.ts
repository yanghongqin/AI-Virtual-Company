/**
 * 集成测试 - AI 虚拟公司调度系统
 */

import dispatcher from '../dispatcher';
import { costTracker } from '../../../src/agents/cost-tracker';
import { broadcaster } from '../broadcaster';
import { Task, Complexity } from '../types';

describe('AI 虚拟公司调度系统', () => {
  
  // 测试 1: 任务复杂度评估
  describe('Dispatcher - assessComplexity', () => {
    test('评估低复杂度任务', () => {
      const result = dispatcher.assessComplexity('fix a simple bug');
      expect(['low', 'medium']).toContain(result);
    });

    test('评估高复杂度任务', () => {
      const result = dispatcher.assessComplexity('design and implement a complex algorithm for optimization');
      expect(['high', 'very_high']).toContain(result);
    });

    test('评估中等复杂度任务', () => {
      const result = dispatcher.assessComplexity('implement a new API interface');
      expect(['medium', 'high']).toContain(result);
    });
  });

  // 测试 2: Agent 选择
  describe('Dispatcher - selectAgents', () => {
    test('低复杂度选择单个 Agent', () => {
      const agents = dispatcher.selectAgents('low');
      expect(agents.length).toBeGreaterThanOrEqual(1);
      expect(agents[0].role).toBe('程序员');
    });

    test('中等复杂度选择多个 Agent', () => {
      const agents = dispatcher.selectAgents('medium');
      expect(agents.length).toBeGreaterThanOrEqual(1);
    });

    test('高复杂度选择完整团队', () => {
      const agents = dispatcher.selectAgents('high');
      expect(agents.length).toBeGreaterThanOrEqual(2);
    });
  });

  // 测试 3: 成本统计
  describe('CostTracker', () => {
    beforeEach(() => {
      costTracker.clear();
    });

    test('记录 API 调用成本', () => {
      const record = costTracker.record(
        'modelstudio/qwen3.5-plus',
        1000,
        500,
        'task-001',
        'programmer'
      );
      
      expect(record.inputTokens).toBe(1000);
      expect(record.outputTokens).toBe(500);
      expect(record.cost).toBeGreaterThan(0);
    });

    test('计算总成本', () => {
      costTracker.record('modelstudio/qwen3.5-plus', 1000, 500);
      costTracker.record('modelstudio/glm-5', 2000, 1000);
      
      const total = costTracker.getTotalCost();
      expect(total).toBeGreaterThan(0);
    });

    test('按 Agent 统计成本', () => {
      costTracker.record('modelstudio/qwen3.5-plus', 1000, 500, 'task-1', 'programmer');
      costTracker.record('modelstudio/glm-5', 2000, 1000, 'task-1', 'analyst');
      
      const programmerCost = costTracker.getCostByAgent('programmer');
      const analystCost = costTracker.getCostByAgent('analyst');
      
      expect(programmerCost).toBeGreaterThan(0);
      expect(analystCost).toBeGreaterThan(0);
    });

    test('获取统计摘要', () => {
      costTracker.record('modelstudio/qwen3.5-plus', 1000, 500, 'task-1', 'programmer');
      
      const summary = costTracker.getSummary();
      
      expect(summary.totalCalls).toBe(1);
      expect(summary.totalCost).toBeGreaterThan(0);
      expect(summary.totalInputTokens).toBe(1000);
      expect(summary.totalOutputTokens).toBe(500);
    });
  });

  // 测试 4: 广播功能
  describe('Broadcaster', () => {
    test('广播消息', async () => {
      await broadcaster.broadcast('Test message', 'TestAgent');
      expect(broadcaster.getQueue().length).toBe(0); // 已刷新
    });

    test('广播任务开始', async () => {
      const task: Task = {
        id: 'test-task-001',
        description: 'Test task',
        complexity: 'low',
        assignees: [],
        status: 'pending',
      };
      
      await broadcaster.broadcastTaskStart(task);
      expect(broadcaster.getQueue().length).toBe(0);
    });

    test('广播成本更新', async () => {
      await broadcaster.broadcastCostUpdate(0.01, 'programmer');
      expect(broadcaster.getQueue().length).toBe(0);
    });
  });

  // 测试 5: 完整流程
  describe('完整流程', () => {
    test('任务调度完整流程', async () => {
      // 1. 评估复杂度
      const complexity = dispatcher.assessComplexity('implement a simple feature');
      expect(complexity).toBeDefined();
      
      // 2. 选择 Agent
      const agents = dispatcher.selectAgents(complexity);
      expect(agents.length).toBeGreaterThan(0);
      
      // 3. 创建任务
      const task: Task = {
        id: 'integration-test-001',
        description: 'Integration test task',
        complexity,
        assignees: agents,
        status: 'pending',
      };
      
      // 4. 广播任务开始
      await broadcaster.broadcastTaskStart(task);
      
      // 5. 记录成本
      costTracker.record('modelstudio/qwen3.5-plus', 1000, 500, task.id, agents[0].id);
      
      // 6. 验证成本记录
      const taskCost = costTracker.getCostByTask(task.id);
      expect(taskCost).toBeGreaterThan(0);
      
      // 7. 广播任务完成
      await broadcaster.broadcastTaskComplete(task, 'Task completed successfully');
      
      // 验证
      expect(costTracker.getTotalCost()).toBeGreaterThan(0);
    });
  });
});

// 简单测试输出
console.log('✅ AI 虚拟公司调度系统 - 集成测试文件已创建');