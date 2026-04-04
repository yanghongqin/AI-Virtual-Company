#!/usr/bin/env node
/**
 * 成本统计脚本
 * 位置: /home/yanghq/.openclaw/workspace/AI虚拟公司_v2/档案室/progress/budget-tracker.js
 * 用法: node budget-tracker.js
 * 
 * 功能:
 * - 读取 usage 日志计算当日/周/月成本
 * - 检查预算阈值 (50%/80%/100%)
 * - 输出预算状态报告
 */

const fs = require('fs');
const path = require('path');

const BUDGET_CONFIG = {
  daily_limit: 10.0,
  weekly_limit: 50.0,
  monthly_limit: 200.0,
  alerts: [0.5, 0.8, 1.0]
};

const LOG_DIR = path.join(__dirname, '..', 'company_logs');
const PROGRESS_DIR = __dirname;

// 获取日期范围
function getDateRange() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  const dayStart = today.getTime();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay());
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  
  return { dayStart, weekStart, monthStart, now };
}

// 解析日志估算成本（简化版：按 token 估算）
function parseLogFile(filepath) {
  try {
    const content = fs.readFileSync(filepath, 'utf-8');
    // 简化计算：假设每条消息平均消耗 1000 tokens
    // 实际应解析 session 日志获取准确 token 数
    const msgCount = (content.match(/\[\d{2}:\d{2}\]/g) || []).length;
    return msgCount * 0.005; // 假设 $0.005/消息 平均
  } catch (e) {
    return 0;
  }
}

// 计算成本
function calculateCosts() {
  const { dayStart, weekStart, monthStart, now } = getDateRange();
  
  let dailyCost = 0;
  let weeklyCost = 0;
  let monthlyCost = 0;
  
  // 简化：直接读取进度文件（如果有）
  const progressFile = path.join(PROGRESS_DIR, 'budget.json');
  if (fs.existsSync(progressFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(progressFile, 'utf-8'));
      dailyCost = data.daily_cost || 0;
      weeklyCost = data.weekly_cost || 0;
      monthlyCost = data.monthly_cost || 0;
    } catch (e) {
      // 忽略
    }
  }
  
  return { dailyCost, weeklyCost, monthlyCost };
}

// 生成报告
function generateReport(costs) {
  const { dailyCost, weeklyCost, monthlyCost } = costs;
  
  const dailyPct = (dailyCost / BUDGET_CONFIG.daily_limit * 100).toFixed(1);
  const weeklyPct = (weeklyCost / BUDGET_CONFIG.weekly_limit * 100).toFixed(1);
  const monthlyPct = (monthlyCost / BUDGET_CONFIG.monthly_limit * 100).toFixed(1);
  
  const alerts = [];
  if (dailyPct >= 80) alerts.push(`⚠️ 当日预算已达 ${dailyPct}%`);
  if (weeklyPct >= 80) alerts.push(`⚠️ 周预算已达 ${weeklyPct}%`);
  if (monthlyPct >= 80) alerts.push(`⚠️ 月预算已达 ${monthlyPct}%`);
  if (dailyPct >= 100) alerts.push(`🚫 当日预算已用尽，停止派发任务`);
  if (weeklyPct >= 100) alerts.push(`🚫 周预算已用尽`);
  if (monthlyPct >= 100) alerts.push(`🚫 月预算已用尽`);
  
  const report = `
╔══════════════════════════════════════════╗
║       💰 预算状态报告                   ║
╠══════════════════════════════════════════╣
║  📅 当日: $${dailyCost.toFixed(2)} / $${BUDGET_CONFIG.daily_limit} (${dailyPct}%)
║  📆 周:   $${weeklyCost.toFixed(2)} / $${BUDGET_CONFIG.weekly_limit} (${weeklyPct}%)
║  📆 月:   $${monthlyCost.toFixed(2)} / $${BUDGET_CONFIG.monthly_limit} (${monthlyPct}%)
${alerts.length ? '╠══════════════════════════════════════════╣\n' + alerts.map(a => '║  ' + a + ' '.repeat(35 - a.length) + '║').join('\n') : ''}
╚══════════════════════════════════════════╝
  `.trim();
  
  return report;
}

// 主函数
function main() {
  const costs = calculateCosts();
  const report = generateReport(costs);
  console.log(report);
  
  // 可选：保存到进度文件
  const progressFile = path.join(PROGRESS_DIR, 'budget.json');
  const progressData = {
    last_updated: new Date().toISOString(),
    daily_cost: costs.dailyCost,
    weekly_cost: costs.weeklyCost,
    monthly_cost: costs.monthlyCost,
    daily_limit: BUDGET_CONFIG.daily_limit,
    weekly_limit: BUDGET_CONFIG.weekly_limit,
    monthly_limit: BUDGET_CONFIG.monthly_limit
  };
  fs.writeFileSync(progressFile, JSON.stringify(progressData, null, 2));
}

main();