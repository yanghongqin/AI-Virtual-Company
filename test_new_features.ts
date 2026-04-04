/**
 * 测试新功能的脚本
 */

import { 
  emitTaskStarted, 
  emitBudgetWarning, 
  emitBudgetExceeded, 
  emitViolationRecorded, 
  emitAgentAssigned,
  getTaskEvents
} from './ai-company/event-log';

import { enforcementDepartment } from './ai-company/enforcement';

import { ViolationType } from './ai-company/types';

console.log('🧪 测试新增的事件日志功能...');

// 测试 emitTaskStarted
const taskStartedEvent = emitTaskStarted('task-001', 'agent-001');
console.log('✅ emitTaskStarted:', taskStartedEvent.event_type);

// 测试 emitBudgetWarning
const budgetWarningEvent = emitBudgetWarning('task-001', 85);
console.log('✅ emitBudgetWarning:', budgetWarningEvent.event_type);

// 测试 emitBudgetExceeded
const budgetExceededEvent = emitBudgetExceeded('task-001');
console.log('✅ emitBudgetExceeded:', budgetExceededEvent.event_type);

// 测试 emitViolationRecorded
const violationEvent = emitViolationRecorded('task-001', 'agent-001', 'timeout');
console.log('✅ emitViolationRecorded:', violationEvent.event_type);

// 测试 emitAgentAssigned
const agentAssignedEvent = emitAgentAssigned('task-001', 'agent-001');
console.log('✅ emitAgentAssigned:', agentAssignedEvent.event_type);

// 获取任务事件
const taskEvents = getTaskEvents('task-001');
console.log('📋 任务 task-001 的事件数量:', taskEvents.length);

console.log('\n🧪 测试新增的治理功能...');

// 测试 recordViolation
const violationTypes: ViolationType[] = ['timeout', 'format_error', 'content_error'];
for (const type of violationTypes) {
  console.log(`📝 记录违规: ${type}`);
  enforcementDepartment.recordViolation('test-agent', type, `测试 ${type} 违规`);
}

// 获取违规历史
const violations = enforcementDepartment.getViolationHistory('test-agent');
console.log('📋 违规历史数量:', violations.length);

console.log('\n🎉 所有新功能测试完成！');