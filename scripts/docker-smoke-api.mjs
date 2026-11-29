import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

// Run against a built API image (Dockerfile.api): node scripts/docker-smoke-api.mjs IMAGE
// Starts it the way docker-compose.prod.yml does: hardened, with an arbitrary non-root user
// (deploy.sh passes the deploy user's IDs) and without an Anthropic key.
const image = process.argv[2];
if (!image) {
  console.error('Usage: node scripts/docker-smoke-api.mjs IMAGE');
  process.exit(1);
}

const name = process.env.DOCKER_SMOKE_API_CONTAINER || `movierater-api-smoke-${randomUUID()}`;
let containerId;

function docker(args, allowFailure = false) {
  const result = spawnSync('docker', args, { encoding: 'utf8', timeout: 30_000, maxBuffer: 5 * 1024 * 1024 });
  if (!allowFailure && (result.error || result.status !== 0)) {
    throw new Error(`docker ${args[0]} failed: ${result.error?.message || result.stderr || result.stdout}`);
  }
  return result;
}

const inspect = () => JSON.parse(docker(['inspect', containerId]).stdout)[0];
const request = (base, path, init) => fetch(`${base}${path}`, { ...init, signal: AbortSignal.timeout(5000) });

try {
  const config = JSON.parse(docker(['image', 'inspect', image]).stdout)[0].Config;
  assert(config.Healthcheck?.Test?.length && config.Healthcheck.Test[0] !== 'NONE', 'API image must define its own healthcheck');
  assert(config.User && !['0', 'root', '0:0', 'root:root'].includes(config.User), 'API image must set a non-root USER');

  containerId = docker([
    'run', '--detach', '--name', name,
    '--user', '54321:54321',
    '--publish', '127.0.0.1::3000',
    '--read-only', '--tmpfs', '/tmp:rw,noexec,nosuid,size=16m',
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true',
    '--memory', '256m', '--cpus', '0.5',
    '--health-interval', '2s', '--health-timeout', '3s',
    '--health-retries', '10', '--health-start-period', '1s',
    image,
  ]).stdout.trim();

  const deadline = Date.now() + 60_000;
  let details;
  while (Date.now() < deadline) {
    details = inspect();
    assert(details.State.Running, `API container stopped (exit ${details.State.ExitCode})`);
    if (details.State.Health?.Status === 'healthy') break;
    if (details.State.Health?.Status === 'unhealthy') throw new Error('API healthcheck is unhealthy');
    await sleep(1000);
  }
  assert.equal(details.State.Health?.Status, 'healthy', 'Timed out waiting for a healthy API container');

  const status = docker(['exec', containerId, 'cat', '/proc/1/status']).stdout;
  assert.match(status, /^CapEff:\s+0+$/m, 'API must not have effective Linux capabilities');
  assert.match(status, /^NoNewPrivs:\s+1$/m);
  assert.equal(docker(['exec', containerId, 'sh', '-c',
    'for tool in npm npx yarn corepack; do if command -v "$tool" >/dev/null 2>&1; then exit 1; fi; done'], true).status,
    0, 'API image must not contain package managers');

  const port = details.NetworkSettings.Ports['3000/tcp'][0].HostPort;
  const base = `http://127.0.0.1:${port}`;
  const health = await request(base, '/api/health');
  assert.equal(health.status, 200);
  assert.equal((await health.text()).trim(), 'OK');
  assert.match(health.headers.get('content-type') || '', /^text\/plain/);

  // Every AI route spends money: without a login nothing gets through.
  assert.equal((await request(base, '/api/taste/anchors')).status, 401);
  assert.equal((await request(base, '/api/taste/hunches', { method: 'POST', body: '{}' })).status, 401);
  assert.equal((await request(base, '/api/taste/anchors', { headers: { Authorization: 'Bearer not-a-token' } })).status, 401);
  assert.equal((await request(base, '/somewhere-else')).status, 404);

  assert.equal(inspect().RestartCount, 0, 'API container must not restart');
  const logs = docker(['logs', '--tail', '100', containerId]);
  assert.match(logs.stdout, /AI: not configured/, 'API must start without a key and say so');
  console.log(`PASS: healthy API container as UID 54321, hardened runtime, health, login required (${base})`);
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  if (containerId) {
    const logs = docker(['logs', '--tail', '100', containerId], true);
    console.error(logs.stdout, logs.stderr);
  }
  process.exitCode = 1;
} finally {
  if (containerId) {
    const cleanup = docker(['rm', '--force', containerId], true);
    if (cleanup.status !== 0) {
      console.error(`Container cleanup failed: ${cleanup.stderr || cleanup.error?.message}`);
      process.exitCode = 1;
    }
  }
}
