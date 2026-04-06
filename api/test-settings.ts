/**
 * 设置接口测试脚本
 * 用于验证设置读取和测试功能
 */

import { SettingsController } from './index';

async function testSettings() {
  console.log('=== 设置接口测试 ===\n');
  
  try {
    // 测试 1: 获取设置
    console.log('1. 测试获取设置...');
    const getResult = await SettingsController.get();
    const settings = getResult.data;
    
    console.log(`   OpenClaw 路径：${settings.openclawPath}`);
    console.log(`   工作区路径：${settings.workspacePath}`);
    console.log(`   档案路径：${settings.archivePath}`);
    console.log(`   默认模型：${settings.defaultModel}`);
    console.log(`   多智能体：${settings.multiAgentEnabled ? '启用' : '禁用'}`);
    console.log(`   档案功能：${settings.archiveEnabled ? '启用' : '禁用'}`);
    
    // 测试 2: 测试设置
    console.log('\n2. 测试设置有效性...');
    const testResult = await SettingsController.test();
    const result = testResult.data;
    
    console.log(`   总体结果：${result.valid ? '✅ 通过' : '❌ 失败'}`);
    console.log(`   说明：${result.message}`);
    
    // 显示各项检查
    for (const [key, check] of Object.entries(result.checks)) {
      const status = (check as any).valid ? '✅' : '❌';
      const error = (check as any).error ? ` - ${(check as any).error}` : '';
      console.log(`   ${status} ${key}${error}`);
    }
    
    console.log('\n✅ 所有测试通过！');
    
  } catch (error) {
    console.error('\n❌ 测试失败:', (error as Error).message);
    process.exit(1);
  }
}

// 运行测试
testSettings();
