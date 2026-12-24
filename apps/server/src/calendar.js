// The calendar of all channels of this office: every video with its publish time and state, planned ideas, free days and what needs a look.
// Read from the channel folders each time it is asked for; nothing here changes a file.
//   <channel>/planned.json              ideas with a date: [{ "date": "2027-01-02", "title": "...", "time"?: "17:00", "video"?: "<folder under videos/>", "short"?: true, "platform"?: "instagram"|"tiktok" }]
//   <channel>/schedule.json             the weekly rhythm (days, time, time zone)
//   <video>/publish.json, upload.json   the planned publish time and the upload
//   <video>/youtube-status.json         what YouTube said at the last refresh (youtubeStatus.js)
//   <video>/posted.json                 an Instagram or TikTok video that was posted (npm run videos -- posted)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { channelName, channelsDir } from './channels.js';
import { findVideo, platformFolders, videoFolders } from './videoFolders.js';
import { nextSlots, normalizeSchedule, zonedInstant } from './schedule.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const folders = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name).sort() : []);
const words = (slug) => slug.replace(/[-_]+/g, ' ').trim().replace(/^\p{L}/u, (letter) => letter.toUpperCase());
const iso = (value) => { const time = new Date(value ?? NaN).getTime(); return Number.isFinite(time) ? new Date(time).toISOString() : null; };
const sameTitle = (a, b) => a.trim().toLocaleLowerCase('en') === b.trim().toLocaleLowerCase('en');

function readSchedule(dir) {
  const raw = readJson(path.join(dir, 'schedule.json'));
  try { return raw ? normalizeSchedule(raw) : null; } catch { return null; }
}

/** The entries of planned.json that can be used; broken ones are named, so whoever wrote them can mend them. */
export function readPlanned(dir) {
  const raw = readJson(path.join(dir, 'planned.json'));
  const valid = [];
  const broken = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(entry?.date ?? '');
    const real = day && new Date(`${entry.date}T00:00:00Z`).toISOString().slice(0, 10) === entry.date;
    if (!real || typeof entry.title !== 'string' || !entry.title.trim()) { broken.push(entry); continue; }
    valid.push({ date: entry.date, title: entry.title.trim().slice(0, 160), time: /^([01]?\d|2[0-3]):[0-5]\d$/.test(entry.time ?? '') ? entry.time : null, video: typeof entry.video === 'string' ? entry.video : null, kind: platformFolders.includes(entry.platform) ? entry.platform : entry.short === true ? 'shorts' : 'long' });
  }
  return { valid, broken };
}

/** State and time of one video. YouTube's own answer counts more than what the office once wrote. */
export function videoState({ publish, upload, youtube, posted, rendered, scripted }, now) {
  const wanted = iso(publish?.publishAt);
  if (posted) return { status: 'published', at: iso(posted.postedAt) ?? wanted };
  if (upload) {
    const seen = youtube && youtube.videoId === upload.videoId ? youtube : null;
    if (seen?.missing) return { status: 'missing', at: wanted };
    if (seen && seen.privacy !== 'private') return { status: seen.privacy === 'unlisted' ? 'unlisted' : 'published', at: iso(seen.publishedAt) ?? wanted };
    // Changed in Studio after the last look? Only a new refresh can tell; until its time comes, the last answer stands.
    const at = seen ? iso(seen.publishAt) : wanted;
    if (at) return new Date(at).getTime() > now ? { status: 'scheduled', at } : { status: 'unconfirmed', at };
    if (seen && wanted && new Date(wanted).getTime() <= now) return { status: 'notPublic', at: wanted };
    return { status: 'uploaded', at: null };
  }
  return { status: publish || rendered ? 'ready' : scripted ? 'production' : 'idea', at: wanted };
}

function readVideo(slug, { dir, name, kind }, now) {
  const file = (...parts) => path.join(dir, ...parts);
  const publish = readJson(file('publish.json'));
  const upload = readJson(file('upload.json'));
  const youtube = readJson(file('youtube-status.json'));
  const posted = readJson(file('posted.json'));
  const title = (typeof publish?.title === 'string' && publish.title.trim()) || words(path.basename(name));
  const cover = [publish?.thumbnail, 'covers/cover-1.png'].find((item) => typeof item === 'string' && !item.includes('..') && existsSync(file(item)));
  return {
    id: `${slug}/${name}`, channel: slug, video: name, title: title.slice(0, 160),
    ...videoState({ publish, upload, youtube, posted, rendered: existsSync(file('output', 'video.mp4')), scripted: existsSync(file('script.md')) }, now),
    kind, short: kind !== 'long',
    url: upload?.url ?? posted?.url ?? null, studio: upload?.studio ?? null,
    cover: cover ? `${slug}/videos/${name}/${cover}` : null,
    views: Number.isFinite(youtube?.views) ? youtube.views : null, checkedAt: youtube?.checkedAt ?? null,
  };
}

