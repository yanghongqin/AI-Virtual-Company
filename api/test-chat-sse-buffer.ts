import { OrchestratorService } from './services/orchestrator-service';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

async function run() {
  const svc = new OrchestratorService();
  const sessionId = `test-${Date.now()}`;
  const received: string[] = [];

  const dispatchPromise = svc.dispatchChatMessage('你好', [], sessionId, 'SECRETARY');

  await new Promise((r) => setTimeout(r, 50));
  svc.registerSessionCallback(sessionId, (type) => {
    received.push(type);
  });

  await dispatchPromise;
  await new Promise((r) => setTimeout(r, 50));

  assert(received.includes('secretary_received'), 'buffer flush missing secretary_received');
  assert(received.includes('completed'), 'missing completed event');

  console.log('✅ chat sse buffer test passed');
}

run().catch((err) => {
  console.error('❌ chat sse buffer test failed:', err.message);
  process.exit(1);
});
