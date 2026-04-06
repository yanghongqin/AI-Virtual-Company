#!/usr/bin/env tsx
/**
 * 档案室检索系统测试运行脚本
 * 
 * 用法:
 *   npx tsx tests/run-tests.ts           # 运行所有测试
 *   npx tsx tests/run-tests.ts --watch   # 监视模式
 *   npx tsx tests/run-tests.ts --reporter=verbose  # 详细报告
 */

import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ============================================
// 配置
// ============================================

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');
const testDir = path.join(__dirname);

// ============================================
// 颜色输出
// ============================================

const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

// ============================================
// 预检查
// ============================================

function checkPrerequisites(): void {
  log('🔍 检查前置条件...', 'cyan');

  try {
    // 检查 Node.js 版本
    const nodeVersion = execSync('node --version', { encoding: 'utf-8' }).trim();
    log(`✓ Node.js: ${nodeVersion}`, 'green');

    // 检查 vitest 是否安装
    execSync('npx vitest --version', { encoding: 'utf-8', stdio: 'pipe' });
    log('✓ Vitest: 已安装', 'green');

    // 检查测试文件是否存在
    const testFiles = [
      'bundle-search.test.ts',
      'fixtures/test-data.ts'
    ];

    for (const file of testFiles) {
      const filePath = path.join(testDir, file);
      try {
        execSync(`test -f "${filePath}"`, { stdio: 'pipe' });
        log(`✓ 测试文件：${file}`, 'green');
      } catch {
        throw new Error(`测试文件不存在：${file}`);
      }
    }
  } catch (error) {
    log(`✗ 前置检查失败：${error}`, 'red');
    process.exit(1);
  }

  log('');
}

// ============================================
// 运行测试
// ============================================

function runTests(args: string[]): void {
  const vitestArgs = [
    'vitest',
    'run',
    '--config', path.join(projectRoot, 'vitest.config.ts'),
    path.join(testDir, '*.test.ts'),
    ...args
  ];

  log('🚀 开始运行测试...', 'cyan');
  log(`命令：npx ${vitestArgs.join(' ')}`, 'blue');
  log('');

  try {
    execSync(`npx ${vitestArgs.join(' ')}`, {
      stdio: 'inherit',
      cwd: projectRoot
    });
  } catch (error) {
    log('\n❌ 测试失败', 'red');
    process.exit(1);
  }
}

// ============================================
// 生成测试报告
// ============================================

function generateReport(): void {
  log('\n📊 生成测试报告...', 'cyan');

  try {
    // 运行带 coverage 的测试
    execSync('npx vitest run --coverage', {
      stdio: 'inherit',
      cwd: projectRoot
    });

    log('\n✓ 测试报告已生成', 'green');
    log('查看报告：coverage/index.html', 'blue');
  } catch (error) {
    log('⚠ 无法生成覆盖率报告（可能未安装 coverage 依赖）', 'yellow');
  }
}

// ============================================
// 清理
// ============================================

function cleanup(): void {
  log('\n🧹 清理临时文件...', 'cyan');

  try {
    // 清理 vitest 缓存
    execSync('npx vitest clean', { stdio: 'pipe', cwd: projectRoot });
    log('✓ 缓存已清理', 'green');
  } catch {
    log('⚠ 清理缓存失败（可忽略）', 'yellow');
  }
}

// ============================================
// 主函数
// ============================================

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  log('╔════════════════════════════════════════╗', 'cyan');
  log('║   档案室检索系统 - 测试运行器          ║', 'cyan');
  log('╚════════════════════════════════════════╝', 'cyan');
  log('');

  // 预检查
  checkPrerequisites();

  // 解析参数
  const shouldGenerateReport = args.includes('--coverage') || args.includes('--report');
  const shouldClean = args.includes('--clean');
  const vitestArgs = args.filter(
    arg => !arg.startsWith('--coverage') && !arg.startsWith('--report') && !arg.startsWith('--clean')
  );

  // 运行测试
  runTests(vitestArgs);

  // 生成报告（可选）
  if (shouldGenerateReport) {
    generateReport();
  }

  // 清理（可选）
  if (shouldClean) {
    cleanup();
  }

  log('\n✅ 测试完成！', 'green');
}

// ============================================
// 执行
// ============================================

main().catch(error => {
  log(`\n❌ 错误：${error.message}`, 'red');
  process.exit(1);
});
