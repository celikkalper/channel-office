import path from 'node:path';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { agentIds } from './agentNames.js';
import { projectRoot, allowedOrigins, webPort } from './config.js';
import { OfficeHub, overlaps } from './officeHub.js';
import { detectPlatform, normalizeHook, translateHook } from './hookTranslator.js';
import { normalizeRenderProgress, noteAlive, quietRenders } from './renderProgress.js';
import { jobTimings, timingsText } from './timings.js';
import { agentSettingsFile as defaultAgentSettingsFile, readAgentSettings, updateAgentSettings } from './agentSettings.js';
import { markVideo, readCalendar } from './calendar.js';
import { refreshAll } from './youtubeStatus.js';
import { channelsDir, listChannels } from './channels.js';
import { applyModelToAgentFile, platformIds as platforms, toPlatform } from './platforms.js';
import { releaseMedia, serveMedia, toMediaPath } from './media.js';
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

const version = (() => { try { return JSON.parse(readFileSync(path.join(projectRoot, 'package.json'), 'utf8')).version; } catch { return null; } })();

const text = (value, limit) => (typeof value === 'string' ? value.slice(0, limit) : '');

/** Office server reachable only from this computer. Requests from other sites through the browser are refused. */
export function createOfficeServer(source, { configFile = defaultConfigFile, agentSettingsFile = defaultAgentSettingsFile, agentsRoot = projectRoot, channelsRoot = channelsDir, promptsDir, versions = createVersionStore(), news = () => ({}), refresh = refreshAll, phone = null } = {}) {
  // A single store (tests) becomes the lobby of a hub that is not written to disk.
  const hub = source instanceof OfficeHub ? source : new OfficeHub({ lobby: source });
  const prompts = createPromptLibrary({ dir: promptsDir, configFile });
  const withPhone = (calendar) => (phone ? { ...calendar, phone: phone.status() } : calendar);
  /** Who is calling: the office tools send these with every request. */
  const caller = (request, jobId) => {
    const platform = request.headers['x-office-platform'];
    return { jobId: typeof jobId === 'string' && jobId ? jobId : undefined, clientId: request.headers['x-office-client'] || null, platform: platforms.includes(platform) ? platform : null, clientName: text(request.headers['x-office-name'], 60) || null };
  };
  const folderField = (value) => {
    const absolute = versions.resolveFolder(value);
    return absolute ? { folder: path.relative(projectRoot, absolute).split(path.sep).join('/') } : {};
  };
  const settingsPlatform = (asked) => toPlatform(platforms.includes(asked) ? asked : readConfig(configFile).platform);
  let screens = 0;
  let refreshing = null;
  // The channels of this folder and the AI tool it is set up for, for the screen. Looked up again regularly and sent when changed.
  const place = () => ({ type: 'office', platform: toPlatform(readConfig(configFile).platform), channels: listChannels(channelsRoot), ...news() });
  let sentPlace = '';
  const sendPlace = () => {
    const current = place();
    const text = JSON.stringify(current);
    if (text !== sentPlace) { sentPlace = text; hub.broadcast(current); }
  };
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
        // Closing the office from one chat must not cut off the work of another.
        const running = hub.active().filter((job) => hub.connected(job));
        if (running.length > 1 && url.searchParams.get('force') !== '1') {
          return send(response, 409, { error: 'busy', jobs: running.map((job) => ({ title: hub.title(job), platform: job.platform })) }, origin);
        }
        send(response, 200, { ok: true }, origin);
        setTimeout(() => process.exit(0), 100);
        return;
      }
      if (request.method === 'GET' && url.pathname === '/config') return send(response, 200, readConfig(configFile), origin);
      if (request.method === 'POST' && url.pathname === '/config') {
        const { language, providers, platform } = await readJson(request);
        const saved = updateConfig({ language, providers, platform }, configFile);
        sendPlace();
        return send(response, 200, saved, origin);
      }
      if (request.method === 'GET' && url.pathname === '/agents/settings') return send(response, 200, readAgentSettings(agentSettingsFile, settingsPlatform(url.searchParams.get('platform') ?? request.headers['x-office-platform'])), origin);
      const agentMatch = url.pathname.match(/^\/agents\/([A-Za-z]+)\/settings$/);
      if (agentMatch && request.method === 'POST') {
        const config = readConfig(configFile);
        const platform = settingsPlatform(url.searchParams.get('platform'));
        const saved = updateAgentSettings(agentMatch[1], await readJson(request), agentSettingsFile, platform);
        // Google tools read the model from the agent's file, so the choice is written there too (the file is made by the setup).
        if (saved) applyModelToAgentFile(agentsRoot, platform, agentMatch[1], saved.model === 'inherit' ? saved.defaultModel : saved.model, config.codexModels);
        return saved ? send(response, 200, saved, origin) : send(response, 404, { error: 'Unknown agent' }, origin);
      }
      if (request.method === 'GET' && url.pathname === '/calendar') return send(response, 200, withPhone(readCalendar(channelsRoot)), origin);
      if (request.method === 'POST' && url.pathname === '/calendar/refresh') {
        // Two screens asking at once share one question to YouTube.
        refreshing ??= refresh({ root: channelsRoot }).finally(() => { refreshing = null; });
        const results = await refreshing;
        return send(response, 200, { results, calendar: withPhone(readCalendar(channelsRoot)) }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/calendar/mark') {
        const { id, status, url: link } = await readJson(request);
        const done = markVideo(channelsRoot, String(id ?? ''), { status: status ?? null, url: typeof link === 'string' ? link.trim() : null });
        return done ? send(response, 200, withPhone(readCalendar(channelsRoot)), origin) : send(response, 400, { error: 'This video cannot be marked' }, origin);
      }
      if (phone && url.pathname === '/phone' && request.method === 'GET') return send(response, 200, phone.details(), origin);
      if (phone && url.pathname === '/phone' && request.method === 'POST') {
        const { on, reminders, approvals, renew } = await readJson(request);
        const saved = await phone.change({ on, reminders, approvals, renew: renew === true });
        return saved ? send(response, 200, saved, origin) : send(response, 400, { error: 'These reminder times cannot be used' }, origin);
      }
      if (phone && url.pathname === '/phone/test' && request.method === 'POST') return send(response, 200, await phone.test(), origin);
      if (request.method === 'GET' && url.pathname === '/versions') {
        const folder = url.searchParams.get('folder') || hub.folder(hub.forCaller(caller(request, url.searchParams.get('jobId'))));
        const items = folder ? versions.list(folder).map(({ files, ...point }) => ({ ...point, fileCount: Object.keys(files).length })) : [];
        return send(response, 200, { folder, items }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/versions') {
        const { folder, label, jobId } = await readJson(request);
        const job = hub.forCaller(caller(request, jobId));
        const target = folder || hub.folder(job);
        const point = target ? await versions.save(target, { label: text(label, 80), jobTitle: hub.title(job), reason: 'manual' }) : null;
        return point ? send(response, 200, { id: point.id }, origin) : send(response, 404, { error: 'No job folder to save' }, origin);
      }
      const restoreMatch = url.pathname.match(/^\/versions\/([0-9]+-[0-9a-f]{6})\/restore$/);
      if (restoreMatch && request.method === 'POST') {
        const folder = versions.folderOf(restoreMatch[1]);
        const touched = [hub.lobby, ...hub.list()].filter((job) => job === hub.lobby || overlaps(hub.folder(job), folder));
        if (touched.some((job) => hub.agentWorking(job))) return send(response, 409, { error: 'An agent is still working; restore once it has finished' }, origin);
        const result = await versions.restore(restoreMatch[1]);
        if (!result) return send(response, 404, { error: 'Not found' }, origin);
        for (const job of touched) if (job !== hub.lobby || touched.length === 1) job.store.emit({ type: 'version.restored', label: result.restored.label, pointAt: result.restored.at });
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
      if (request.method === 'GET' && url.pathname === '/health') return send(response, 200, { ok: true, app: 'framecrew', root: projectRoot, version, webPort, screens }, origin);
      if (request.method === 'POST' && url.pathname === '/clients') {
        const body = await readJson(request);
        if (body.leaving) hub.bye(body.id); else hub.hello(body);
        return send(response, 200, { ok: true }, origin);
      }
      if (request.method === 'GET' && url.pathname === '/jobs') return send(response, 200, { jobs: hub.list().map((job) => ({ id: job.id, title: hub.title(job), folder: hub.folder(job), finished: hub.finished(job) })) }, origin);
      const jobMatch = url.pathname.match(/^\/jobs\/(job-[0-9a-f]{6})$/);
      if (jobMatch && request.method === 'DELETE') return hub.remove(jobMatch[1]) ? send(response, 200, { ok: true }, origin) : send(response, 404, { error: 'Not found' }, origin);
      if (request.method === 'GET' && url.pathname.startsWith('/media/')) {
        const headers = origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
        return serveMedia(request, response, url.pathname.slice('/media/'.length), headers);
      }
      if (request.method === 'GET' && url.pathname === '/events') return send(response, 200, hub.snapshot(), origin);

      if (request.method === 'POST' && url.pathname === '/hooks') {
        const body = await readJson(request);
        // The tool that sends the hooks is the one in use: the screen then shows its model names.
        const asked = url.searchParams.get('platform');
        const who = caller(request, body.jobId);
        const platform = who.platform ?? (platforms.includes(asked) ? asked : detectPlatform(body));
        const job = who.clientId ? hub.forCaller(who) : hub.forHook(body, platform);
        // The first tool that works here is taken as this office's tool; after that only the setup or the screen changes it.
        if (platform && !readConfig(configFile).platform) updateConfig({ platform }, configFile);
        const payloads = normalizeHook(body);
        for (const { onlyIfWorking, ...event } of payloads.flatMap((payload) => translateHook(payload, configLanguage(configFile)))) {
          if (!job || (onlyIfWorking && !job.store.isAgentWorking(event.agentId))) continue;
          job.store.emit(event);
        }
        return send(response, 200, {}, origin);
      }

      if (request.method === 'POST' && url.pathname === '/render-progress') {
        const body = await readJson(request);
        noteAlive(body);
        // The finished file is about to take the place of the one on the approval card.
        const folder = body.phase === 'finishing' ? versions.resolveFolder(body.folder) : null;
        if (folder) releaseMedia(folder);
        const { store } = hub.forFolder(body.folder);
        if (body.madeAt) {
          // A measured video that is newer than a failed render: it was finished some other way, so the bar must not go on saying it failed.
          const before = store.events.findLast((item) => item.type === 'render.progress');
          if (!['failed', 'stopped'].includes(before?.phase) || before.at > body.madeAt) return send(response, 200, {}, origin);
        }
        const event = normalizeRenderProgress(body);
        if (event) store.emit(event);
        return send(response, 200, {}, origin);
      }

      if (request.method === 'POST' && url.pathname === '/jobs/start') {
        const body = await readJson(request);
        const stages = Array.isArray(body.stages) ? body.stages.slice(0, 40).map((stage) => ({
          id: text(stage?.id, 60) || 'stage', label: text(stage?.label, 40) || 'Stage', kind: stage?.kind === 'approval' ? 'approval' : 'work',
        })) : [];
        const who = caller(request);
        if (who.clientId) hub.hello({ id: who.clientId, platform: who.platform, name: who.clientName });
        const job = hub.start({
          type: 'job.started', kind: text(body.kind, 40) || 'custom', title: text(body.title, 120) || 'New job', stages,
          ...(body.promptName ? { promptName: text(body.promptName, 120) } : {}),
          ...folderField(body.folder),
        }, who);
        return send(response, 200, { ok: true, jobId: job.id, others: hub.others(job) }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/jobs/stage') {
        const { stageId, folder, jobId } = await readJson(request);
        const job = hub.forCaller(caller(request, jobId));
        const id = text(stageId, 60);
        const named = folderField(folder);
        job.store.emit({ type: 'stage.entered', stageId: id, ...named });
        // A restore point before the stage's work starts, so the stage can be undone.
        const current = named.folder ?? hub.folder(job);
        let point = null;
        if (current) {
          point = await versions.save(current, { label: hub.stages(job).find((stage) => stage.id === id)?.label ?? id, stageId: id, jobTitle: hub.title(job) }).catch(() => null);
        }
        return send(response, 200, { ok: true, ...(point ? { restorePoint: point.id } : {}), ...(named.folder ? { others: hub.others(job) } : {}) }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/jobs/rename') {
        const { title, folder, jobId } = await readJson(request);
        const job = hub.forCaller(caller(request, jobId));
        job.store.emit({ type: 'job.renamed', title: text(title, 120), ...folderField(folder) });
        return send(response, 200, { ok: true, others: hub.others(job) }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/jobs/finish') {
        const { jobId } = await readJson(request);
        const job = hub.forCaller(caller(request, jobId));
        const folder = hub.folder(job);
        job.store.emit({ type: 'job.finished' });
        // How long each stage and agent took, kept with the job's folder so slow steps can be found later.
        const report = jobTimings(job.store.events);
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
        const { agentId, phase, text: note, folder } = await readJson(request);
        if (!agentIds.has(agentId)) return send(response, 400, { error: 'Unknown agent' }, origin);
        const line = text(note, 280);
        const { store } = hub.forFolder(folder);
        if (phase === 'start') store.emit({ type: 'agent.started', agentId, task: line });
        else if (phase === 'finish') store.emit({ type: 'agent.finished', agentId, output: line });
        else store.emit({ type: 'agent.progressed', agentId, text: line });
        return send(response, 200, { ok: true }, origin);
      }
      if (request.method === 'POST' && url.pathname === '/notes') {
        const { agentId, text: note, jobId } = await readJson(request);
        if (!agentIds.has(agentId)) return send(response, 400, { error: 'Bilinmeyen ajan' }, origin);
        hub.forCaller(caller(request, jobId)).store.emit({ type: 'agent.progressed', agentId, text: text(note, 280) });
        return send(response, 200, { ok: true }, origin);
      }

      if (request.method === 'POST' && url.pathname === '/approvals') {
        const body = await readJson(request);
        const options = Array.isArray(body.options) ? body.options.slice(0, 8).map((option, index) => ({
          id: text(option?.id, 60) || `option-${index + 1}`, title: text(option?.title, 160), reason: text(option?.reason, 400),
        })) : undefined;
        const requested = Array.isArray(body.media) ? body.media.slice(0, 12) : [];
        const media = requested.map((file) => toMediaPath(file)).filter(Boolean);
        const approval = hub.forCaller(caller(request, body.jobId)).store.requestApproval({
          stageId: text(body.stageId, 60), kind: text(body.kind, 30) || 'plan', title: text(body.title, 160) || 'Your approval is needed', body: text(body.body, 200_000), options, media,
        });
        return send(response, 200, { id: approval.id, media, missingMedia: requested.length - media.length }, origin);
      }
      if (request.method === 'GET' && url.pathname === '/approvals/pending') {
        return send(response, 200, { approvals: hub.forCaller(caller(request, url.searchParams.get('jobId'))).store.pendingApprovals().map(({ id, title, kind }) => ({ id, title, kind })) }, origin);
      }
      if (request.method === 'GET' && url.pathname === '/approvals/latest') {
        return send(response, 200, { id: [...hub.forCaller(caller(request, url.searchParams.get('jobId'))).store.approvals.keys()].at(-1) ?? null }, origin);
      }
      if (request.method === 'GET' && url.pathname === '/approvals/unheard') {
        // What was decided on the screen while the chat was not asking. Told once.
        const { store } = hub.forCaller(caller(request, url.searchParams.get('jobId')));
        const items = store.unheard();
        for (const { approval } of items) store.markHeard(approval.id);
        return send(response, 200, { items }, origin);
      }
      const waitMatch = url.pathname.match(/^\/approvals\/([\w-]+)\/wait$/);
      if (request.method === 'GET' && waitMatch) {
        const timeout = Math.min(Number(url.searchParams.get('timeout') ?? 45_000) || 45_000, 55_000);
        const { store } = hub.withApproval(waitMatch[1]) ?? hub.lobby;
        const left = new AbortController();
        response.on('close', () => { if (!response.writableEnded) left.abort(); });
        const result = await store.waitForDecision(waitMatch[1], timeout, left.signal);
        if (left.signal.aborted) return;
        store.markHeard(waitMatch[1]);
        return send(response, 200, result, origin);
      }
      const decideMatch = url.pathname.match(/^\/approvals\/([\w-]+)\/decision$/);
      if (request.method === 'POST' && decideMatch) {
        const decided = (hub.withApproval(decideMatch[1]) ?? hub.lobby).store.decide(decideMatch[1], await readJson(request), { inChat: Boolean(request.headers['x-office-client']) });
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
      screens += 1;
      hub.sweepProgress();
      client.send(JSON.stringify({ ...hub.snapshot(), ...place(), type: 'snapshot' }));
      const unsubscribe = hub.subscribe((message) => client.send(JSON.stringify(message)));
      client.on('close', () => { screens -= 1; unsubscribe(); });
    });
  });
  const sweeper = setInterval(() => {
    hub.sweep();
    hub.sweepHearing();
    if (screens) hub.sweepProgress();
    for (const body of quietRenders()) { const event = normalizeRenderProgress(body); if (event) hub.forFolder(body.folder).store.emit(event); }
    if (screens) sendPlace();
  }, 5_000);
  sweeper.unref();
  server.on('close', () => clearInterval(sweeper));
  return server;
}