function readChannel(root, slug, { now, days, zone }) {
  const dir = path.join(root, slug);
  const schedule = readSchedule(dir);
  const channel = { slug, name: channelName(dir), logo: existsSync(path.join(dir, 'brand', 'logo.png')) ? `${slug}/brand/logo.png` : null, connected: existsSync(path.join(dir, 'youtube.json')), schedule };
  const items = videoFolders(dir).map((video) => readVideo(slug, video, now));
  for (const plan of readPlanned(dir).valid) {
    const [year, month, day] = plan.date.split('-').map(Number);
    const [hour, minute] = (plan.time ?? schedule?.time ?? '12:00').split(':').map(Number);
    const at = zonedInstant(year, month, day, hour, minute, schedule?.timezone ?? zone).toISOString();
    const made = plan.video ? findVideo(items.filter((item) => item.video).map((item) => ({ name: item.video, item })), plan.video)?.item : items.find((item) => sameTitle(item.title, plan.title) && (plan.kind === 'long' || item.kind === plan.kind));
    // The video exists: its own time counts, the plan only fills the gap.
    if (made) { if (!made.at && !['uploaded', 'missing'].includes(made.status)) Object.assign(made, { at, tentative: true }); continue; }
    items.push({ id: `${slug}/plan/${plan.date}/${plan.title}`, channel: slug, video: null, title: plan.title, status: 'idea', at, tentative: true, kind: plan.kind, short: plan.kind !== 'long', url: null, studio: null, cover: null, views: null, checkedAt: null });
  }
  const long = items.filter((item) => item.at && !item.short);
  const slots = !schedule ? [] : nextSlots(schedule, { from: new Date(now), count: days, taken: long.map((item) => item.at) }).slots
    .filter((slot) => slot.getTime() <= now + days * DAY).map((slot) => ({ channel: slug, at: slot.toISOString() }));
  return { channel, items, slots };
}

/** What the user should look at, most urgent first. */
export function attention(channels, items, slots, now) {
  const list = [];
  const add = (kind, item, extra = {}) => list.push({ kind, channel: item.channel ?? item.slug, ...(item.title ? { id: item.id, title: item.title } : {}), ...(item.at ? { at: item.at } : {}), ...extra });
  const time = (item) => new Date(item.at).getTime();
  for (const item of items) if (item.status === 'missing' || item.status === 'notPublic') add(item.status, item);
  for (const item of items) {
    if (!item.at || !['idea', 'production', 'ready'].includes(item.status)) continue;
    if (time(item) <= now) add('overdue', item);
    else if (time(item) <= now + 3 * DAY) add('soon', item, { status: item.status });
  }
  const dated = items.filter((item) => item.at && !item.short).sort((a, b) => time(a) - time(b));
  for (const { slug } of channels) {
    const own = dated.filter((item) => item.channel === slug && time(item) > now);
    own.forEach((item, index) => { const next = own[index + 1]; if (next && time(next) - time(item) < 12 * HOUR) add('clash', item, { other: next.title }); });
  }
  for (const item of items) if (!item.at && ['ready', 'uploaded'].includes(item.status)) add('noDate', item);
  for (const channel of channels) {
    const count = items.filter((item) => item.channel === channel.slug && item.status === 'unconfirmed').length;
    if (count) add('unconfirmed', { slug: channel.slug }, { count, connected: channel.connected });
  }
  for (const { slug, schedule } of channels) {
    const slot = slots.find((item) => item.channel === slug);
    if (slot && new Date(slot.at).getTime() <= now + 14 * DAY) add('emptySlot', slot);
    if (!schedule) add('noRhythm', { slug });
  }
  return list;
}

export function readCalendar(root = channelsDir, { now = Date.now(), days = 60, zone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  const all = folders(root).map((slug) => readChannel(root, slug, { now, days, zone }));
  const channels = all.map(({ channel }) => channel).sort((a, b) => a.name.localeCompare(b.name));
  const items = all.flatMap((entry) => entry.items).sort((a, b) => String(a.at ?? 'z').localeCompare(String(b.at ?? 'z')));
  const slots = all.flatMap((entry) => entry.slots).sort((a, b) => a.at.localeCompare(b.at));
  return { channels, items, slots, attention: attention(channels, items, slots, now) };
}
