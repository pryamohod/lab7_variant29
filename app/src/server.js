const express = require('express');

const PORT = Number(process.env.PORT || 8109);
const STU_ID = process.env.STU_ID || '230238';
const STU_VARIANT = process.env.STU_VARIANT || '29';
const ALERT_THRESHOLD_C = process.env.ALERT_THRESHOLD_C || '45';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const APP_VERSION = process.env.APP_VERSION || '0.1.0';

const app = express();
app.use(express.json());

// Демонстрационное состояние процесса. В Kubernetes поды взаимозаменяемы;
// постоянное состояние в production должно храниться во внешнем хранилище.
const hubs = new Map();
const alerts = new Map();
let ready = false;
let server;
let shuttingDown = false;

function log(event, data = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...data }));
}

app.get('/health/live', (_req, res) => {
  res.status(200).json({ status: 'alive', version: APP_VERSION });
});

app.get('/health/ready', (_req, res) => {
  res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'starting' });
});

app.get('/', (_req, res) => {
  res.json({
    service: 'readings',
    version: APP_VERSION,
    variant: Number(STU_VARIANT),
    demoMessage: 'GITOPS AUTO-SYNC SUCCESS - VERSION 0.1.0',
    deployedBy: 'github-actions-and-argocd',
    endpoints: ['POST /hubs/:id/heartbeat', 'GET /hubs/:id/alerts']
  });
});

app.post('/hubs/:id/heartbeat', (req, res) => {
  const id = Number(req.params.id);
  const { name = `Hub ${id}`, online = true, temperatureC = null } = req.body || {};
  if (!Number.isInteger(id) || id <= 0 || typeof online !== 'boolean') {
    return res.status(400).json({ error: 'id must be positive integer and online must be boolean' });
  }

  const hub = { id, name, online, temperatureC, lastSeen: new Date().toISOString() };
  hubs.set(id, hub);
  const current = alerts.get(id) || [];

  if (!online && !current.some(a => a.type === 'HUB_OFFLINE' && !a.resolved)) {
    current.unshift({ id: `${id}-${Date.now()}`, hubId: id, type: 'HUB_OFFLINE',
      message: `Шлюз ${id} офлайн`, createdAt: new Date().toISOString(), resolved: false });
  } else if (online) {
    current.forEach(a => { if (a.type === 'HUB_OFFLINE') a.resolved = true; });
  }

  if (typeof temperatureC === 'number' && temperatureC >= Number(ALERT_THRESHOLD_C)) {
    current.unshift({ id: `${id}-temp-${Date.now()}`, hubId: id, type: 'HIGH_TEMPERATURE',
      message: `Температура ${temperatureC}°C достигла порога`, createdAt: new Date().toISOString(), resolved: false });
  }
  alerts.set(id, current);
  log('heartbeat', { hub_id: id, online });
  return res.status(200).json({ hub });
});

app.get('/hubs/:id/alerts', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'id must be positive integer' });
  const result = alerts.get(id) || [];
  log('alerts_read', { hub_id: id, count: result.length });
  return res.status(200).json({ hub_id: id, alerts: result });
});

app.use((_req, res) => res.status(404).json({ error: 'not found' }));

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  ready = false;
  log('shutdown_started', { signal });
  if (server) await new Promise(resolve => server.close(resolve));
  log('graceful_shutdown_complete');
  process.exit(0);
}



async function start() {
  log('start', {
    STU_ID, STU_VARIANT, port: PORT, version: APP_VERSION,
    ALERT_THRESHOLD_C,
    DB_PASSWORD_PRESENT: Boolean(DB_PASSWORD)
  });
  server = app.listen(PORT, '0.0.0.0', () => {
    ready = true;
    log('server_ready', { port: PORT, version: APP_VERSION });
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
start();
