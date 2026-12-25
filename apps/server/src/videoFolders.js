// Where the videos of a channel are:
//   <channel>/videos/<video>/                    a long video
//   <channel>/videos/<video>/shorts/<short>/     a Short made from it; instagram/ and tiktok/ next to it for those platforms
//   <channel>/videos/shorts/<short>/             a Short that belongs to no long video (also instagram/ and tiktok/)
//   <channel>/instagram/posts/<post>/            an Instagram post that belongs to no video (carousel, picture, story, Reel)
// A short directly under videos/ (the way it was before 1.17.0) is still found; "npm run videos -- tidy" moves it.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const platformFolders = ['shorts', 'instagram', 'tiktok'];

const folders = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name).sort() : []);
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
/** A long video that happens to be called "shorts" is a video, not a group. */
const isVideo = (dir) => ['script.md', 'scenes.json', 'publish.json', 'research.md'].some((name) => existsSync(path.join(dir, name)));

/** A short by its title, its name or its upright picture. */
export function looksShort(dir) {
  return /#shorts?\b/i.test(readJson(path.join(dir, 'publish.json'))?.title ?? '') || /-short-\d+$/.test(path.basename(dir)) || readJson(path.join(dir, 'scenes.json'))?.format === 'vertical';
}

/** The folder is a video, not something inside one: only then do the platform folders in it hold videos of their own. */
export const isVideoFolder = (relative) => /(^|\/)videos\/[^/]+$/.test(String(relative).replace(/\\/g, '/'));

/** The channel a video folder belongs to, however deep the video lies. */
export function channelOfVideo(videoDir) {
  const full = path.resolve(videoDir);
  const at = Math.max(full.lastIndexOf(`${path.sep}videos${path.sep}`), full.lastIndexOf(path.sep + path.join('instagram', 'posts') + path.sep));
  return at < 0 ? path.resolve(full, '..', '..') : full.slice(0, at);
}

/** Every video folder of a channel: `name` is the path under videos/ (`instagram/posts/<post>` for a post on its own), `kind` is long, shorts, instagram or tiktok. */
export function videoFolders(channelDir) {
  const base = path.join(channelDir, 'videos');
  const group = (dir, name, kind) => folders(dir).map((child) => ({ name: `${name}/${child}`, dir: path.join(dir, child), kind }));
  const posts = group(path.join(channelDir, 'instagram', 'posts'), 'instagram/posts', 'instagram');
  return [...folders(base).flatMap((name) => {
    const dir = path.join(base, name);
    if (platformFolders.includes(name) && !isVideo(dir)) return group(dir, name, name);
    return [{ name, dir, kind: looksShort(dir) ? 'shorts' : 'long' }, ...platformFolders.flatMap((kind) => group(path.join(dir, kind), `${name}/${kind}`, kind))];
  }), ...posts];
}

/** A post on its own does not lie under videos/. */
export const isPost = (name) => /^instagram\/posts\/[^/]+$/.test(name);

/** Where a video belongs: `spino-short-1` in the folder of `spino` when that long video exists. */
export function rightPlace({ name, kind }, videos) {
  if (kind === 'long' || isPost(name)) return name;
  const base = path.posix.basename(name);
  const parent = videos.find((video) => video.kind === 'long' && video.name === base.replace(/-short-\d+$/, '') && video.name !== base);
  return parent ? `${parent.name}/${kind}/${base}` : name.split('/').length > 2 ? name : `${kind}/${base}`;
}

/** Finds a video by its path under videos/ or, after it was moved, by its folder name alone. */
export function findVideo(videos, wanted) {
  const clean = String(wanted ?? '').replace(/\\/g, '/').replace(/^videos\//, '').replace(/\/+$/, '');
  if (!clean) return undefined;
  return videos.find((video) => video.name === clean) ?? videos.find((video) => `/${video.name}`.endsWith(`/shorts/${path.posix.basename(clean)}`));
}
