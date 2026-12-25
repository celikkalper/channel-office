import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import { toAgentId } from '../src/agentNames.js';
import { detectPlatform, readVerdict, translateHook } from '../src/hookTranslator.js';
import { OfficeStore } from '../src/officeStore.js';
import { createOfficeServer } from '../src/server.js';
import { configLanguage, readConfig, updateConfig } from '../src/officeConfig.js';
import { createPromptLibrary } from '../src/prompts.js';
import { createVersionStore } from '../src/versions.js';
import { applyChannelBranding, uploadVideo, videoResource } from '../src/youtube.js';
import { readAgentSettings, updateAgentSettings } from '../src/agentSettings.js';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
    assert.deepEqual(messages.filter((message) => message.type === 'event').map((message) => message.event.type), ['job.started', 'agent.started']);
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

test('a failed tool call keeps the agent working', () => {
  const events = translateHook({ hook_event_name: 'PostToolUseFailure', agent_type: 'researcher', tool_name: 'WebFetch', error: '404' }, 'en');
  assert.deepEqual(events, [{ type: 'agent.progressed', agentId: 'researcher', text: "Didn't work, trying another way: Reading a page" }]);
});

test('master prompts are stored as files and one can be active', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'prompts-'));
  const configFile = path.join(root, 'office.config.json');
  const library = createPromptLibrary({ dir: path.join(root, 'prompts'), configFile });
  const item = library.save({ name: 'Kanal Analizi v3', text: '# Faz 1\nPazar', source: 'file' });
  assert.match(item.id, /^kanal-analizi-v3-[0-9a-f]{6}$/);
  assert.equal(library.read(item.id), '# Faz 1\nPazar\n');
  library.activate(item.id);
  assert.equal(readConfig(configFile).activePrompt.name, 'Kanal Analizi v3');
  const { items, activeId } = library.list();
  assert.equal(activeId, item.id);
  assert.equal(items[0].words, 4);
  assert.equal(library.read('../office.config'), null);
  library.remove(item.id);
  assert.equal(readConfig(configFile).activePrompt, undefined);
  assert.throws(() => library.save({ name: 'x', text: '  ' }));
});

test('restore points bring a job folder back and keep what came after', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'versions-'));
  const channelsDir = path.join(root, 'channels');
  const video = path.join(channelsDir, 'demo', 'videos', 'bread');
  mkdirSync(path.join(video, 'assets'), { recursive: true });
  writeFileSync(path.join(video, 'research.md'), 'v1');
  let clock = 1000;
  const versions = createVersionStore({ channelsDir, dir: path.join(root, '.versions'), now: () => (clock += 1) });
  const first = await versions.save(path.join(channelsDir, 'demo/videos/bread'), { label: 'Script', stageId: 'script' });
  assert.deepEqual(Object.keys(first.files), ['research.md']);
  writeFileSync(path.join(video, 'research.md'), 'v2');
  writeFileSync(path.join(video, 'script.md'), 'draft');
  assert.equal(versions.list('demo/videos/bread').length, 1);
  const result = await versions.restore(first.id);
  assert.equal(readFileSync(path.join(video, 'research.md'), 'utf8'), 'v1');
  assert.equal(existsSync(path.join(video, 'script.md')), false);
  assert.deepEqual(Object.keys(result.backup.files).sort(), ['research.md', 'script.md']);
  await versions.restore(result.backup.id);
  assert.equal(readFileSync(path.join(video, 'script.md'), 'utf8'), 'draft');
  assert.equal(versions.resolveFolder('../outside'), null);
});

test('YouTube upload sends metadata, resumes in pieces and stays private by default', async () => {
  const resource = videoResource({ title: 'Why bread goes stale', description: 'd', tags: ['bread', 'food science'], language: 'en' });
  assert.equal(resource.status.privacyStatus, 'private');
  assert.equal(resource.status.containsSyntheticMedia, true);
  assert.equal(videoResource({ title: 'x', privacy: 'public', publishAt: '2099-01-01T10:00:00Z' }).status.privacyStatus, 'private');
  assert.throws(() => videoResource({ title: ' ' }));

  const dir = mkdtempSync(path.join(tmpdir(), 'yt-'));
  const file = path.join(dir, 'video.mp4');
  writeFileSync(file, Buffer.alloc(9 * 1024 * 1024, 1));
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url: String(url), method: init.method, range: init.headers?.['content-range'] });
    if (init.method === 'POST') return new Response('{}', { status: 200, headers: { location: 'https://upload.example/session' } });
    if (calls.filter((call) => call.method === 'PUT').length === 1) return new Response(null, { status: 308, headers: { range: 'bytes=0-8388607' } });
    return new Response(JSON.stringify({ id: 'abc123', status: { privacyStatus: 'private' } }), { status: 200 });
  };
  const video = await uploadVideo({ file, resource, token: 't', fetchImpl: fakeFetch });
  assert.equal(video.id, 'abc123');
  assert.deepEqual(calls.map((call) => call.range).filter(Boolean), ['bytes 0-8388607/9437184', 'bytes 8388608-9437183/9437184']);
  assert.match(calls[0].url, /uploadType=resumable/);
});

