# HEARTBEAT.md

## 每次心跳检查

1. 检查 `档案室/tasks/` 是否有未完成且超时的任务
   - 读取每个 dispatched/running 状态的任务
   - 对比 `created_at` + `deadline_minutes` 与当前时间
   - 如果超时，记录问题到 `memory/YYYY-MM-DD.md`

2. 检查 `档案室/model_performance/` 是否有触发追责条件的模型
   - 读取各模型绩效文件
   - 如果失败率 > 50% 或连续超时，标记为需要追责
   - 如果发现问题，更新 MEMORY.md 并通知 Sean

3. 检查本月成本
   - 如果接近预算 80%，警告 Sean
   - 如果达到 100%，停止派发新任务

## 频率
- 每 30 分钟检查一次
- 深夜（23:00-08:00）如无紧急问题则跳过
