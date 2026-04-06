import { determineRouteType } from './routes/chat';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

function run() {
  const okDefault = determineRouteType(undefined);
  assert(okDefault.routeType === 'DEFAULT', 'default route failed');

  const conflictSecretaryDirect = determineRouteType([
    { agentId: 'secretary', agentName: '花枝鼠' },
    { agentId: 'programmer', agentName: '程序员' },
  ]);
  assert(conflictSecretaryDirect.error === '只能指定一个执行 agent', 'secretary+direct conflict failed');

  const conflictMultiDirect = determineRouteType([
    { agentId: 'programmer', agentName: '程序员' },
    { agentId: 'tester', agentName: '测试员' },
  ]);
  assert(conflictMultiDirect.error === '只能指定一个执行 agent', 'multi-direct conflict failed');

  const direct = determineRouteType([{ agentId: 'analyst', agentName: '分析师' }]);
  assert(direct.routeType === 'DIRECT_AGENT' && direct.targetAgentId === 'analyst', 'direct route failed');

  console.log('✅ chat routing test passed');
}

run();