test('a command such as the upload can show an agent as working', async () => {
  const store = new OfficeStore();
  const server = createOfficeServer(store, { configFile: path.join(mkdtempSync(path.join(tmpdir(), 'config-')), 'office.config.json') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body) => fetch(`${base}/activity`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post({ agentId: 'publishPlanner', phase: 'start', text: 'Uploading' })).status, 200);
  assert.equal(store.isAgentWorking('publishPlanner'), true);
  await post({ agentId: 'publishPlanner', phase: 'progress', text: 'Uploading: 40%' });
  assert.equal(store.isAgentWorking('publishPlanner'), true);
  await post({ agentId: 'publishPlanner', phase: 'finish', text: 'Uploaded' });
  assert.equal(store.isAgentWorking('publishPlanner'), false);
  assert.equal((await post({ agentId: 'nobody', phase: 'start', text: 'x' })).status, 400);
  server.close();
});

test('agent settings are kept per agent and unknown values are ignored', () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'agents-')), 'agent-settings.json');
  assert.deepEqual(readAgentSettings(file).scriptwriter, { enabled: true, model: 'inherit', notes: '', defaultModel: 'sonnet', models: ['inherit', 'haiku', 'sonnet', 'opus'], platform: 'claude' });
  assert.equal(readAgentSettings(file).voiceArtist.defaultModel, 'haiku');
  updateAgentSettings('scriptwriter', { model: 'opus', notes: 'Plain language', enabled: false }, file);
  updateAgentSettings('scriptwriter', { model: 'gpt-9' }, file);
  assert.deepEqual(readAgentSettings(file).scriptwriter, { enabled: false, model: 'opus', notes: 'Plain language', defaultModel: 'sonnet', models: ['inherit', 'haiku', 'sonnet', 'opus'], platform: 'claude' });
  assert.equal(readAgentSettings(file).planner.enabled, true);
  assert.equal(updateAgentSettings('nobody', { enabled: false }, file), null);
});

test('model choices follow the tool in use and each tool keeps its own', () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'agents-')), 'agent-settings.json');
  updateAgentSettings('scriptwriter', { model: 'opus' }, file, 'claude');
  const anti = readAgentSettings(file, 'antigravity');
  assert.deepEqual(anti.scriptwriter.models, ['inherit', 'session', 'flash', 'pro']);
  assert.equal(anti.scriptwriter.model, 'inherit');
  assert.equal(anti.scriptwriter.defaultModel, 'inherit');
  assert.equal(anti.voiceArtist.defaultModel, 'flash');
  assert.equal(readAgentSettings(file, 'gemini').voiceArtist.defaultModel, 'inherit');
  updateAgentSettings('scriptwriter', { model: 'opus' }, file, 'gemini');
  assert.equal(readAgentSettings(file, 'gemini').scriptwriter.model, 'inherit');
  updateAgentSettings('scriptwriter', { model: 'pro' }, file, 'gemini');
  assert.equal(readAgentSettings(file, 'gemini').scriptwriter.model, 'pro');
  assert.equal(readAgentSettings(file, 'claude').scriptwriter.model, 'opus');
});

