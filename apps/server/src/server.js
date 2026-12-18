import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { agentIds } from './agentNames.js';
import { allowedOrigins } from './config.js';
import { translateHook } from './hookTranslator.js';
import { serveMedia, toMediaPath } from './media.js';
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
export function createOfficeServer(store, { configFile = defaultConfigFile } = {}) {
  const server = createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (origin && !allowedOrigins.has(origin)) return send(response, 403, { error: 'Access from this origin is not allowed' });
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'access-control-allow-origin': origin ?? '', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', vary: 'Origin',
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
      if (request.method === 'POST' && url.pathname === '/config') return send(response, 200, updateConfig(await readJson(request), configFile), origin);
      if (request.method === 'GET' && url.pathname === '/health') return send(response, 200, { ok: true }, origin);
      if (request.method === 'GET' && url.pathname.startsWith('/media/')) {
        const headers = origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
        return serveMedia(request, response, url.pathname.slice('/media/'.length), headers);
      }
      if (request.method === 'GET' && url.pathname === '/events') return send(response, 200, { events: store.events }, origin);

      if (request.method === 'POST' && url.pathname === '/hooks') {
        const payload = await readJson(request);
        for (const { onlyIfWorking, ...event } of translateHook(payload, configLanguage(configFile))) {
          if (onlyIfWorking && !store.isAgentWorking(event.agentId)) continue;
          store.emit(event);
        }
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
        });
        return send(response, 200, { ok: true }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/jobs/stage') {
        const { stageId } = await readJson(request);
        store.emit({ type: 'stage.entered', stageId: text(stageId, 60) });
        return send(response, 200, { ok: true }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/jobs/rename') {
        const { title } = await readJson(request);
        store.emit({ type: 'job.renamed', title: text(title, 120) });
        return send(response, 200, { ok: true }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/jobs/finish') {
        store.emit({ type: 'job.finished' });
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
