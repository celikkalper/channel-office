// Where the videos of a channel are:
//   <channel>/videos/<video>/             long videos
//   <channel>/videos/shorts/<video>/      YouTube Shorts
//   <channel>/videos/instagram/<video>/   what goes to Instagram, and tiktok/ what goes to TikTok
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

/** Every video folder of a channel: `name` is the path under videos/, `kind` is long, shorts, instagram or tiktok. */
export function videoFolders(channelDir) {
  const base = path.join(channelDir, 'videos');
  return folders(base).flatMap((name) => {
    const dir = path.join(base, name);
    if (platformFolders.includes(name) && !isVideo(dir)) return folders(dir).map((child) => ({ name: `${name}/${child}`, dir: path.join(dir, child), kind: name }));
    return [{ name, dir, kind: looksShort(dir) ? 'shorts' : 'long' }];
  });
}

/** Finds a video by its path under videos/ or, after it was moved, by its folder name alone. */
export function findVideo(videos, wanted) {
  const clean = String(wanted ?? '').replace(/\\/g, '/').replace(/^videos\//, '').replace(/\/+$/, '');
  if (!clean) return undefined;
  return videos.find((video) => video.name === clean) ?? videos.find((video) => video.name === `shorts/${clean}`);
}
