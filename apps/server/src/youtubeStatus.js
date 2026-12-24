// Asks YouTube how the office's uploaded videos stand (private, scheduled, public), because dates and visibility can be changed in Studio.
// Only reads from YouTube; the answer is written to youtube-status.json in each video folder.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { channelsDir } from './channels.js';
import { accessToken, listConnections, whoAmI } from './youtube.js';

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

function uploadedVideos(channelDir) {
  const base = path.join(channelDir, 'videos');
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => {
    const dir = path.join(base, entry.name);
    return { dir, videoId: readJson(path.join(dir, 'upload.json'))?.videoId };
  }).filter(({ videoId }) => /^[\w-]{5,20}$/.test(videoId ?? ''));
}

/** Returns { channel, checked } or { channel, error: 'notConnected' | 'otherChannel' | <message> }. */
export async function refreshChannel(slug, { root = channelsDir, fetchImpl = fetch, now = () => new Date(), connections = listConnections, tokenFor = (name) => accessToken({ slug: name, fetchImpl }), channelsOf = (token) => whoAmI({ token, fetchImpl }) } = {}) {
  const videos = uploadedVideos(path.join(root, slug));
  if (!videos.length) return { channel: slug, checked: 0 };
  const connection = connections().find((item) => item.slug === slug);
  if (!connection) return { channel: slug, error: 'notConnected' };
  try {
    const token = await tokenFor(slug);
    // With another account every private video would look deleted.
    if (connection.channelId && !(await channelsOf(token)).some((channel) => channel.id === connection.channelId)) return { channel: slug, error: 'otherChannel' };
    const found = new Map();
    for (let start = 0; start < videos.length; start += 50) {
      const ids = videos.slice(start, start + 50).map((video) => video.videoId).join(',');
      const response = await fetchImpl(`https://www.googleapis.com/youtube/v3/videos?part=status,snippet,statistics&maxResults=50&id=${ids}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message ?? `YouTube returned ${response.status}`);
      for (const item of data.items ?? []) found.set(item.id, item);
    }
    for (const { dir, videoId } of videos) {
      const item = found.get(videoId);
      const status = item ? {
        videoId, privacy: item.status?.privacyStatus ?? 'private',
        ...(item.status?.publishAt ? { publishAt: item.status.publishAt } : {}),
        ...(item.status?.privacyStatus !== 'private' && item.snippet?.publishedAt ? { publishedAt: item.snippet.publishedAt } : {}),
        ...(item.statistics?.viewCount !== undefined ? { views: Number(item.statistics.viewCount) } : {}),
      } : { videoId, missing: true };
      writeFileSync(path.join(dir, 'youtube-status.json'), `${JSON.stringify({ ...status, checkedAt: now().toISOString() }, null, 2)}\n`);
    }
    return { channel: slug, checked: videos.length };
  } catch (error) {
    return { channel: slug, error: error.message };
  }
}

export async function refreshAll({ root = channelsDir, ...options } = {}) {
  const slugs = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name) : [];
  return Promise.all(slugs.map((slug) => refreshChannel(slug, { root, ...options })));
}
