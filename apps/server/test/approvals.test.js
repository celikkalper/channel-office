import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { putInPlace } from '../../render/putInPlace.mjs';
import { serveMedia } from '../src/media.js';
import { OfficeHub } from '../src/officeHub.js';
import { noteAlive, quietRenders, resetRenderProgress } from '../src/renderProgress.js';
import { createOfficeServer } from '../src/server.js';

beforeEach(resetRenderProgress);
const temp = (name) => mkdtempSync(path.join(tmpdir(), `${name}-`));
const stages = [{ id: 'edit', label: 'E', kind: 'work' }, { id: 'videoApproval', label: 'V', kind: 'approval' }, { id: 'package', label: 'P', kind: 'work' }];
const ask = { stageId: 'videoApproval', kind: 'video', title: 'Good?', body: 'x' };
const job = (hub) => hub.start({ type: 'job.started', kind: 'video', title: 'Bread', stages }, {});

test('a card closes by itself when the job goes on without it', () => {
  const goesOn = [
    (store) => store.emit({ type: 'stage.entered', stageId: 'edit' }),
    (store) => store.emit({ type: 'job.finished' }),
    (store) => store.requestApproval({ ...ask, title: 'And now?' }),
  ];
  for (const move of goesOn) {
    const { store } = job(new OfficeHub());
    const { id } = store.requestApproval(ask);
    move(store);
    assert.equal(store.approvalStatus(id).status, 'movedOn');
    assert.equal(store.decide(id, { approved: true }), false);
  }
});

test('a card stays while the chat still waits for it', async () => {
  const { store } = job(new OfficeHub());
  const { id } = store.requestApproval(ask);
  store.emit({ type: 'stage.entered', stageId: 'videoApproval' });
  store.emit({ type: 'agent.started', agentId: 'editor', task: 'x' });
  store.emit({ type: 'render.progress', phase: 'frames', percent: 40, draft: false, video: 'a' });
  assert.equal(store.approvalStatus(id).status, 'waiting');
});

test('a new render closes the card once the chat no longer asks', () => {
  let now = 1_000_000;
  const { store } = job(new OfficeHub({ now: () => now }));
  const { id } = store.requestApproval(ask);
  now += 40_000;
  assert.equal(store.isListening(id), false);
  store.emit({ type: 'render.progress', phase: 'frames', percent: 0, draft: false, video: 'a' });
  assert.equal(store.approvalStatus(id).status, 'movedOn');
});

test('a card an older version left open closes when the office opens again', () => {
  const dataDir = temp('jobs');
  const dir = path.join(dataDir, 'jobs');
  mkdirSync(dir);
  const at = Date.now();
  const log = (name, last) => { writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ id: name, startedAt: at })); writeFileSync(path.join(dir, `${name}.jsonl`), [
    { type: 'job.started', kind: 'video', title: 'Bread', stages, at }, { type: 'approval.requested', approval: { ...ask, id: name }, at }, ...last,
  ].map((event) => JSON.stringify(event)).join('\n') + '\n'); };
  log('job-aaaaaa', [{ type: 'stage.entered', stageId: 'edit', at: at + 1 }]);
  log('job-bbbbbb', []);
  const hub = new OfficeHub({ dataDir });
  const open = Object.fromEntries(hub.list().map((item) => [item.id, item.store.pendingApprovals().length]));
  assert.deepEqual(open, { 'job-aaaaaa': 0, 'job-bbbbbb': 1 });
});

