/**
 * 档案接口测试脚本
 * 用于验证档案读取功能
 */

import { ArchivesController } from './index';

async function testArchives() {
  console.log('=== 档案接口测试 ===\n');
  
  try {
    // 测试 1: 获取档案列表
    console.log('1. 测试获取档案列表...');
    const listResult = await ArchivesController.list();
    console.log(`   找到 ${listResult.data.length} 个档案`);
    
    if (listResult.data.length > 0) {
      const first = listResult.data[0];
      console.log(`   最新档案: ${first.taskId}`);
      console.log(`   标题：${first.title}`);
      console.log(`   状态：${first.status}`);
      console.log(`   归档时间：${new Date(first.archivedAt).toISOString()}`);
    }
    
    // 测试 2: 获取档案详情
    if (listResult.data.length > 0) {
      console.log('\n2. 测试获取档案详情...');
      const firstId = listResult.data[0].id;
      const detailResult = await ArchivesController.get({ id: firstId });
      const detail = detailResult.data;
      
      console.log(`   档案 ID: ${detail.id}`);
      console.log(`   原始任务：${detail.originalTask.substring(0, 50)}...`);
      console.log(`   执行摘要：${detail.executionSummary.substring(0, 50)}...`);
      console.log(`   关键事件数：${detail.keyEvents.length}`);
      console.log(`   参与者：${detail.participants.join(', ')}`);
    }
    
    console.log('\n✅ 所有测试通过！');
    
  } catch (error) {
    console.error('\n❌ 测试失败:', (error as Error).message);
    process.exit(1);
  }
}

// 运行测试
testArchives();
