import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';
import { isVideoFolder, platformFolders } from './videoFolders.js';

/**
 * Restore points for a job folder under workspace/channels.
 * Each point lists every file with its content hash; contents are stored once in objects/, so
 * unchanged videos and images take no extra space. Restoring first saves the current state,
 * so a restore can itself be undone, and files that did not exist at the point are moved aside, never deleted.
 * Finished renders are left out: they are by far the largest files and `npm run render` makes them again without credits.
 */
const HUGE = 200 * 1024 * 1024;
const isRender = (name, size) => size > HUGE || /(^|\/)output\/video[^/]*\.mp4$/i.test(name);
const DAY = 86_400_000;

export function createVersionStore({
  channelsDir = path.join(projectRoot, 'workspace', 'channels'),
  dir = path.join(projectRoot, 'workspace', '.versions'),
  now = () => Date.now(),
} = {}) {
  const objects = path.join(dir, 'objects');
  const points = path.join(dir, 'points');
  const cacheFile = path.join(dir, 'hash-cache.json');
  let cache = null;

  const loadCache = () => {
    if (cache) return cache;
    try { cache = JSON.parse(readFileSync(cacheFile, 'utf8')); } catch { cache = {}; }
    return cache;
  };

  /** Returns the absolute folder for a path relative to the project or the channels folder; null if outside channels. */
  function resolveFolder(folder) {
    if (typeof folder !== 'string' || !folder.trim()) return null;
    const cleaned = folder.trim().replace(/\\/g, '/');
    const candidates = [path.resolve(projectRoot, cleaned), path.resolve(channelsDir, cleaned)];
    if (path.isAbsolute(cleaned)) candidates.unshift(path.resolve(cleaned));
    const found = candidates.find((candidate) => candidate.startsWith(channelsDir + path.sep) && existsSync(candidate) && statSync(candidate).isDirectory());
    return found ?? null;
  }

  const relativeFolder = (absolute) => path.relative(channelsDir, absolute).split(path.sep).join('/');

  /** What already happened on Instagram cannot be undone by going back, and forgetting it could post it twice. */
  const outside = ['autopost.json', 'posting.json', 'posted.json'];
  /** The Shorts in a long video's folder are videos of their own with their own points: going back in the long video leaves them alone. */
  function walk(root) {
    const own = isVideoFolder(relativeFolder(root));
    const files = [];
    const visit = (current) => {
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || (own && current === root && entry.isDirectory() && platformFolders.includes(entry.name))) continue;
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) visit(full);
        else if (entry.isFile() && !outside.includes(entry.name) && !isRender(path.relative(channelsDir, full).split(path.sep).join('/'), statSync(full).size)) files.push(full);
      }
    };
    visit(root);
    return files;
  }

  async function hashFile(file) {
    const { size, mtimeMs } = statSync(file);
    const key = `${file}|${size}|${mtimeMs}`;
    const known = loadCache()[key];
    if (known) return { hash: known, size };
    const hash = createHash('sha256');
    await new Promise((resolve, reject) => {
      createReadStream(file).on('data', (chunk) => hash.update(chunk)).on('end', resolve).on('error', reject);
    });
    const digest = hash.digest('hex');
    loadCache()[key] = digest;
    return { hash: digest, size };
  }

  // One after the other, so that cleaning never removes what a point being saved is about to name.
  let turn = Promise.resolve();
  const inTurn = (work) => { const next = turn.then(work); turn = next.catch(() => {}); return next; };

  async function savePoint(folder, { label = '', stageId = null, jobTitle = null, reason = 'stage' } = {}) {
    const root = resolveFolder(folder);
    if (!root) return null;
    mkdirSync(objects, { recursive: true });
    mkdirSync(points, { recursive: true });
    const files = {};
    for (const file of walk(root)) {
      const { hash, size } = await hashFile(file);
      const object = path.join(objects, hash);
      if (!existsSync(object)) copyFileSync(file, object);
      files[path.relative(root, file).split(path.sep).join('/')] = { hash, size };
    }
    writeFileSync(cacheFile, JSON.stringify(cache ?? {}));
    const previous = list(folder)[0];
    if (previous && reason === 'stage' && sameFiles(previous.files, files) && previous.stageId === stageId) return previous;
    const point = { id: `${now()}-${randomUUID().slice(0, 6)}`, at: now(), folder: relativeFolder(root), label, stageId, jobTitle, reason, files };
    writeFileSync(path.join(points, `${point.id}.json`), JSON.stringify(point));
    return point;
  }

  const sameFiles = (a, b) => {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => b[key]?.hash === a[key].hash);
  };

  function readPoint(id) {
    if (typeof id !== 'string' || !/^[0-9]+-[0-9a-f]{6}$/.test(id)) return null;
    try { return JSON.parse(readFileSync(path.join(points, `${id}.json`), 'utf8')); } catch { return null; }
  }

  /** Newest first. With a folder, only that folder's points. */
  function list(folder = null) {
    if (!existsSync(points)) return [];
    const only = folder ? resolveFolder(folder) : null;
    if (folder && !only) return [];
    return readdirSync(points).filter((name) => name.endsWith('.json'))
      .map((name) => readPoint(name.slice(0, -5))).filter(Boolean)
      .filter((point) => !only || point.folder === relativeFolder(only))
      .sort((a, b) => b.at - a.at);
  }

  /** Removes renders kept by older versions, points older than `days` (the newest of every folder stays) and contents no point names. Returns the bytes freed. */
  function cleanUp({ days = 30 } = {}) {
    if (!existsSync(points) || !existsSync(objects)) return 0;
    const names = readdirSync(points).filter((name) => name.endsWith('.json'));
    const all = names.map((name) => readPoint(name.slice(0, -5)));
    // A point that cannot be read could still need its contents: then nothing is removed.
    if (all.some((point) => !point?.files)) return 0;
    const seen = new Set();
    const used = new Set();
    for (const point of all.sort((a, b) => b.at - a.at)) {
      const file = path.join(points, `${point.id}.json`);
      const newest = !seen.has(point.folder);
      seen.add(point.folder);
      if (!newest && point.at < now() - days * DAY) { rmSync(file); continue; }
      const kept = Object.entries(point.files).filter(([name, { size }]) => !isRender(`${point.folder}/${name}`, size));
      if (kept.length < Object.keys(point.files).length) writeFileSync(file, JSON.stringify({ ...point, files: Object.fromEntries(kept) }));
      for (const [, { hash }] of kept) used.add(hash);
    }
    let freed = 0;
    for (const name of readdirSync(objects)) {
      if (used.has(name) || !/^[0-9a-f]{64}$/.test(name)) continue;
      const file = path.join(objects, name);
      try { const { size } = statSync(file); rmSync(file); freed += size; } catch { /* in use: next time */ }
    }
    return freed;
  }

  async function restorePoint(id) {
    const point = readPoint(id);
    if (!point) return null;
    const root = path.join(channelsDir, point.folder);
    if (!root.startsWith(channelsDir + path.sep)) return null;
    mkdirSync(root, { recursive: true });
    const backup = await savePoint(point.folder, { label: point.label, stageId: point.stageId, jobTitle: point.jobTitle, reason: 'beforeRestore' });
    const aside = path.join(dir, 'moved-aside', String(now()));
    for (const file of walk(root)) {
      const name = path.relative(root, file).split(path.sep).join('/');
      if (point.files[name]) continue;
      const target = path.join(aside, point.folder, name);
      mkdirSync(path.dirname(target), { recursive: true });
      renameSync(file, target);
    }
    for (const [name, { hash }] of Object.entries(point.files)) {
      const target = path.resolve(root, name);
      if (!target.startsWith(root + path.sep) || outside.includes(path.basename(name))) continue;
      if (backup?.files[name]?.hash === hash || !existsSync(path.join(objects, hash))) continue;
      mkdirSync(path.dirname(target), { recursive: true });
      copyFileSync(path.join(objects, hash), target);
    }
    cache = null;
    return { restored: point, backup };
  }

  return { save: (...args) => inTurn(() => savePoint(...args)), restore: (id) => inTurn(() => restorePoint(id)), clean: (options) => inTurn(() => cleanUp(options)), list, resolveFolder, folderOf: (id) => readPoint(id)?.folder ?? null };
}
