import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OfficeHub } from '../src/officeHub.js';
import { listChannels } from '../src/channels.js';
import { pickPorts, readPorts, savePorts, syncHookUrls } from '../src/ports.js';
import { createOfficeServer } from '../src/server.js';
import { waitForTurn } from '../../render/renderQueue.mjs';

const temp = (name) => mkdtempSync(path.join(tmpdir(), `${name}-`));
const stages = [{ id: 'a', label: 'A', kind: 'work' }];
const begin = (hub, title, platform, clientId, folder) => {
  if (clientId) hub.hello({ id: clientId, platform });
  return hub.start({ type: 'job.started', kind: 'video', title, stages, ...(folder ? { folder } : {}) }, { platform, clientId });
};
async function open(hub) {
  const server = createOfficeServer(hub, { configFile: path.join(temp('config'), 'office.config.json') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, port: server.address().port };
}

test('two tools through the real MCP bridge keep their own job and approval', async () => {
  const hub = new OfficeHub();
  const { server, port } = await open(hub);
  const clients = [];
  const connect = async (name) => {
    const client = new Client({ name, version: '1' });
    clients.push(client);
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: [fileURLToPath(new URL('../src/bridge.js', import.meta.url))],
      env: { ...process.env, OFFICE_PORT: String(port), OFFICE_WAIT_MS: '50' },
    }));
    return async (tool, input = {}) => (await client.callTool({ name: tool, arguments: input })).content[0].text;
  };
  try {
    const claude = await connect('claude-code');
    const antigravity = await connect('antigravity-client');
    const first = await claude('office_start_job', { kind: 'video', title: 'Bread', stages });
    const asked = await claude('office_request_approval', { stageId: 'a', kind: 'plan', title: 'Go?', body: 'x' });
    assert.match(asked, /^WAITING/);
    const second = await antigravity('office_start_job', { kind: 'channelAnalysis', title: 'Trains', stages });
    assert.match(second, /Other jobs running now:\n- "Bread" \(Claude\)/);
    assert.deepEqual(hub.list().map((job) => [hub.title(job), job.platform]), [['Bread', 'claude'], ['Trains', 'antigravity']]);
    // The second job did not wipe the first one's question, and each tool reaches its own job without naming it.
    assert.equal(hub.list()[0].store.pendingApprovals().length, 1);
    assert.match(await antigravity('office_resolve_approval', { approved: true }), /No approval was waiting/);
    await antigravity('office_enter_stage', { stageId: 'a' });
    assert.equal(hub.list()[1].store.events.at(-1).type, 'stage.entered');
    assert.match(await claude('office_resolve_approval', { approved: true, jobId: first.match(/job-[0-9a-f]{6}/)[0] }), /Closed 1/);
    await antigravity('office_agent_status', { agent: 'scriptwriter', state: 'started', task: 'x' });
    assert.equal(hub.list()[1].store.isAgentWorking('scriptwriter'), true);
    assert.equal(hub.list()[0].store.isAgentWorking('scriptwriter'), false);
    assert.equal((await fetch(`http://127.0.0.1:${port}/shutdown`, { method: 'POST' })).status, 409);
    await clients[1].close();
    for (let i = 0; i < 40 && hub.clientList().length > 1; i += 1) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepEqual(hub.clientList().map((item) => item.platform), ['claude'], 'a closed chat leaves the screen');
  } finally {
    await Promise.all(clients.map((client) => client.close()));
    server.close();
    server.closeAllConnections();
  }
});

test('hooks reach the job of their chat, or of the folder in the brief, and are never guessed', () => {
  const hub = new OfficeHub();
  const hook = (session, input = {}, tool = 'Agent') => ({ hook_event_name: 'PreToolUse', session_id: session, tool_name: tool, tool_input: input });
  hub.forHook(hook('s1', { title: 'One' }, 'mcp__office__office_start_job'), 'claude');
  const one = begin(hub, 'One', 'claude', 'c1', 'workspace/channels/bread/videos/stale');
  assert.equal(hub.forHook(hook('s2'), 'claude'), one, 'the only job of that tool');
  const two = begin(hub, 'Two', 'claude', 'c2', 'workspace/channels/trains');
  assert.equal(hub.forHook(hook('s1'), 'claude'), one);
  assert.equal(hub.forHook(hook('s3', { prompt: 'Channel: C:\\x\\workspace\\channels\\trains\\' }), 'claude'), two);
  assert.equal(hub.forHook(hook('s3'), 'claude'), two, 'the chat is remembered');
  assert.equal(hub.forHook(hook('s4'), 'claude'), null);
  const other = begin(hub, 'Three', 'antigravity', 'c3');
  assert.equal(hub.forHook({ hookEventName: 'PreToolUse', toolCall: { name: 'invoke_subagent', args: {} } }, 'antigravity'), other);
  assert.equal(hub.forFolder('/home/x/workspace/channels/bread/videos/stale'), one);
  assert.equal(hub.forFolder('workspace/channels/trains/videos/new'), two);
});

test('a caller with several possible jobs must name one; a reopened chat takes its job up again', () => {
  const hub = new OfficeHub();
  const one = begin(hub, 'One', 'claude', 'c1');
  assert.equal(hub.forCaller({ clientId: 'c9', platform: 'claude' }), hub.lobby, 'the job of another open chat is not touched');
  hub.bye('c1');
  hub.hello({ id: 'c9', platform: 'claude' });
  assert.equal(hub.forCaller({ clientId: 'c9', platform: 'claude' }), one);
  begin(hub, 'Two', 'claude', 'c9');
  assert.throws(() => hub.forCaller({ clientId: 'c9', platform: 'claude' }), /pass the jobId/);
  assert.equal(hub.forCaller({ clientId: 'c9', platform: 'claude', jobId: one.id }), one);
});

