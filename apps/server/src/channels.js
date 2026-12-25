import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';
import { videoFolders } from './videoFolders.js';

export const channelsDir = path.join(projectRoot, 'workspace', 'channels');
const readText = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) ?? {}; } catch { return {}; } };
const words = (slug) => slug.replace(/[-_]+/g, ' ').trim().replace(/^\p{L}/u, (letter) => letter.toUpperCase());
const folders = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name) : []);

/** The name on YouTube, else the one in profile.md ("Channel name: ..." / "Kanal adı: ..."), else the folder's name. */
export function channelName(dir) {
  const { title } = readJson(path.join(dir, 'youtube.json'));
  if (typeof title === 'string' && title.trim()) return title.trim().slice(0, 80);
  const line = readText(path.join(dir, 'profile.md')).match(/^[\s>*#|-]*(?:kanal ad[ıi]|channel name)[\s*|]*[:|][\s*|]*([^|\n]+)/imu);
  return (line?.[1].replace(/[*`_]+/g, '').replace(/\s*\([^)]*\d{4}-\d{2}-\d{2}[^)]*\)\s*$/, '').trim() || words(path.basename(dir))).slice(0, 80);
}

function video({ dir, name }) {
  const { title } = readJson(path.join(dir, 'publish.json'));
  const has = (name) => existsSync(path.join(dir, name));
  const status = has('upload.json') || has('marked.json') || has('posted.json') ? 'uploaded' : has('publish.json') ? 'ready' : has('script.md') ? 'production' : 'idea';
  return { slug: name, title: typeof title === 'string' && title ? title.slice(0, 120) : words(path.basename(dir)), status, changedAt: Math.round(statSync(dir).mtimeMs) };
}

/** Every channel folder of this office, for the tabs on the screen. */
export function listChannels(root = channelsDir) {
  return folders(root).map((slug) => {
    const dir = path.join(root, slug);
    const videos = videoFolders(dir).map(video).sort((a, b) => b.changedAt - a.changedAt);
    return {
      slug, name: channelName(dir),
      logo: existsSync(path.join(dir, 'brand', 'logo.png')) ? `${slug}/brand/logo.png` : null,
      connected: existsSync(path.join(dir, 'youtube.json')), videoCount: videos.length,
      videos: videos.slice(0, 6).map(({ changedAt: _changedAt, ...rest }) => rest),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
