import { Agent } from './types';
import config from './config';

class AgentRegistry {
  private agents: Map<string, Agent> = new Map();

  constructor() {
    // 初始化默认员工
    this.initializeAgents();
  }

  /**
   * 初始化默认员工
   */
  private initializeAgents(): void {
    config.agents.forEach(agent => {
      this.addAgent(agent);
    });
  }

  /**
   * 添加员工
   */
  public addAgent(agent: Agent): void {
    this.agents.set(agent.id, agent);
  }

  /**
   * 获取员工
   */
  public getAgent(id: string): Agent | undefined {
    return this.agents.get(id);
  }

  /**
   * 获取所有员工
   */
  public getAllAgents(): Agent[] {
    return Array.from(this.agents.values());
  }

  /**
   * 根据能力获取匹配的员工
   */
  public getAgentsByCapability(capability: string): Agent[] {
    return Array.from(this.agents.values()).filter(agent =>
      agent.capabilities.includes(capability)
    );
  }

  /**
   * 根据角色获取员工
   */
  public getAgentsByRole(role: string): Agent[] {
    return Array.from(this.agents.values()).filter(agent =>
      agent.role === role
    );
  }

  /**
   * 按复杂度筛选员工
   */
  public selectAgentsByComplexity(complexity: string): Agent[] {
    switch (complexity) {
      case 'low':
        // 低复杂度任务主要分配给程序员
        return this.getAgentsByRole('程序员');
      
      case 'medium':
        // 中等复杂度任务分配给程序员和测试员
        return [
          ...this.getAgentsByRole('程序员'),
          ...this.getAgentsByRole('测试员')
        ];
      
      case 'high':
        // 高复杂度任务需要分析师规划 + 程序员实现
        return [
          ...this.getAgentsByRole('分析师'),
          ...this.getAgentsByRole('程序员')
        ];
      
      case 'very_high':
        // 极高复杂度任务需要完整团队
        return this.getAllAgents();
      
      default:
        return this.getAllAgents();
    }
  }
}

// 创建全局单例
const agentRegistry = new AgentRegistry();

export default agentRegistry;

// 导出类型
export type { Agent };