test('a decision made while the chat is away reaches it with its next call, once', async () => {
  const hub = new OfficeHub();
  const server = createOfficeServer(hub, { configFile: path.join(temp('config'), 'c.json') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  const client = new Client({ name: 'claude-code', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../src/bridge.js', import.meta.url))], env: { ...process.env, OFFICE_PORT: String(port), OFFICE_WAIT_MS: '50' } }));
  const tool = async (name, input = {}) => (await client.callTool({ name, arguments: input })).content[0].text;
  const decide = (id, body) => fetch(`http://127.0.0.1:${port}/approvals/${id}/decision`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    await tool('office_start_job', { kind: 'video', title: 'Bread', stages });
    const { store } = hub.list()[0];
    assert.match(await tool('office_request_approval', ask), /^WAITING.*continue/s);
    await decide(store.pendingApprovals()[0].id, { approved: false, note: 'Shorter intro' });
    assert.equal(store.unheard().length, 1);
    assert.match(await tool('office_enter_stage', { stageId: 'edit' }), /MEANWHILE \("Good\?"\):\nDECISION: SENT BACK\.\nUser's note: Shorter intro/);
    assert.doesNotMatch(await tool('office_enter_stage', { stageId: 'package' }), /MEANWHILE/);
    // "continue" in the chat: the last approval is found without its id, and told once.
    await tool('office_request_approval', ask);
    await decide(store.pendingApprovals()[0].id, { approved: true });
    const answer = await tool('office_wait_approval');
    assert.match(answer, /^DECISION: APPROVED\.$/);
    assert.equal(store.unheard().length, 0);
  } finally {
    await client.close();
    server.closeAllConnections();
    server.close();
  }
});

test('a chat that hangs up is no longer counted as waiting', async () => {
  const hub = new OfficeHub();
  const { store } = job(hub);
  const { id } = store.requestApproval(ask);
  const server = createOfficeServer(hub, { configFile: path.join(temp('config'), 'c.json') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const abort = new AbortController();
  const wait = fetch(`http://127.0.0.1:${server.address().port}/approvals/${id}/wait?timeout=20000`, { signal: abort.signal }).catch(() => {});
  while (!store.waiters.get(id)?.size) await new Promise((resolve) => setTimeout(resolve, 10));
  abort.abort();
  await wait;
  for (let n = 0; n < 100 && store.isListening(id); n += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(store.isListening(id), false);
  store.decide(id, { approved: true });
  assert.equal(store.unheard().length, 1);
  server.closeAllConnections();
  server.close();
});

test('a video finished another way takes the failed render off the bar, an older one does not', async () => {
  const hub = new OfficeHub();
  const { store } = job(hub);
  const server = createOfficeServer(hub, { configFile: path.join(temp('config'), 'c.json') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const send = (body) => fetch(`http://127.0.0.1:${server.address().port}/render-progress`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ draft: false, video: 'a', ...body }) });
  const phase = () => hub.forFolder(undefined).store.events.findLast((event) => event.type === 'render.progress').phase;
  await send({ phase: 'failed', percent: 100, message: 'EBUSY' });
  await send({ phase: 'done', madeAt: Date.now() - 60_000 });
  assert.equal(phase(), 'failed');
  await send({ phase: 'done', madeAt: Date.now() + 1000 });
  assert.equal(phase(), 'done');
  assert.ok(store);
  server.close();
});

test('a render that goes quiet is reported as stopped, once', () => {
  noteAlive({ phase: 'frames', percent: 30, video: 'a', beat: true }, 0);
  assert.deepEqual(quietRenders(50_000), []);
  assert.equal(quietRenders(61_000)[0].phase, 'stopped');
  assert.deepEqual(quietRenders(70_000), []);
  noteAlive({ phase: 'frames', percent: 30, video: 'a' }, 0); // an older render script gives no signs of life
  assert.deepEqual(quietRenders(61_000), []);
});

test('the new video waits until the old one is let go', async () => {
  const busy = Object.assign(new Error('in use'), { code: 'EBUSY' });
  let left = 3;
  let asked = 0;
  await putInPlace('a', 'b', { pause: 1, onRetry: () => { asked += 1; }, rename: () => { if ((left -= 1) > 0) throw busy; } });
  assert.equal(asked, 3);
  await assert.rejects(putInPlace('a', 'b', { pause: 1, tries: 2, rename: () => { throw busy; } }), /in use/);
});

test('a video the browser stops loading does not stay open', async () => {
  const root = temp('media');
  mkdirSync(path.join(root, 'a'));
  writeFileSync(path.join(root, 'a', 'video.mp4'), Buffer.alloc(30_000_000));
  let source;
  const { createServer } = await import('node:http');
  const server = createServer((req, res) => { serveMedia(req, res, 'a/video.mp4', {}, root); res.on('unpipe', (stream) => { source = stream; }); res.on('pipe', (stream) => { source = stream; }); }).listen(0);
  await once(server, 'listening');
  await new Promise((resolve) => {
    const client = request({ port: server.address().port }, (res) => res.once('data', () => { client.destroy(); setTimeout(resolve, 200); }));
    client.on('error', () => {});
    client.end();
  });
  if (process.platform === 'linux') {
    const { readdirSync, readlinkSync } = await import('node:fs');
    const open = readdirSync('/proc/self/fd').filter((fd) => { try { return readlinkSync(`/proc/self/fd/${fd}`).startsWith(root); } catch { return false; } });
    assert.equal(open.length, 0);
  }
  assert.ok(!source || source.destroyed);
  server.closeAllConnections();
  server.close();
});