test('jobs survive a restart, the old single job file is taken over, a removed job lets its chat go on', async () => {
  const dataDir = temp('office');
  writeFileSync(path.join(dataDir, 'current-job.jsonl'), `${JSON.stringify({ type: 'job.started', kind: 'video', title: 'Old', stages, at: Date.now() })}\n`);
  const hub = new OfficeHub({ dataDir });
  begin(hub, 'New', 'antigravity', 'c1');
  assert.deepEqual(new OfficeHub({ dataDir }).list().map((job) => hub.title(job)).sort(), ['New', 'Old']);
  const job = hub.list().find((item) => hub.title(item) === 'New');
  const approval = job.store.requestApproval({ title: 'Q' });
  const waiting = job.store.waitForDecision(approval.id, 5000);
  hub.remove(job.id);
  assert.equal((await waiting).status, 'closed');
  assert.equal(new OfficeHub({ dataDir }).list().length, 1);
});

test('the same channel and the same folder are pointed out', () => {
  const hub = new OfficeHub();
  begin(hub, 'One', 'claude', 'c1', 'workspace/channels/bread/videos/a');
  const two = begin(hub, 'Two', 'antigravity', 'c2', 'workspace/channels/bread/videos/b');
  assert.deepEqual(hub.others(two).map(({ sameChannel, sameFolder }) => [sameChannel, sameFolder]), [[true, false]]);
  const three = begin(hub, 'Three', 'antigravity', 'c2', 'workspace/channels/bread/videos/a');
  assert.equal(hub.others(three).find((job) => job.title === 'One').sameFolder, true);
});

test('a folder keeps its own ports and the hooks follow', async () => {
  const root = temp('ports');
  assert.deepEqual(await pickPorts(root, async (port) => port !== 5174 && port !== 5183), { server: 5194, web: 5193 });
  savePorts(root, { server: 5194, web: 5193 });
  assert.deepEqual(readPorts(root), { server: 5194, web: 5193 });
  mkdirSync(path.join(root, '.claude'));
  const file = path.join(root, '.claude', 'settings.json');
  writeFileSync(file, '{"url":"http://127.0.0.1:5174/hooks"}');
  assert.equal(syncHookUrls(root, 5194), true);
  assert.equal(readFileSync(file, 'utf8'), '{"url":"http://127.0.0.1:5194/hooks"}');
  assert.equal(syncHookUrls(root, 5194), false);
});

test('renders take turns and a killed one does not block the next', async () => {
  const lock = path.join(temp('queue'), 'render.lock');
  const url = new URL('../../render/renderQueue.mjs', import.meta.url).href;
  const child = spawn(process.execPath, ['--input-type=module', '-e', `const { waitForTurn } = await import(${JSON.stringify(url)}); await waitForTurn(${JSON.stringify(lock)}, 'first'); console.log('go'); setTimeout(() => {}, 60000);`], { stdio: ['ignore', 'pipe', 'inherit'] });
  await once(child.stdout, 'data');
  const seen = [];
  const turn = waitForTurn(lock, 'second', { every: 50, onWait: (video) => { seen.push(video); if (seen.length === 2) child.kill('SIGKILL'); } });
  const release = await turn;
  assert.equal(seen[0], 'first');
  release();
  assert.equal(existsSync(lock), false);
});

test('every channel folder is listed with its name, logo and videos', () => {
  const root = temp('channels');
  const write = (file, text) => { mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); writeFileSync(path.join(root, file), text); };
  write('bread/profile.md', '# Profil\n\n- **Kanal adı:** Ekmek Bilimi\n');
  write('bread/brand/logo.png', 'x');
  write('bread/videos/stale-bread/script.md', 'x');
  write('trains/profile.md', '| Channel name | Night *Trains* |\n');
  write('margin/youtube.json', '{"title":"Margin"}');
  write('old-maps/plan.md', 'x');
  write('.gitkeep', '');
  const channels = listChannels(root);
  assert.deepEqual(channels.map(({ slug, name }) => [slug, name]), [['bread', 'Ekmek Bilimi'], ['margin', 'Margin'], ['trains', 'Night Trains'], ['old-maps', 'Old maps']]);
  assert.equal(channels[0].logo, 'bread/brand/logo.png');
  assert.deepEqual(channels[0].videos, [{ slug: 'stale-bread', title: 'Stale bread', status: 'production' }]);
  assert.equal(channels[1].connected, true);
  assert.deepEqual(listChannels(path.join(root, 'missing')), []);
});

test('the tool of the office is chosen once and hooks of another tool do not change it', async () => {
  const configFile = path.join(temp('config'), 'office.config.json');
  const server = createOfficeServer(new OfficeHub(), { configFile, channelsRoot: temp('channels') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const hook = (body) => fetch(`${base}/hooks`, { method: 'POST', body: JSON.stringify(body) });
  try {
    await hook({ hookEventName: 'PreToolUse', toolCall: { name: 'x', args: {} } });
    await hook({ hook_event_name: 'PreToolUse', tool_name: 'Read' });
    assert.equal(JSON.parse(readFileSync(configFile, 'utf8')).platform, 'antigravity');
    await fetch(`${base}/config`, { method: 'POST', body: JSON.stringify({ platform: 'claude' }) });
    assert.equal(JSON.parse(readFileSync(configFile, 'utf8')).platform, 'claude');
  } finally { server.close(); }
});
