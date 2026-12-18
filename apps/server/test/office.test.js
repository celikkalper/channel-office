import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import { toAgentId } from '../src/agentNames.js';
import { readVerdict, translateHook } from '../src/hookTranslator.js';
import { OfficeStore } from '../src/officeStore.js';
import { createOfficeServer } from '../src/server.js';
import { configLanguage, readConfig, updateConfig } from '../src/officeConfig.js';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { serveMedia, toMediaPath } from '../src/media.js';
import { docxToMarkdown } from '../src/docx.js';
import { strToU8, zipSync } from 'fflate';

test('agent names map to screen ids', () => {
  assert.equal(toAgentId('fact-checker'), 'factChecker');
  assert.equal(toAgentId('channel-office:scriptwriter'), 'scriptwriter');
  assert.equal(toAgentId('Explore'), null);
});

test('hook input becomes office events', () => {
  assert.deepEqual(translateHook({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'researcher', description: 'Konuyu araştır' } }),
    [{ type: 'agent.started', agentId: 'researcher', task: 'Konuyu araştır' }]);
  assert.deepEqual(translateHook({ hook_event_name: 'PreToolUse', agent_type: 'researcher', tool_name: 'WebSearch', tool_input: { query: 'bread staling' } }, 'tr'),
    [{ type: 'agent.progressed', agentId: 'researcher', text: "Web'de arıyor: bread staling" }]);
  assert.deepEqual(translateHook({ hook_event_name: 'PreToolUse', agent_type: 'researcher', tool_name: 'WebSearch', tool_input: { query: 'bread staling' } }, 'en'),
    [{ type: 'agent.progressed', agentId: 'researcher', text: 'Searching the web: bread staling' }]);
  assert.deepEqual(translateHook({ hook_event_name: 'SubagentStop', agent_type: 'fact-checker', last_assistant_message: '**DÜZELT**\n- 2. cümle kaynaksız' }),
    [{ type: 'agent.finished', agentId: 'factChecker', output: '**DÜZELT** - 2. cümle kaynaksız', verdict: 'fix' }]);
  assert.deepEqual(translateHook({ hook_event_name: 'PreToolUse', tool_name: 'Read' }), []);
  assert.deepEqual(translateHook({ hook_event_name: 'PreToolUse', agent_type: 'fact-checker', tool_name: 'SubagentHandback', tool_input: { summary: 'DÜZELT\n- kaynak yok' } }),
    [{ type: 'agent.finished', agentId: 'factChecker', output: 'DÜZELT - kaynak yok', verdict: 'fix' }]);
  assert.equal(readVerdict('GEÇER\nher şey tamam'), 'pass');
  assert.equal(readVerdict('**PASS**\nall good'), 'pass');
  assert.equal(readVerdict('FIX: no source'), 'fix');
});

test('an approval is decided once and reaches the waiter', async () => {
  const store = new OfficeStore();
  const approval = store.requestApproval({ stageId: 's', kind: 'script', title: 'T', body: 'B' });
  assert.equal((await store.waitForDecision(approval.id, 10)).status, 'waiting');
  const waiting = store.waitForDecision(approval.id, 5_000);
  assert.equal(store.decide(approval.id, { approved: false, note: '  kısalt  ' }), true);
  assert.deepEqual((await waiting).decision, { approved: false, note: 'kısalt' });
  assert.equal(store.decide(approval.id, { approved: true }), false);
});

test('an empty stop after a handback is not written twice', async () => {
  const store = new OfficeStore();
  const server = createOfficeServer(store, { configFile: path.join(mkdtempSync(path.join(tmpdir(), 'config-')), 'office.config.json') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const post = (payload) => fetch(`http://127.0.0.1:${server.address().port}/hooks`, { method: 'POST', body: JSON.stringify(payload) });
  try {
    await post({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'fact-checker', description: 'Kontrol' } });
    await post({ hook_event_name: 'PreToolUse', agent_type: 'fact-checker', tool_name: 'SubagentHandback', tool_input: { message: 'GEÇER' } });
    await post({ hook_event_name: 'SubagentStop', agent_type: 'fact-checker', last_assistant_message: '' });
    await post({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'researcher', description: 'Araştır' } });
    await post({ hook_event_name: 'SubagentStop', agent_type: 'researcher', last_assistant_message: '' });
    const finished = store.events.filter((event) => event.type === 'agent.finished');
    assert.deepEqual(finished.map((event) => [event.agentId, event.verdict]), [['factChecker', 'pass'], ['researcher', undefined]]);
  } finally {
    server.close();
  }
});

test('the server refuses other sites and streams live events', async () => {
  const store = new OfficeStore();
  const server = createOfficeServer(store, { configFile: path.join(mkdtempSync(path.join(tmpdir(), 'config-')), 'office.config.json') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const evil = await fetch(`${base}/approvals/x/decision`, { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' });
    assert.equal(evil.status, 403);

    const socket = new WebSocket(`${base.replace('http', 'ws')}/live`, { origin: 'http://127.0.0.1:5173' });
    const messages = [];
    socket.on('message', (data) => messages.push(JSON.parse(data)));
    await once(socket, 'open');
    await fetch(`${base}/jobs/start`, { method: 'POST', body: JSON.stringify({ kind: 'script', title: 'Senaryo', stages: [{ id: 'a', label: 'A', kind: 'work' }] }) });
    await fetch(`${base}/hooks`, { method: 'POST', body: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'scriptwriter', description: 'Yaz' } }) });
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(messages[0].type, 'snapshot');
    assert.deepEqual(messages.slice(1).map((message) => message.event.type), ['job.started', 'agent.started']);
    socket.close();
  } finally {
    server.close();
  }
});

test('media is served only from the channels folder', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'channels-'));
  mkdirSync(path.join(root, 'demo', 'videos', 'a', 'output'), { recursive: true });
  const video = path.join(root, 'demo', 'videos', 'a', 'output', 'video.mp4');
  writeFileSync(video, Buffer.alloc(1000, 1));
  writeFileSync(path.join(root, '..', 'secret.mp4'), 'x');
  assert.equal(toMediaPath(video, root), 'demo/videos/a/output/video.mp4');
  assert.equal(toMediaPath(path.join(root, '..', 'secret.mp4'), root), null);
  const { createServer } = await import('node:http');
  const server = createServer((request, response) => serveMedia(request, response, request.url.slice(1), {}, root)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const part = await fetch(`${base}/demo/videos/a/output/video.mp4`, { headers: { range: 'bytes=100-199' } });
    assert.equal(part.status, 206);
    assert.equal((await part.arrayBuffer()).byteLength, 100);
    assert.equal((await fetch(`${base}/..%2Fsecret.mp4`)).status, 404);
  } finally {
    server.close();
  }
});

test('a Word file becomes Markdown', () => {
  const xml = '<w:document><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Plan</w:t></w:r></w:p><w:p><w:r><w:t>Kısa &amp; net</w:t></w:r></w:p></w:body></w:document>';
  assert.equal(docxToMarkdown(zipSync({ 'word/document.xml': strToU8(xml) })), '# Plan\n\nKısa & net');
});

test('office settings keep only known values', () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'config-')), 'office.config.json');
  assert.deepEqual(readConfig(file), {});
  updateConfig({ language: 'tr', providers: { voice: 'elevenlabs', images: 'higgsfield', video: 'evil' }, extra: 1 }, file);
  assert.deepEqual(readConfig(file), { language: 'tr', providers: { voice: 'elevenlabs', images: 'higgsfield' } });
  updateConfig({ language: 'de' }, file);
  assert.equal(configLanguage(file), 'tr');
});
