// Asks YouTube how the office's uploaded videos stand (private, scheduled, public), because dates and visibility can be changed in Studio.
// Only reads from YouTube; the answer is written to youtube-status.json in each video folder, and the channel's newest uploads
// (also those made by hand in Studio) to youtube-videos.json in the channel folder.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { channelsDir } from './channels.js';
import { videoFolders } from './videoFolders.js';
import { accessToken, listConnections, whoAmI } from './youtube.js';

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

function uploadedVideos(channelDir) {
  return videoFolders(channelDir).map(({ dir }) => ({ dir, videoId: readJson(path.join(dir, 'upload.json'))?.videoId })).filter(({ videoId }) => /^[\w-]{5,20}$/.test(videoId ?? ''));
}

const statusOf = (item) => ({
  videoId: item.id, privacy: item.status?.privacyStatus ?? 'private',
  ...(item.status?.publishAt ? { publishAt: item.status.publishAt } : {}),
  ...(item.status?.privacyStatus !== 'private' && item.snippet?.publishedAt ? { publishedAt: item.snippet.publishedAt } : {}),
  ...(item.statistics?.viewCount !== undefined ? { views: Number(item.statistics.viewCount) } : {}),
});
const seconds = (duration) => { const part = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration ?? ''); return part ? [86400, 3600, 60, 1].reduce((sum, size, index) => sum + size * Number(part[index + 1] ?? 0), 0) : 0; };

/** Returns { channel, checked } or { channel, error: 'notConnected' | 'otherChannel' | <message> }. */
export async function refreshChannel(slug, { root = channelsDir, fetchImpl = fetch, now = () => new Date(), connections = listConnections, tokenFor = (name) => accessToken({ slug: name, fetchImpl }), channelsOf = (token) => whoAmI({ token, fetchImpl }) } = {}) {
  const videos = uploadedVideos(path.join(root, slug));
  const connection = connections().find((item) => item.slug === slug);
  if (!connection) return videos.length ? { channel: slug, error: 'notConnected' } : { channel: slug, checked: 0 };
  try {
    const token = await tokenFor(slug);
    // With another account every private video would look deleted.
    if (connection.channelId && !(await channelsOf(token)).some((channel) => channel.id === connection.channelId)) return { channel: slug, error: 'otherChannel' };
    const ask = async (place) => {
      const response = await fetchImpl(`https://www.googleapis.com/youtube/v3/${place}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message ?? `YouTube returned ${response.status}`);
      return data.items ?? [];
    };
    // The list of uploads has the same id as the channel, with UU in front. A channel without a video has no list yet.
    const uploads = /^UC[\w-]{10,}$/.test(connection.channelId ?? '') ? await ask(`playlistItems?part=contentDetails&maxResults=50&playlistId=UU${connection.channelId.slice(2)}`).catch(() => []) : [];
    const newest = uploads.map((item) => item.contentDetails?.videoId).filter(Boolean);
    const wanted = [...new Set([...videos.map((video) => video.videoId), ...newest])];
    const found = new Map();
    for (let start = 0; start < wanted.length; start += 50) for (const item of await ask(`videos?part=status,snippet,statistics,contentDetails&maxResults=50&id=${wanted.slice(start, start + 50).join(',')}`)) found.set(item.id, item);
    const checkedAt = now().toISOString();
    for (const { dir, videoId } of videos) {
      const item = found.get(videoId);
      writeFileSync(path.join(dir, 'youtube-status.json'), `${JSON.stringify({ ...(item ? statusOf(item) : { videoId, missing: true }), checkedAt }, null, 2)}\n`);
    }
    const listed = newest.map((id) => found.get(id)).filter(Boolean).map((item) => ({ ...statusOf(item), title: item.snippet?.title ?? '', short: seconds(item.contentDetails?.duration) <= 180 }));
    if (listed.length) writeFileSync(path.join(root, slug, 'youtube-videos.json'), `${JSON.stringify({ checkedAt, videos: listed }, null, 2)}\n`);
    return { channel: slug, checked: new Set([...videos.map((video) => video.videoId), ...listed.map((video) => video.videoId)]).size };
  } catch (error) {
    return { channel: slug, error: error.message };
  }
}

export async function refreshAll({ root = channelsDir, ...options } = {}) {
  const slugs = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name) : [];
  return Promise.all(slugs.map((slug) => refreshChannel(slug, { root, ...options })));
}
