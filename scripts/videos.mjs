// The video folders of the channels: videos/<video> (long), videos/shorts/, videos/instagram/ and videos/tiktok/.
//   npm run videos -- list  ["<channel folder>"]                    every video and where it is
//   npm run videos -- tidy  ["<channel folder>"] [--dry]            moves Shorts that lie directly under videos/ into videos/shorts/ (--dry: only shows it)
//   npm run videos -- share "<video folder>" instagram,tiktok       puts a finished vertical video with its text into the folder of each platform
//   npm run videos -- posted "<video folder>" [--url <link>]        notes that an Instagram or TikTok video was posted
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPorts } from '../apps/server/src/ports.js';
import { videoFolders } from '../apps/server/src/videoFolders.js';
import { msg } from './lang.mjs';
import { notesFolder } from './notes.mjs';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return fallback; } };
const writeJson = (file, value, space = 2) => writeFileSync(file, `${JSON.stringify(value, null, space)}\n`);
const channelDirs = (root) => { const base = path.join(root, 'workspace', 'channels'); return existsSync(base) ? readdirSync(base, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => path.join(base, entry.name)) : []; };

/** Moves the Shorts of a channel into videos/shorts/ and everything that knows them by their place. `busy(folder)` says a job works in it. */
export function tidyChannel(root, channelDir, { dry = false, busy = () => false } = {}) {
  const slug = path.basename(channelDir);
  const moved = [];
  const left = [];
  for (const { name, dir, kind } of videoFolders(channelDir)) {
    if (kind !== 'shorts' || name.includes('/')) continue;
    const target = path.join(channelDir, 'videos', 'shorts', name);
    if (busy(`${slug}/videos/${name}`)) { left.push({ name, why: 'busy' }); continue; }
    if (existsSync(target)) { left.push({ name, why: 'exists' }); continue; }
    if (!dry) {
      mkdirSync(path.dirname(target), { recursive: true });
      try { renameSync(dir, target); } catch (error) { left.push({ name, why: error.code ?? error.message }); continue; }
    }
    moved.push(name);
  }
  if (dry || !moved.length) return { moved, left };

  const planFile = path.join(channelDir, 'planned.json');
  const plan = readJson(planFile, null);
  if (Array.isArray(plan) && plan.some((entry) => moved.includes(entry?.video))) writeJson(planFile, plan.map((entry) => (moved.includes(entry?.video) ? { ...entry, video: `shorts/${entry.video}` } : entry)));

  const points = path.join(root, 'workspace', '.versions', 'points');
  for (const file of existsSync(points) ? readdirSync(points).filter((name) => name.endsWith('.json')) : []) {
    const point = readJson(path.join(points, file), null);
    const name = moved.find((item) => point?.folder === `${slug}/videos/${item}`);
    if (name) writeFileSync(path.join(points, file), JSON.stringify({ ...point, folder: `${slug}/videos/shorts/${name}` }));
  }

  // The notes in the Obsidian vault move along; otherwise they would stay behind as a second copy.
  const vault = notesFolder(root);
  const stateFile = path.join(root, 'workspace', '.office', 'notes-sync.json');
  const state = readJson(stateFile, null);
  for (const name of vault ? moved : []) {
    const from = path.join(vault, slug, 'videos', name);
    const to = path.join(vault, slug, 'videos', 'shorts', name);
    if (!existsSync(from) || existsSync(to)) continue;
    mkdirSync(path.dirname(to), { recursive: true });
    try { renameSync(from, to); } catch { left.push({ name, why: 'vault' }); continue; }
    const prefix = `${slug}/videos/${name}/`;
    for (const key of Object.keys(state ?? {})) if (key.startsWith(prefix)) { state[`${slug}/videos/shorts/${name}/${key.slice(prefix.length)}`] = state[key]; delete state[key]; }
  }
  if (vault && state) writeJson(stateFile, state);
  return { moved, left };
}

