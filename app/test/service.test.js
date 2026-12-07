const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');

const port = 18109;
test('readings HTTP API smoke test', async (t) => {
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: __dirname + '/..',
    env: { ...process.env, PORT: String(port), APP_VERSION: 'test' },
    stdio: 'ignore'
  });
  t.after(() => child.kill('SIGTERM'));
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${base}/health/ready`);
      if (r.ok) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.equal(ready, true, 'server should become ready');
  const home = await fetch(base);
  assert.equal(home.status, 200);
  assert.equal((await home.json()).service, 'readings');
  const heartbeat = await fetch(`${base}/hubs/1/heartbeat`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Test hub', online: false })
  });
  assert.equal(heartbeat.status, 200);
  const alerts = await fetch(`${base}/hubs/1/alerts`);
  assert.equal(alerts.status, 200);
  assert.equal((await alerts.json()).alerts[0].type, 'HUB_OFFLINE');
});