test('the tool in use is found from its hooks and the choice is written into the agent file', async () => {
  assert.equal(detectPlatform({ hook_event_name: 'BeforeTool', tool_name: 'scriptwriter' }), 'gemini');
  assert.equal(detectPlatform({ hookEventName: 'PreToolUse', toolCall: { name: 'invoke_subagent' } }), 'antigravity');
  assert.equal(detectPlatform({ hook_event_name: 'PreToolUse', tool_name: 'Agent' }), 'claude');
  const dir = mkdtempSync(path.join(tmpdir(), 'platform-'));
  const configFile = path.join(dir, 'office.config.json');
  const agentsRoot = path.join(dir, 'root');
  mkdirSync(path.join(agentsRoot, '.agents', 'agents'), { recursive: true });
  const agentFile = path.join(agentsRoot, '.agents', 'agents', 'scriptwriter.md');
  writeFileSync(agentFile, '---\nname: scriptwriter\ndescription: "x"\nmodel: inherit\n---\nBody\n');
  const server = createOfficeServer(new OfficeStore(), { configFile, agentSettingsFile: path.join(dir, 'agent-settings.json'), agentsRoot }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = { 'content-type': 'application/json' };
  await fetch(`${base}/hooks`, { method: 'POST', headers: json, body: JSON.stringify({ hookEventName: 'PreToolUse', toolCall: { name: 'other', args: {} } }) });
  assert.equal(JSON.parse(readFileSync(configFile, 'utf8')).platform, 'antigravity');
  const settings = await (await fetch(`${base}/agents/settings`)).json();
  assert.deepEqual(settings.scriptwriter.models, ['inherit', 'session', 'flash', 'pro']);
  await fetch(`${base}/agents/scriptwriter/settings`, { method: 'POST', headers: json, body: JSON.stringify({ model: 'session' }) });
  assert.match(readFileSync(agentFile, 'utf8'), /^model: inherit$/m);
  await fetch(`${base}/agents/scriptwriter/settings`, { method: 'POST', headers: json, body: JSON.stringify({ model: 'pro' }) });
  assert.match(readFileSync(agentFile, 'utf8'), /^model: pro$/m);
  assert.doesNotMatch(readFileSync(agentFile, 'utf8'), /^model: inherit$/m);
  server.close();
});

test('channel identity puts banner, description and watermark on the channel', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'brand-'));
  const banner = path.join(dir, 'banner.png');
  const watermark = path.join(dir, 'watermark.png');
  writeFileSync(banner, 'png'); writeFileSync(watermark, 'png');
  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    calls.push([init.method ?? 'GET', url, init.body]);
    const json = (data) => ({ ok: true, status: 200, json: async () => data });
    if (url.includes('channels?part=brandingSettings&mine')) return json({ items: [{ id: 'UC1', brandingSettings: { channel: { title: 'Demo' }, image: {} } }] });
    if (url.includes('channelBanners/insert')) return json({ url: 'https://yt/banner' });
    return json({});
  };
  const result = await applyChannelBranding({ banner, watermark, description: 'About', keywords: ['bread', 'slow baking'], country: 'TR', token: 't', fetchImpl: fakeFetch });
  assert.deepEqual(result, { channelId: 'UC1', done: ['banner', 'description', 'watermark'] });
  const update = JSON.parse(calls.find(([method, url]) => method === 'PUT' && url.includes('part=brandingSettings'))[2]);
  assert.equal(update.brandingSettings.image.bannerExternalUrl, 'https://yt/banner');
  assert.equal(update.brandingSettings.channel.title, 'Demo');
  assert.equal(update.brandingSettings.channel.keywords, 'bread "slow baking"');
  assert.ok(calls.some(([, url]) => url.includes('watermarks/set?channelId=UC1')));
});

test('an approval given in the chat can be closed on the office screen', async () => {
  const store = new OfficeStore();
  const server = createOfficeServer(store, { configFile: path.join(mkdtempSync(path.join(tmpdir(), 'config-')), 'office.config.json') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = async (url, body) => (await fetch(`${base}${url}`, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined })).json();
  try {
    assert.deepEqual((await json('/approvals/pending')).approvals, []);
    const { id } = await json('/approvals', { kind: 'script', title: 'Senaryo onayı', body: 'metin' });
    const second = await json('/approvals', { kind: 'plan', title: 'Plan', body: 'x' });
    assert.deepEqual((await json('/approvals/pending')).approvals.map((item) => item.id), [id, second.id]);
    const waiting = store.waitForDecision(id, 5000);
    assert.deepEqual(await json(`/approvals/${id}/decision`, { approved: true, note: 'sohbette onayladı' }), { ok: true });
    const decided = await waiting;
    assert.equal(decided.status, 'decided');
    assert.equal(decided.decision.approved, true);
    assert.deepEqual((await json('/approvals/pending')).approvals.map((item) => item.id), [second.id]);
    // Deciding twice does nothing.
    const again = await fetch(`${base}/approvals/${id}/decision`, { method: 'POST', body: JSON.stringify({ approved: false }) });
    assert.equal(again.status, 409);
  } finally {
    server.close();
  }
});
