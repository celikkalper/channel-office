import path from 'node:path';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { agentIds } from './agentNames.js';
import { projectRoot, allowedOrigins } from './config.js';
import { detectPlatform, normalizeHook, translateHook } from './hookTranslator.js';
import { normalizeRenderProgress } from './renderProgress.js';
import { jobTimings, timingsText } from './timings.js';
import { agentSettingsFile as defaultAgentSettingsFile, readAgentSettings, updateAgentSettings } from './agentSettings.js';
import { applyModelToAgentFile, toPlatform } from './platforms.js';
import { serveMedia, toMediaPath } from './media.js';
import { createPromptLibrary } from './prompts.js';
import { createVersionStore } from './versions.js';
import { configFile as defaultConfigFile, configLanguage, readConfig, updateConfig } from './officeConfig.js';

const maxBody = 5_000_000;

function readJson(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBody) { reject(Object.assign(new Error('Request too large'), { status: 413 })); request.destroy(); return; }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    request.on('error', reject);
  });
}

function send(response, status, body, origin) {
  const headers = { 'content-type': 'application/json; charset=utf-8' };
  if (origin && allowedOrigins.has(origin)) {
    headers['access-control-allow-origin'] = origin;
    headers.vary = 'Origin';
  }
  response.writeHead(status, headers);
  response.end(JSON.stringify(body));
}

const text = (value, limit) => (typeof value === 'string' ? value.slice(0, limit) : '');

