// What the office screen says about the work in hand: how many pictures or recordings are ready, and when it should be done.
// Two sources: the files that appear in the video folder, else how long the same work took before. Without either there is no guess.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { shotsOf } from '../../render/shots.mjs';
import { videoFolders } from './videoFolders.js';

const keep = 400;
const shortest = 5; // seconds; anything quicker was not real work
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const madeAt = (file) => { try { const info = statSync(file); return info.isFile() && info.size ? info.mtimeMs : null; } catch { return null; } };
const median = (values) => { const sorted = [...values].sort((a, b) => a - b); const half = sorted.length >> 1; return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2; };

/** Finished pieces of work in a job's events: { key, stageId, seconds }. A stage counts as `stage:<id>`, approvals don't count: that is the user's time. */
export function durationsOf(events) {
  const kinds = new Map((events.find((event) => event.type === 'job.started')?.stages ?? []).map((stage) => [stage.id, stage.kind]));
  const found = [];
  const open = new Map();
  let stage = null;
  const add = (key, stageId, from, to) => { const seconds = Math.round((to - from) / 1000); if (seconds >= shortest) found.push({ key, stageId, seconds }); };
  for (const event of events) {
    if (event.type === 'agent.started') open.set(event.agentId, { at: event.at, stageId: stage?.id ?? null });
    if (event.type === 'agent.finished' && open.has(event.agentId)) { const { at, stageId } = open.get(event.agentId); add(event.agentId, stageId, at, event.at); }
    if (event.type === 'agent.finished' || event.type === 'agent.failed') open.delete(event.agentId);
    if (event.type === 'stage.entered' || event.type === 'job.finished') {
      if (stage && kinds.get(stage.id) !== 'approval' && stage.id !== event.stageId) add(`stage:${stage.id}`, stage.id, stage.at, event.at);
      if (event.type === 'job.finished') stage = null;
      else if (stage?.id !== event.stageId) stage = { id: event.stageId, at: event.at };
    }
  }
  return found;
}

/** How long work took so far in this office, kept in one small file. */
export class WorkHistory {
  constructor(file = null) {
    this.file = file;
    const saved = file ? readJson(file) : null;
    this.fresh = !Array.isArray(saved);
    this.entries = this.fresh ? [] : saved;
  }

  add(entries) {
    if (!entries.length) return;
    this.entries = [...this.entries, ...entries].slice(-keep);
    if (this.file) try { writeFileSync(this.file, JSON.stringify(this.entries)); } catch { /* only an estimate */ }
  }

  /** An office that worked before it kept this file: its jobs on screen and the reports of finished jobs. */
  seed(jobs, channelsRoot) {
    if (!this.fresh) return;
    const reports = [];
    for (const channel of existsSync(channelsRoot) ? readdirSync(channelsRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()) : []) {
      const dir = path.join(channelsRoot, channel.name);
      for (const folder of [dir, ...videoFolders(dir).map((video) => video.dir)]) for (const report of [readJson(path.join(folder, 'timings.json')) ?? []].flat()) {
        for (const { id, runs, seconds } of report.agents ?? []) if (runs && seconds / runs >= shortest) reports.push({ key: id, stageId: null, seconds: Math.round(seconds / runs) });
        for (const { id, kind, seconds } of report.stages ?? []) if (kind !== 'approval' && seconds >= shortest) reports.push({ key: `stage:${id}`, stageId: id, seconds });
      }
    }
    this.add([...reports, ...jobs.flatMap(durationsOf)]);
  }

  /** The usual length: the middle of the last ten, of the same stage if there are any. */
  typical(key, stageId) {
    const same = this.entries.filter((entry) => entry.key === key);
    const here = same.filter((entry) => entry.stageId === stageId);
    const last = (here.length ? here : same).slice(-10).map(({ seconds }) => seconds);
    return last.length ? median(last) : null;
  }
}

/** Files this agent has to deliver, or null when they cannot be counted. */
function expected(agentId, folder) {
  if (!['visualDirector', 'voiceArtist'].includes(agentId)) return null;
  const scenes = readJson(path.join(folder, 'scenes.json'))?.scenes;
  if (!Array.isArray(scenes) || !scenes.length) return null;
  if (agentId === 'visualDirector') {
    const files = [...new Set(scenes.flatMap((scene) => shotsOf(scene).map((shot) => String(shot.visual))))].map((file) => path.resolve(folder, file));
    return files.length ? { unit: 'visuals', made: files.map(madeAt) } : null;
  }
  const dir = path.join(folder, 'audio');
  const recordings = existsSync(dir) ? readdirSync(dir).filter((name) => /\.(mp3|wav|m4a|ogg)$/i.test(name)) : [];
  const names = scenes.map((scene, index) => {
    if (scene.audio) return path.resolve(folder, scene.audio);
    const number = Number(scene.id ?? index + 1);
    const name = recordings.find((file) => Number(path.parse(file).name) === number);
    return name ? path.join(dir, name) : '';
  });
  return { unit: 'recordings', made: names.map((file) => (file ? madeAt(file) : null)) };
}

/** Counts what appeared since the agent started; pieces that were there before are not its work. */
export function countFiles({ unit, made }, startedAt) {
  const before = made.filter((at) => at !== null && at < startedAt).length;
  const fresh = made.filter((at) => at !== null && at >= startedAt).sort((a, b) => a - b);
  const total = made.length - before;
  if (!total) return null;
  const progress = { unit, done: fresh.length, total };
  if (fresh.length >= 2 && fresh.length < total) {
    const pace = (fresh.at(-1) - fresh[0]) / (fresh.length - 1);
    if (pace > 0) progress.endsAt = Math.round(fresh.at(-1) + pace * (total - fresh.length));
  }
  return progress;
}

/** What is known about each piece of work of a job right now: { <agentId or stage:id>: { endsAt?, unit?, done?, total? } }. */
export function progressOf(events, folder, history) {
  const running = new Map();
  let stage = null;
  for (const event of events) {
    if (event.type === 'agent.started') running.set(event.agentId, { at: event.at, stageId: stage?.id ?? null });
    if (event.type === 'agent.finished' || event.type === 'agent.failed') running.delete(event.agentId);
    if (event.type === 'stage.entered' && stage?.id !== event.stageId) stage = { id: event.stageId, at: event.at };
    if (event.type === 'job.finished') return {};
  }
  const result = {};
  const usual = (key, stageId, at) => { const seconds = history.typical(key, stageId); return seconds ? { endsAt: at + Math.round(seconds * 1000) } : {}; };
  for (const [agentId, { at, stageId }] of running) {
    const files = folder ? expected(agentId, folder) : null;
    result[agentId] = { ...usual(agentId, stageId, at), ...(files ? countFiles(files, at) : {}) };
  }
  if (stage) result[`stage:${stage.id}`] = usual(`stage:${stage.id}`, stage.id, stage.at);
  return result;
}