/** One vertical video, a folder per platform: the finished file, its cover and that platform's own text. */
export function shareVideo(videoDir, platforms) {
  const channelDir = path.resolve(videoDir).split(`${path.sep}videos${path.sep}`)[0];
  const video = path.join(videoDir, 'output', 'video.mp4');
  if (!existsSync(video)) throw new Error(msg('output/video.mp4 yok; önce son render alınmalı.', 'output/video.mp4 is missing; the final render comes first.'));
  const publish = readJson(path.join(videoDir, 'publish.json'), {});
  return platforms.map((platform) => {
    const dir = path.join(channelDir, 'videos', platform, path.basename(videoDir));
    if (path.resolve(dir) === path.resolve(videoDir)) return dir;
    mkdirSync(path.join(dir, 'output'), { recursive: true });
    copyFileSync(video, path.join(dir, 'output', 'video.mp4'));
    const cover = [publish.thumbnail, 'covers/cover-1.png'].find((item) => typeof item === 'string' && !item.includes('..') && existsSync(path.join(videoDir, item)));
    if (cover) { mkdirSync(path.dirname(path.join(dir, cover)), { recursive: true }); copyFileSync(path.join(videoDir, cover), path.join(dir, cover)); }
    const text = publish.platforms?.[platform];
    const title = String(publish.title ?? path.basename(videoDir)).replace(/\s*#shorts?\b/gi, '').trim();
    const before = readJson(path.join(dir, 'publish.json'), {});
    writeJson(path.join(dir, 'publish.json'), { ...before, title, platform, madeFrom: path.relative(channelDir, path.resolve(videoDir)).split(path.sep).join('/'), ...(text ? { text } : {}), ...(cover ? { thumbnail: cover } : {}) });
    const lines = text === undefined ? [] : typeof text === 'string' ? [text] : Object.entries(text).map(([key, value]) => `**${key}**\n\n${Array.isArray(value) ? value.join(' ') : value}\n`);
    writeFileSync(path.join(dir, 'publish.md'), [`# ${title}`, '', ...(lines.length ? lines : [msg('Bu platform için metin yok; publish.json içindeki "platforms" alanına eklenmeli.', 'No text for this platform yet; it belongs under "platforms" in publish.json.')]), ''].join('\n'));
    return dir;
  });
}

async function main([command, ...rest]) {
  const fail = (text) => { console.error(text); return 1; };
  const flag = (name) => { const at = rest.indexOf(`--${name}`); return at >= 0 ? rest[at + 1] : undefined; };
  const [target, second] = rest.filter((item, index) => !item.startsWith('--') && rest[index - 1] !== '--url');
  const channels = path.join(here, 'workspace', 'channels');
  const folder = target ? path.resolve(target) : null;
  if (folder && (!folder.startsWith(channels + path.sep) || !existsSync(folder))) return fail(msg(`Klasör workspace/channels altında yok: ${target}`, `No such folder under workspace/channels: ${target}`));
  const chosen = folder ? [path.join(channels, path.relative(channels, folder).split(path.sep)[0])] : channelDirs(here);

  if (command === 'list') {
    for (const dir of chosen) { console.log(`\n${path.basename(dir)}`); for (const { name, kind } of videoFolders(dir)) console.log(`  ${kind.padEnd(10)} videos/${name}`); }
    return 0;
  }
  if (command === 'tidy') {
    const dry = rest.includes('--dry');
    // A closed office has no jobs. One that answers without a list runs an older version and has to be restarted first.
    const jobs = await fetch(`http://127.0.0.1:${readPorts(here).server}/jobs`, { signal: AbortSignal.timeout(2000) }).then((response) => response.json().then((value) => value.jobs)).catch(() => []);
    if (!jobs) return fail(msg('Açık ofis eski sürümde çalışıyor. Önce kapatıp aç: npm run office:stop, npm run office', 'The open office runs an older version. Restart it first: npm run office:stop, npm run office'));
    const busy = (place) => jobs.some((job) => !job.finished && job.folder === place);
    const why = { busy: msg('bir iş bu klasörde çalışıyor', 'a job works in this folder'), exists: msg('videos/shorts içinde aynı adda klasör var', 'videos/shorts already has a folder of that name'), vault: msg('Obsidian kasasındaki notlar taşınamadı', 'the notes in the Obsidian vault could not be moved') };
    let count = 0;
    for (const dir of chosen) {
      const { moved, left } = tidyChannel(here, dir, { dry, busy });
      count += moved.length;
      for (const name of moved) console.log(`${path.basename(dir)}: videos/${name} -> videos/shorts/${name}`);
      for (const item of left) console.log(`${path.basename(dir)}: videos/${item.name} ${msg('taşınmadı', 'was not moved')}: ${why[item.why] ?? msg(`dosyalar kullanımda olabilir (${item.why})`, `its files may be in use (${item.why})`)}`);
    }
    console.log(count ? (dry ? msg('Deneme: hiçbir şey taşınmadı. Taşımak için --dry olmadan çalıştır.', 'Dry run: nothing was moved. Run it without --dry to move them.') : msg(`${count} video taşındı.`, `${count} video(s) moved.`)) : msg('Taşınacak kısa video yok.', 'No Shorts to move.'));
    return 0;
  }
  if (command === 'share') {
    const platforms = String(second ?? '').split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
    if (!folder || !platforms.length || platforms.some((item) => !['instagram', 'tiktok'].includes(item))) return fail('npm run videos -- share "<video folder>" instagram,tiktok');
    try { for (const dir of shareVideo(folder, platforms)) console.log(path.relative(here, dir).split(path.sep).join('/')); } catch (error) { return fail(error.message); }
    return 0;
  }
  if (command === 'posted') {
    if (!folder || !existsSync(path.join(folder, 'publish.json'))) return fail('npm run videos -- posted "<video folder>" [--url <link>]');
    const url = flag('url');
    if (url && !/^https:\/\//.test(url)) return fail(msg('Bağlantı https:// ile başlamalı.', 'The link must start with https://.'));
    writeJson(path.join(folder, 'posted.json'), { postedAt: new Date().toISOString(), ...(url ? { url } : {}) });
    console.log(msg('Paylaşıldı olarak kaydedildi.', 'Noted as posted.'));
    return 0;
  }
  return fail(msg('Komutlar: list, tidy, share, posted', 'Commands: list, tidy, share, posted'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
