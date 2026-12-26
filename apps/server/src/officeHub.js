import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';
import { OfficeStore } from './officeStore.js';
import { platformIds } from './platforms.js';
import { noteAlive, working } from './renderProgress.js';
import { WorkHistory, durationsOf, progressOf } from './workProgress.js';
import { isVideoFolder, platformFolders } from './videoFolders.js';

const keepFinished = 6;
const staleAfter = 3 * 24 * 60 * 60 * 1000;
const clientTtl = 45_000;
export const lobbyId = 'lobby';

const cleanFolder = (folder) => (typeof folder === 'string' ? folder.replace(/\\/g, '/').replace(/^.*workspace\/channels\//, '').replace(/\/+$/, '') : '');
const inside = (child, parent) => child.startsWith(`${parent}/`);
/** A Short lies in the folder of its long video, but it is a video of its own. */
const ownVideo = (child, parent) => isVideoFolder(parent) && platformFolders.includes(child.slice(parent.length + 1).split('/')[0]);
/** Same folder, or one inside the other. */
export const overlaps = (a, b) => {
  const [one, two] = [cleanFolder(a), cleanFolder(b)];
  return Boolean(one && two) && (one === two || (inside(one, two) && !ownVideo(one, two)) || (inside(two, one) && !ownVideo(two, one)));
};
/**
 * Approvals that the job has left behind. The chat should close a card when the user decides there, but it can forget to;
 * a job that enters another stage, asks something new, starts an agent or a render has its answer.
 */
export function leftBehind(event, pending, stages, listening = () => false) {
  const kindOf = (id) => stages.find((stage) => stage.id === id)?.kind;
  switch (event.type) {
    case 'job.finished': return pending;
    case 'approval.requested': return pending.filter((approval) => approval.id !== event.approval.id);
    // An approval asked just before its own stage was entered stays.
    case 'stage.entered': return pending.filter((approval) => approval.stageId !== event.stageId && !(kindOf(event.stageId) === 'approval' && kindOf(approval.stageId) !== 'approval'));
    case 'agent.started': return pending.filter((approval) => !listening(approval.id));
    case 'render.progress': return event.percent === 0 && ['bundle', 'frames'].includes(event.phase) ? pending.filter((approval) => !listening(approval.id)) : [];
    default: return [];
  }
}
export const channelOf = (folder) => cleanFolder(folder).split('/')[0] || null;

/**
 * All jobs of the office. Every job has its own event log and approvals, so jobs given from Claude, Antigravity
 * or several chats at once run side by side. What belongs to no job goes to the lobby.
 */
export class OfficeHub {
  constructor({ dataDir = null, now = () => Date.now(), lobby = null } = {}) {
    this.now = now;
    this.dir = dataDir ? path.join(dataDir, 'jobs') : null;
    this.jobs = new Map();
    this.clients = new Map();
    this.sessions = new Map();
    this.pendingSessions = [];
    this.listeners = new Set();
    this.history = new WorkHistory(dataDir ? path.join(dataDir, 'durations.json') : null);
    if (this.dir) {
      mkdirSync(this.dir, { recursive: true });
      this.adoptOldJob(path.join(dataDir, 'current-job.jsonl'));
      this.load();
      this.history.seed(this.list().map((job) => job.store.events), path.join(projectRoot, 'workspace', 'channels'));
    }
    this.lobby = { id: lobbyId, store: lobby ?? new OfficeStore({ now }), platform: null, clientId: null };
    this.watch(this.lobby);
  }

  /** Up to 1.10 the office kept one job in one file. */
  adoptOldJob(file) {
    if (!existsSync(file)) return;
    const id = `job-${randomUUID().slice(0, 6)}`;
    if (readFileSync(file, 'utf8').includes('"job.started"')) {
      renameSync(file, path.join(this.dir, `${id}.jsonl`));
      writeFileSync(path.join(this.dir, `${id}.json`), JSON.stringify({ id, platform: null, startedAt: this.now() }));
    } else rmSync(file, { force: true });
  }

  load() {
    for (const name of readdirSync(this.dir).filter((entry) => entry.endsWith('.json'))) {
      try {
        const { id, platform, clientName, startedAt } = JSON.parse(readFileSync(path.join(this.dir, name), 'utf8'));
        const job = { id, platform, clientName, startedAt, clientId: null, store: new OfficeStore({ file: path.join(this.dir, `${id}.jsonl`), now: this.now }) };
        this.jobs.set(id, job);
        this.watch(job);
        // Cards left open by an older version, and a render that was running when the office closed.
        const events = [...job.store.events];
        for (const approval of job.store.pendingApprovals()) {
          const later = events.slice(events.findIndex((event) => event.type === 'approval.requested' && event.approval.id === approval.id) + 1);
          if (later.some((event) => leftBehind(event, [approval], this.stages(job)).length)) job.store.closeApproval(approval.id);
        }
        const render = events.findLast((event) => event.type === 'render.progress');
        if (render && working(render.phase)) noteAlive({ ...render, folder: path.join(projectRoot, this.folder(job) ?? ''), beat: true }, this.now());
        if (this.now() - (events.at(-1)?.at ?? startedAt) > staleAfter) this.remove(id);
      } catch { /* skip a broken file */ }
    }
    this.prune();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  broadcast(message) { for (const listener of this.listeners) listener(message); }

  watch(job) {
    job.store.subscribe((event) => {
      this.broadcast({ type: 'event', jobId: job.id, event });
      if (job.id !== lobbyId) for (const approval of leftBehind(event, job.store.pendingApprovals(), this.stages(job), (id) => job.store.isListening(id))) job.store.closeApproval(approval.id);
      // One more measured piece of work for the next estimate.
      if (['agent.finished', 'stage.entered', 'job.finished'].includes(event.type)) this.history.add(durationsOf(job.store.events).slice(durationsOf(job.store.events.slice(0, -1)).length));
      if (event.type.startsWith('agent.st') || event.type === 'stage.entered') this.sweepProgress(job);
      if (event.folder || event.type.startsWith('approval.')) this.broadcast({ type: 'job', job: this.info(job) });
    });
  }

  folder(job) { return [...job.store.events].reverse().find((event) => event.folder)?.folder ?? null; }
  finished(job) { return job.store.events.some((event) => event.type === 'job.finished'); }
  title(job) { return [...job.store.events].reverse().find((event) => event.type === 'job.renamed' || event.type === 'job.started')?.title ?? null; }
  stages(job) { return job.store.events.find((event) => event.type === 'job.started')?.stages ?? []; }
  agentWorking(job) { return [...new Set(job.store.events.map((event) => event.agentId).filter(Boolean))].some((id) => job.store.isAgentWorking(id)); }
  connected(job) { return Boolean(job.clientId && this.clients.has(job.clientId)); }

  info(job) {
    const folder = this.folder(job);
    return { id: job.id, platform: job.platform ?? null, clientName: job.clientName ?? null, folder, channel: channelOf(folder), startedAt: job.startedAt ?? 0, connected: this.connected(job), progress: job.progress ?? {}, ...this.hearing(job) };
  }

  /** Whether the chat waits for the open card, and whether it still has to hear a decision. */
  hearing(job) {
    const open = job.store.pendingApprovals().at(-1);
    return { silent: Boolean(open) && !job.store.isListening(open.id), unheard: job.store.unheard().some(({ approval }) => !job.store.isListening(approval.id)) };
  }

  /** A chat stops asking without saying so; the screen is told when that changes. */
  sweepHearing() {
    for (const job of this.jobs.values()) {
      const state = JSON.stringify(this.hearing(job));
      if (job.hearing !== undefined && job.hearing !== state) this.broadcast({ type: 'job', job: this.info(job) });
      job.hearing = state;
    }
  }

  /** How far the running work is; the screen is told when that changes. */
  sweepProgress(...only) {
    for (const job of only.length ? only : this.active()) {
      if (job.id === lobbyId) continue;
      const folder = this.folder(job);
      let progress = {};
      try { progress = progressOf(job.store.events, folder ? path.resolve(projectRoot, folder) : null, this.history); } catch { /* a file is being written: next time */ continue; }
      if (JSON.stringify(progress) === JSON.stringify(job.progress ?? {})) continue;
      job.progress = progress;
      this.broadcast({ type: 'job', job: this.info(job) });
    }
  }

  list() { return [...this.jobs.values()].sort((a, b) => a.startedAt - b.startedAt); }
  active() { return this.list().filter((job) => !this.finished(job)); }
  snapshot() {
    return { type: 'snapshot', jobs: this.list().map((job) => ({ ...this.info(job), events: job.store.events })), lobby: this.lobby.store.events, clients: this.clientList() };
  }

  start(event, { platform = null, clientName = null, clientId = null } = {}) {
    // The same work started again (or taken up after its chat was closed) takes the old one's place.
    for (const old of this.active()) {
      const sameWork = event.folder && this.folder(old) === event.folder && old.store.events[0]?.kind === event.kind;
      if (sameWork && old.platform === platform && (old.clientId === clientId || !this.connected(old))) this.remove(old.id);
    }
    const id = `job-${randomUUID().slice(0, 6)}`;
    const startedAt = this.now();
    if (this.dir) writeFileSync(path.join(this.dir, `${id}.json`), JSON.stringify({ id, platform, clientName, startedAt }));
    const job = { id, platform, clientName, clientId, startedAt, store: new OfficeStore({ file: this.dir ? path.join(this.dir, `${id}.jsonl`) : null, now: this.now }) };
    this.jobs.set(id, job);
    this.watch(job);
    this.broadcast({ type: 'job', job: this.info(job) });
    job.store.emit(event);
    const pending = this.pendingSessions.findIndex((entry) => entry.title === event.title && entry.platform === platform && this.now() - entry.at < 120_000);
    if (pending >= 0) this.sessions.set(this.pendingSessions.splice(pending, 1)[0].session, id);
    this.prune();
    return job;
  }

  /** Takes a job off the screen. Its files in the channel folder are not touched. */
  remove(id) {
    const job = this.jobs.get(id);
    if (!job) return false;
    job.store.close();
    this.jobs.delete(id);
    for (const [session, jobId] of this.sessions) if (jobId === id) this.sessions.delete(session);
    if (this.dir) for (const end of ['.json', '.jsonl']) rmSync(path.join(this.dir, `${id}${end}`), { force: true });
    this.broadcast({ type: 'closed', jobId: id });
    return true;
  }

  prune() {
    for (const job of this.list().filter((item) => this.finished(item)).slice(0, -keepFinished)) this.remove(job.id);
  }

  /** The office tools of each chat say hello every few seconds; this is how the screen knows who is connected. */
  hello({ id, platform, name }) {
    if (typeof id !== 'string' || !id) return;
    const known = this.clients.has(id);
    this.clients.set(id, { id, platform: platformIds.includes(platform) ? platform : null, name: String(name ?? '').slice(0, 60), seen: this.now() });
    if (!known) this.clientsChanged();
  }

  bye(id) { if (this.clients.delete(id)) this.clientsChanged(); }

  sweep() {
    const gone = [...this.clients.values()].filter((client) => this.now() - client.seen > clientTtl);
    for (const client of gone) this.clients.delete(client.id);
    if (gone.length) this.clientsChanged();
  }

  clientsChanged() {
    this.broadcast({ type: 'clients', clients: this.clientList() });
    for (const job of this.jobs.values()) this.broadcast({ type: 'job', job: this.info(job) });
  }

  clientList() { return [...this.clients.values()].map(({ id, platform, name }) => ({ id, platform, name })); }

  /**
   * The job a call from an office tool is about: the job it names, else the only one that can be the caller's.
   * Never guesses between two: throws so the agent names the job. No job at all: the lobby.
   */
  forCaller({ jobId, clientId = null, platform = null } = {}) {
    if (jobId) {
      const job = this.jobs.get(jobId);
      if (!job) throw Object.assign(new Error(`Job ${jobId} is not on the office screen. ${this.describeActive()}`), { status: 404 });
      if (clientId && job.clientId !== clientId && (!job.platform || job.platform === platform)) {
        job.clientId = clientId;
        this.broadcast({ type: 'job', job: this.info(job) });
      }
      return job;
    }
    const active = this.active();
    const own = clientId ? active.filter((job) => job.clientId === clientId) : [];
    const candidates = own.length ? own : active.filter((job) => (!platform || !job.platform || job.platform === platform) && !(clientId && this.connected(job)));
    if (candidates.length > 1) throw Object.assign(new Error(`Several jobs are running; pass the jobId of yours. ${this.describeActive()}`), { status: 409 });
    if (candidates[0]) {
      if (clientId) candidates[0].clientId = clientId;
      return candidates[0];
    }
    return this.lobby;
  }

  describeActive() {
    return this.active().map((job) => `${job.id}: "${this.title(job)}"${job.platform ? ` (${job.platform})` : ''}`).join('; ') || 'No job is running.';
  }

  /** The job a command (render, upload) works for, found by its video folder. */
  forFolder(folder) {
    const matching = this.list().filter((job) => overlaps(this.folder(job), folder) || (this.folder(job) && inside(cleanFolder(folder), cleanFolder(this.folder(job)))))
      .sort((a, b) => Number(this.finished(a)) - Number(this.finished(b)) || cleanFolder(this.folder(b)).length - cleanFolder(this.folder(a)).length || b.startedAt - a.startedAt);
    if (matching[0]) return matching[0];
    const active = this.active();
    return active.length === 1 && !this.folder(active[0]) ? active[0] : this.lobby;
  }

  /** The job a hook is about: by its chat, else by the folder named in the brief, else the tool's only job. */
  forHook(payload, platform) {
    const session = payload?.session_id ?? payload?.sessionId ?? payload?.conversationId ?? payload?.conversation_id ?? null;
    const tool = String(payload?.tool_name ?? '');
    const input = payload?.tool_input ?? payload?.toolCall?.args ?? {};
    if (session && /office_/.test(tool)) {
      if (/office_start_job$/.test(tool)) {
        this.pendingSessions = [...this.pendingSessions, { session, platform, title: String(input.title ?? '').slice(0, 120), at: this.now() }].slice(-20);
      } else if (this.jobs.has(input.jobId)) this.sessions.set(session, input.jobId);
    }
    const linked = session ? this.jobs.get(this.sessions.get(session)) : null;
    if (linked) return linked;
    const active = this.active().filter((job) => !platform || !job.platform || job.platform === platform);
    const text = JSON.stringify(input).replace(/\\+/g, '/');
    const named = active.map((job) => ({ job, folder: cleanFolder(this.folder(job)) })).filter(({ folder }) => folder && text.includes(`${folder}`))
      .sort((a, b) => b.folder.length - a.folder.length);
    if (named.length && named[0].folder !== named[1]?.folder) {
      if (session) this.sessions.set(session, named[0].job.id);
      return named[0].job;
    }
    if (active.length === 1) return active[0];
    // Two jobs of the same tool and nothing that tells them apart: better not shown than shown on the wrong job.
    if (active.length > 1) return null;
    return this.list().filter((job) => !platform || job.platform === platform).at(-1) ?? this.lobby;
  }

  /** Other running jobs, for the warning a new job gets. */
  others(job) {
    const folder = this.folder(job);
    return this.active().filter((other) => other !== job).map((other) => ({
      id: other.id, title: this.title(other), platform: other.platform, folder: this.folder(other),
      sameChannel: Boolean(folder) && channelOf(folder) === channelOf(this.folder(other)),
      sameFolder: Boolean(folder) && cleanFolder(folder) === cleanFolder(this.folder(other)),
    }));
  }

  /** Finds the job an approval belongs to. */
  withApproval(id) { return [this.lobby, ...this.jobs.values()].find((job) => job.store.approvals.has(id)) ?? null; }
}
