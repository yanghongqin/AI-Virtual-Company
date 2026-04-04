# Agent 降权与恢复机制

## 降权影响

| 权重 | 状态 | 工作安排 | 恢复条件 |
|------|------|----------|----------|
| 1.0 - 0.8 | 🟢 正常 | 正常派发任务 | - |
| 0.8 - 0.5 | 🟡 警告 | 任务结果需要 review | 连续 3 次成功 → 恢复 0.1 |
| 0.5 - 0.3 | 🟠 限制 | 只能做 low 复杂度任务 | 连续 5 次成功 → 恢复 0.1 |
| < 0.3 | 🔴 暂停 | 停止派发新任务 | 人工审核恢复 |

## 恢复规则

### 自动恢复
```typescript
if (连续成功任务数 >= 恢复阈值) {
  weight = Math.min(1.0, weight + 0.1)
  restrictions = restrictions.filter(r => r !== 'weight_reduction')
}
```

### 人工恢复
- Sean 可以直接恢复 Agent 权重
- 执法部建议恢复 + Sean 批准

---

## 替代方案

当 Agent 被暂停时：

### 1. 任务转派
```
程序员(暂停) → 任务转给 研究员(备用程序员)
```

### 2. 启用备用 Agent
```
主程序员: chengxuyuan (weight: 0.2) 🔴
备用程序员: chengxuyuan-backup (weight: 1.0) 🟢
```

### 3. 外部调用
```
所有 Agent 不可用时 → 直报 Sean，请求外部资源
```

---

## 代码实现

```typescript
// 检查 Agent 是否可派发任务
function canAssignTask(agentId: string, complexity: Complexity): boolean {
  const perf = getPerformance(agentId);
  
  if (perf.weight < 0.3) return false;  // 暂停
  if (perf.weight < 0.5 && complexity !== 'low') return false;  // 限制
  
  return true;
}

// 检查是否需要 review
function needsReview(agentId: string): boolean {
  const perf = getPerformance(agentId);
  return perf.weight < 0.8 || perf.restrictions.includes('add_review_restriction');
}

// 恢复权重
function recoverWeight(agentId: string): void {
  const perf = getPerformance(agentId);
  
  if (perf.stats.success_rate >= 0.8 && perf.recent_tasks.filter(t => !t.startsWith('FAILED')).length >= 3) {
    perf.weight = Math.min(1.0, perf.weight + 0.1);
    perf.evolution_history.push({
      date: new Date().toISOString().split('T')[0],
      action: `权重 ${perf.weight - 0.1} → ${perf.weight}`,
      event: '自动恢复：连续成功'
    });
    savePerformance(agentId);
    
    // 通知 Sean
    reportToSean(`🔄 ${perf.agent_name} 权重已恢复至 ${perf.weight.toFixed(1)}`);
  }
}
```