/** Office server reachable only from this computer. Requests from other sites through the browser are refused. */
export function createOfficeServer(store, { configFile = defaultConfigFile, agentSettingsFile = defaultAgentSettingsFile, agentsRoot = projectRoot, promptsDir, versions = createVersionStore() } = {}) {
  const prompts = createPromptLibrary({ dir: promptsDir, configFile });
  /** The current job's folder (under workspace/channels): from the latest event that named one. */
  const jobFolder = () => [...store.events].reverse().find((event) => event.folder || event.type === 'job.started')?.folder ?? null;
  const jobInfo = () => {
    const started = [...store.events].reverse().find((event) => event.type === 'job.started');
    const renamed = [...store.events].reverse().find((event) => event.type === 'job.renamed');
    return { title: renamed?.title ?? started?.title ?? null, stages: started?.stages ?? [] };
  };
  const folderField = (value) => {
    const absolute = versions.resolveFolder(value);
    return absolute ? { folder: path.relative(projectRoot, absolute).split(path.sep).join('/') } : {};
  };
  const agentWorking = () => [...new Set(store.events.filter((event) => event.agentId).map((event) => event.agentId))].some((id) => store.isAgentWorking(id));
  const server = createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (origin && !allowedOrigins.has(origin)) return send(response, 403, { error: 'Access from this origin is not allowed' });
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'access-control-allow-origin': origin ?? '', 'access-control-allow-methods': 'GET, POST, DELETE', 'access-control-allow-headers': 'content-type', vary: 'Origin',
      });
      return response.end();
    }

    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    try {
      if (request.method === 'POST' && url.pathname === '/shutdown') {
        send(response, 200, { ok: true }, origin);
        setTimeout(() => process.exit(0), 100);
        return;
      }
      if (request.method === 'GET' && url.pathname === '/config') return send(response, 200, readConfig(configFile), origin);
      if (request.method === 'POST' && url.pathname === '/config') {
        const { language, providers, platform } = await readJson(request);
        return send(response, 200, updateConfig({ language, providers, platform }, configFile), origin);
      }
      if (request.method === 'GET' && url.pathname === '/agents/settings') return send(response, 200, readAgentSettings(agentSettingsFile, toPlatform(readConfig(configFile).platform)), origin);
      const agentMatch = url.pathname.match(/^\/agents\/([A-Za-z]+)\/settings$/);
      if (agentMatch && request.method === 'POST') {
        const config = readConfig(configFile);
        const platform = toPlatform(config.platform);
        const saved = updateAgentSettings(agentMatch[1], await readJson(request), agentSettingsFile, platform);
        // Google tools read the model from the agent's file, so the choice is written there too (the file is made by the setup).
        if (saved) applyModelToAgentFile(agentsRoot, platform, agentMatch[1], saved.model === 'inherit' ? saved.defaultModel : saved.model, config.codexModels);
        return saved ? send(response, 200, saved, origin) : send(response, 404, { error: 'Unknown agent' }, origin);
      }
      if (request.method === 'GET' && url.pathname === '/versions') {
        const folder = url.searchParams.get('folder') || jobFolder();
        const items = folder ? versions.list(folder).map(({ files, ...point }) => ({ ...point, fileCount: Object.keys(files).length })) : [];
        return send(response, 200, { folder, items }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/versions') {
        const { folder, label } = await readJson(request);
        const target = folder || jobFolder();
        const point = target ? await versions.save(target, { label: text(label, 80), jobTitle: jobInfo().title, reason: 'manual' }) : null;
        return point ? send(response, 200, { id: point.id }, origin) : send(response, 404, { error: 'No job folder to save' }, origin);
      }
      const restoreMatch = url.pathname.match(/^\/versions\/([0-9]+-[0-9a-f]{6})\/restore$/);
      if (restoreMatch && request.method === 'POST') {
        if (agentWorking()) return send(response, 409, { error: 'An agent is still working; restore once it has finished' }, origin);
        const result = await versions.restore(restoreMatch[1]);
        if (!result) return send(response, 404, { error: 'Not found' }, origin);
        store.emit({ type: 'version.restored', label: result.restored.label, pointAt: result.restored.at });
        return send(response, 200, { ok: true, backup: result.backup?.id ?? null }, origin);
      }
      if (request.method === 'GET' && url.pathname === '/prompts') return send(response, 200, prompts.list(), origin);
      if (request.method === 'POST' && url.pathname === '/prompts') return send(response, 200, prompts.save(await readJson(request)), origin);
      if (request.method === 'POST' && url.pathname === '/prompts/active') {
        const { id } = await readJson(request);
        const config = prompts.activate(id ?? null);
        return config ? send(response, 200, config, origin) : send(response, 404, { error: 'Not found' }, origin);
      }
      const promptMatch = url.pathname.match(/^\/prompts\/([a-z0-9-]+)$/);
      if (promptMatch && request.method === 'GET') {
        const body = prompts.read(promptMatch[1]);
        return body === null ? send(response, 404, { error: 'Not found' }, origin) : send(response, 200, { text: body }, origin);
      }
      if (promptMatch && request.method === 'DELETE') {
        return prompts.remove(promptMatch[1]) ? send(response, 200, { ok: true }, origin) : send(response, 404, { error: 'Not found' }, origin);
      }
      if (request.method === 'GET' && url.pathname === '/health') return send(response, 200, { ok: true }, origin);
      if (request.method === 'GET' && url.pathname.startsWith('/media/')) {
        const headers = origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
        return serveMedia(request, response, url.pathname.slice('/media/'.length), headers);
      }
      if (request.method === 'GET' && url.pathname === '/events') return send(response, 200, { events: store.events }, origin);

      if (request.method === 'POST' && url.pathname === '/hooks') {
        const body = await readJson(request);
        // The tool that sends the hooks is the one in use: the screen then shows its model names.
        const asked = url.searchParams.get('platform');
        const platform = ['claude', 'gemini', 'antigravity', 'codex'].includes(asked) ? asked : detectPlatform(body);
        if (platform && readConfig(configFile).platform !== platform) updateConfig({ platform }, configFile);
        const payloads = normalizeHook(body);
        for (const { onlyIfWorking, ...event } of payloads.flatMap((payload) => translateHook(payload, configLanguage(configFile)))) {
          if (onlyIfWorking && !store.isAgentWorking(event.agentId)) continue;
          store.emit(event);
        }
        return send(response, 200, {}, origin);
      }

      if (request.method === 'POST' && url.pathname === '/render-progress') {
        const event = normalizeRenderProgress(await readJson(request));
        if (event) store.emit(event);
        return send(response, 200, {}, origin);
      }

      if (request.method === 'POST' && url.pathname === '/jobs/start') {
        const body = await readJson(request);
        const stages = Array.isArray(body.stages) ? body.stages.slice(0, 40).map((stage) => ({
          id: text(stage?.id, 60) || 'stage', label: text(stage?.label, 40) || 'Stage', kind: stage?.kind === 'approval' ? 'approval' : 'work',
        })) : [];
        store.emit({
          type: 'job.started', kind: text(body.kind, 40) || 'custom', title: text(body.title, 120) || 'New job', stages,
          ...(body.promptName ? { promptName: text(body.promptName, 120) } : {}),
          ...folderField(body.folder),
        });
        return send(response, 200, { ok: true }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/jobs/stage') {
        const { stageId, folder } = await readJson(request);
        const id = text(stageId, 60);
        const named = folderField(folder);
        store.emit({ type: 'stage.entered', stageId: id, ...named });
        // A restore point before the stage's work starts, so the stage can be undone.
        const current = named.folder ?? jobFolder();
        let point = null;
        if (current) {
          const { title, stages } = jobInfo();
          point = await versions.save(current, { label: stages.find((stage) => stage.id === id)?.label ?? id, stageId: id, jobTitle: title }).catch(() => null);
        }
        return send(response, 200, { ok: true, ...(point ? { restorePoint: point.id } : {}) }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/jobs/rename') {
        const { title, folder } = await readJson(request);
        store.emit({ type: 'job.renamed', title: text(title, 120), ...folderField(folder) });
        return send(response, 200, { ok: true }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/jobs/finish') {
        const folder = jobFolder();
        store.emit({ type: 'job.finished' });
        // How long each stage and agent took, kept with the job's folder so slow steps can be found later.
        const report = jobTimings(store.events);
        if (report && folder) {
          try {
            const file = path.join(projectRoot, folder, 'timings.json');
            const history = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
            writeFileSync(file, `${JSON.stringify([...(Array.isArray(history) ? history : []), { finishedAt: new Date().toISOString(), ...report }].slice(-20), null, 2)}\n`);
          } catch { /* a report is never worth failing the job for */ }
        }
        return send(response, 200, { ok: true, timings: report ? timingsText(report) : '' }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/activity') {
        // Work done by a command (e.g. the YouTube upload) instead of an agent: shows the agent as working on screen.
        const { agentId, phase, text: note } = await readJson(request);
        if (!agentIds.has(agentId)) return send(response, 400, { error: 'Unknown agent' }, origin);
        const line = text(note, 280);
        if (phase === 'start') store.emit({ type: 'agent.started', agentId, task: line });
        else if (phase === 'finish') store.emit({ type: 'agent.finished', agentId, output: line });
        else store.emit({ type: 'agent.progressed', agentId, text: line });
        return send(response, 200, { ok: true }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/notes') {
        const { agentId, text: note } = await readJson(request);
        if (!agentIds.has(agentId)) return send(response, 400, { error: 'Bilinmeyen ajan' }, origin);
        store.emit({ type: 'agent.progressed', agentId, text: text(note, 280) });
        return send(response, 200, { ok: true }, origin);
      }

      if (request.method === 'POST' && url.pathname === '/approvals') {
        const body = await readJson(request);
        const options = Array.isArray(body.options) ? body.options.slice(0, 8).map((option, index) => ({
          id: text(option?.id, 60) || `option-${index + 1}`, title: text(option?.title, 160), reason: text(option?.reason, 400),
        })) : undefined;
        const requested = Array.isArray(body.media) ? body.media.slice(0, 12) : [];
        const media = requested.map((file) => toMediaPath(file)).filter(Boolean);
        const approval = store.requestApproval({
          stageId: text(body.stageId, 60), kind: text(body.kind, 30) || 'plan', title: text(body.title, 160) || 'Your approval is needed', body: text(body.body, 200_000), options, media,
        });
        return send(response, 200, { id: approval.id, media, missingMedia: requested.length - media.length }, origin);
      }
      if (request.method === 'GET' && url.pathname === '/approvals/pending') {
        return send(response, 200, { approvals: store.pendingApprovals().map(({ id, title, kind }) => ({ id, title, kind })) }, origin);
      }
      const waitMatch = url.pathname.match(/^\/approvals\/([\w-]+)\/wait$/);
      if (request.method === 'GET' && waitMatch) {
        const timeout = Math.min(Number(url.searchParams.get('timeout') ?? 45_000) || 45_000, 55_000);
        return send(response, 200, await store.waitForDecision(waitMatch[1], timeout), origin);
      }
      const decideMatch = url.pathname.match(/^\/approvals\/([\w-]+)\/decision$/);
      if (request.method === 'POST' && decideMatch) {
        const decided = store.decide(decideMatch[1], await readJson(request));
        return send(response, decided ? 200 : 409, decided ? { ok: true } : { error: 'This approval was already decided or does not exist' }, origin);
      }
      return send(response, 404, { error: 'Not found' }, origin);
    } catch (error) {
      return send(response, error.status ?? 500, { error: error.message }, origin);
    }
  });

  const sockets = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    const origin = request.headers.origin;
    if ((origin && !allowedOrigins.has(origin)) || !request.url?.startsWith('/live')) return socket.destroy();
    sockets.handleUpgrade(request, socket, head, (client) => {
      client.send(JSON.stringify({ type: 'snapshot', events: store.events }));
      const unsubscribe = store.subscribe((event) => client.send(JSON.stringify({ type: 'event', event })));
      client.on('close', unsubscribe);
    });
  });
  return server;
}
