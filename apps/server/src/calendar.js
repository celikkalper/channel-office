// The calendar of all channels of this office: every video with its publish time and state, planned ideas, free days and what needs a look.
// Read from the channel folders each time it is asked for; nothing here changes a file.
//   <channel>/planned.json              ideas with a date: [{ "date": "2027-01-02", "title": "...", "time"?: "17:00", "video"?: "<folder under videos/>", "short"?: true, "platform"?: "instagram"|"tiktok" }]
//   <channel>/schedule.json             the weekly rhythm (days, time, time zone)
//   <video>/publish.json, upload.json   the planned publish time and the upload
//   <video>/youtube-status.json         what YouTube said at the last refresh (youtubeStatus.js)
//   <post>/autopost.json                 the open office posts it to Instagram at its time (npm run instagram -- queue)
//   <video>/posted.json                 an Instagram or TikTok video that was posted (npm run videos -- posted)
//   <video>/marked.json                 what the user said about a video the office did not upload: { "status": "scheduled"|"published", "url"?, "markedAt" };
//                                       an idea without a folder has the same as "mark" in planned.json
//   <post>/post.json, output/01.jpg     an Instagram post drawn by the office (npm run post); `format` says carousel, image, story or reel
//   <channel>/youtube-videos.json       the channel's newest uploads, also those made outside the office (youtubeStatus.js)
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { channelName, channelsDir } from './channels.js';
import { findVideo, isPost, platformFolders, videoFolders } from './videoFolders.js';
import { nextSlots, normalizeSchedule, zonedInstant } from './schedule.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const folders = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name).sort() : []);
/** Where a video or post lies in its channel folder. */
export const videoPath = (name) => (isPost(name) ? name : `videos/${name}`);
const postFormats = ['carousel', 'image', 'story', 'reel'];
const words = (slug) => slug.replace(/[-_]+/g, ' ').trim().replace(/^\p{L}/u, (letter) => letter.toUpperCase());
const iso = (value) => { const time = new Date(value ?? NaN).getTime(); return Number.isFinite(time) ? new Date(time).toISOString() : null; };
const sameTitle = (a, b) => a.trim().toLocaleLowerCase('en') === b.trim().toLocaleLowerCase('en');

function readSchedule(dir) {
  const raw = readJson(path.join(dir, 'schedule.json'));
  try { return raw ? normalizeSchedule(raw) : null; } catch { return null; }
}

const markable = ['scheduled', 'published'];
const readMark = (value) => (markable.includes(value?.status) ? { status: value.status, url: /^https:\/\//.test(value.url ?? '') ? value.url : null, markedAt: iso(value.markedAt) } : null);

/** What the user said stands: a video "that goes public by itself" is public once its time has come. */
function markedState(mark, wanted, now) {
  const over = wanted && new Date(wanted).getTime() <= now;
  if (mark.status === 'published' || over) return { status: 'published', at: over ? wanted : mark.markedAt ?? wanted };
  return wanted ? { status: 'scheduled', at: wanted } : { status: 'uploaded', at: null };
}

/** Titles are compared without hashtags, signs and capitals, because they are often touched up while uploading. */
const plainTitle = (title) => title.normalize('NFKC').replace(/#[\p{L}\p{N}_]+/gu, ' ').toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const videoIdOf = (url) => /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/video\/|\/live\/)([\w-]{11})/.exec(url ?? '')?.[1] ?? null;

/** Finds videos that were uploaded outside the office among the channel's uploads, by link or else by title; each is given out once. */
function uploadFinder(dir) {
  const uploads = readJson(path.join(dir, 'youtube-videos.json'));
  const free = new Map((Array.isArray(uploads?.videos) ? uploads.videos : []).filter((video) => typeof video?.videoId === 'string' && typeof video.title === 'string').map((video) => [video.videoId, video]));
  return {
    take: (id) => free.delete(id),
    find({ title, kind, url }) {
      if (['instagram', 'tiktok'].includes(kind)) return null;
      const wanted = plainTitle(title);
      const same = wanted ? [...free.values()].filter((video) => plainTitle(video.title) === wanted) : [];
      const found = free.get(videoIdOf(url)) ?? (same.length > 1 ? same.find((video) => video.short === (kind === 'shorts')) : same[0]);
      if (!found) return null;
      free.delete(found.videoId);
      return { ...found, checkedAt: uploads.checkedAt ?? null };
    },
  };
}
const linksOf = (videoId) => ({ url: `https://youtu.be/${videoId}`, studio: `https://studio.youtube.com/video/${videoId}/edit` });

/** The entries of planned.json that can be used; broken ones are named, so whoever wrote them can mend them. */
export function readPlanned(dir) {
  const raw = readJson(path.join(dir, 'planned.json'));
  const valid = [];
  const broken = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(entry?.date ?? '');
    const real = day && new Date(`${entry.date}T00:00:00Z`).toISOString().slice(0, 10) === entry.date;
    if (!real || typeof entry.title !== 'string' || !entry.title.trim()) { broken.push(entry); continue; }
    valid.push({ date: entry.date, title: entry.title.trim().slice(0, 160), time: /^([01]?\d|2[0-3]):[0-5]\d$/.test(entry.time ?? '') ? entry.time : null, video: typeof entry.video === 'string' ? entry.video : null, kind: platformFolders.includes(entry.platform) ? entry.platform : entry.short === true ? 'shorts' : 'long', mark: readMark(entry.mark) });
  }
  return { valid, broken };
}

/** State and time of one video. YouTube's own answer counts more than what the office once wrote. */
export function videoState({ publish, upload, youtube, posted, mark, rendered, scripted, undrawn }, now) {
  const wanted = iso(publish?.publishAt);
  if (posted) return { status: 'published', at: iso(posted.postedAt) ?? wanted };
  if (upload) {
    const seen = youtube && youtube.videoId === upload.videoId ? youtube : null;
    if (!seen && mark) return markedState(mark, wanted, now);
    if (seen?.missing) return { status: 'missing', at: wanted };
    if (seen && seen.privacy !== 'private') return { status: seen.privacy === 'unlisted' ? 'unlisted' : 'published', at: iso(seen.publishedAt) ?? wanted };
    // Changed in Studio after the last look? Only a new refresh can tell; until its time comes, the last answer stands.
    const at = seen ? iso(seen.publishAt) : wanted;
    if (at) return new Date(at).getTime() > now ? { status: 'scheduled', at } : { status: 'unconfirmed', at };
    if (seen && wanted && new Date(wanted).getTime() <= now) return { status: 'notPublic', at: wanted };
    return { status: 'uploaded', at: null };
  }
  if (mark) return markedState(mark, wanted, now);
  return { status: (publish && !undrawn) || rendered ? 'ready' : scripted ? 'production' : 'idea', at: wanted };
}

function readVideo(slug, { dir, name, kind }, now, uploads) {
  const file = (...parts) => path.join(dir, ...parts);
  const publish = readJson(file('publish.json'));
  const own = readJson(file('upload.json'));
  const mark = readMark(readJson(file('marked.json')));
  const posted = readJson(file('posted.json'));
  const auto = kind === 'instagram' && !posted ? readJson(file('autopost.json')) : null;
  const title = (typeof publish?.title === 'string' && publish.title.trim()) || words(path.basename(name));
  // Uploaded by hand: YouTube's list of the channel knows it.
  const elsewhere = own ? null : uploads.find({ title, kind, url: mark?.url });
  const upload = own ?? (elsewhere ? { videoId: elsewhere.videoId, ...linksOf(elsewhere.videoId) } : null);
  const youtube = own ? readJson(file('youtube-status.json')) : elsewhere;
  const seen = Boolean(upload && youtube && youtube.videoId === upload.videoId);
  const drawn = existsSync(file('output', '01.jpg'));
  const post = readJson(file('post.json'));
  const format = kind !== 'instagram' ? null : post?.format === 'reel-cover' ? 'reel' : postFormats.find((item) => item === (post?.format ?? publish?.format)) ?? 'reel';
  const state = videoState({ publish, upload, youtube, posted, mark, rendered: existsSync(file('output', 'video.mp4')) || (drawn && format !== 'reel'), scripted: existsSync(file('script.md')) || Boolean(post), undrawn: Boolean(post) && !drawn && !existsSync(file('output', 'video.mp4')) }, now);
  // Approved for its time: the office posts it, or could not and says why.
  if (auto && !mark && state.at) state.status = auto.problem ? 'notPosted' : 'scheduled';
  const cover = [publish?.thumbnail, 'covers/cover-1.png', 'output/01.jpg'].find((item) => typeof item === 'string' && !item.includes('..') && existsSync(file(item)));
  return {
    id: `${slug}/${name}`, channel: slug, video: name, title: title.slice(0, 160),
    ...state, ...(auto && !mark ? { auto: true, ...(auto.problem ? { reason: String(auto.problem).slice(0, 60) } : {}) } : {}),
    kind, ...(format ? { format } : {}), short: kind !== 'long', seen, marked: !seen && !posted && mark ? mark.status : null,
    url: upload?.url ?? posted?.url ?? mark?.url ?? null, studio: upload?.studio ?? null,
    cover: cover ? `${slug}/${videoPath(name)}/${cover}` : null,
    views: Number.isFinite(youtube?.views) ? youtube.views : null, checkedAt: youtube?.checkedAt ?? null,
  };
}

function readChannel(root, slug, { now, days, zone }) {
  const dir = path.join(root, slug);
  const schedule = readSchedule(dir);
  const channel = { slug, name: channelName(dir), logo: existsSync(path.join(dir, 'brand', 'logo.png')) ? `${slug}/brand/logo.png` : null, connected: existsSync(path.join(dir, 'youtube.json')), schedule };
  const uploads = uploadFinder(dir);
  const folders = videoFolders(dir);
  for (const video of folders) uploads.take(readJson(path.join(video.dir, 'upload.json'))?.videoId);
  const items = folders.map((video) => readVideo(slug, video, now, uploads));
  // A profile that lives on Instagram alone needs no weekly rhythm for long videos.
  if (existsSync(path.join(dir, 'instagram', 'profile.md')) && !channel.connected && !items.some((item) => item.kind === 'long')) channel.instagramOnly = true;
  for (const plan of readPlanned(dir).valid) {
    const [year, month, day] = plan.date.split('-').map(Number);
    const [hour, minute] = (plan.time ?? schedule?.time ?? '12:00').split(':').map(Number);
    const at = zonedInstant(year, month, day, hour, minute, schedule?.timezone ?? zone).toISOString();
    const made = plan.video ? findVideo(items.filter((item) => item.video).map((item) => ({ name: item.video, item })), plan.video)?.item : items.find((item) => sameTitle(item.title, plan.title) && (plan.kind === 'long' || item.kind === plan.kind));
    // The video exists: its own time counts, the plan only fills the gap.
    if (made) {
      if (plan.mark && !made.marked && ['idea', 'production', 'ready'].includes(made.status)) Object.assign(made, markedState(plan.mark, made.at ?? at, now), { marked: plan.mark.status, url: made.url ?? plan.mark.url });
      if (!made.at && !['uploaded', 'missing'].includes(made.status)) Object.assign(made, { at, tentative: true });
      continue;
    }
    const found = uploads.find({ title: plan.title, kind: plan.kind, url: plan.mark?.url });
    const state = found ? videoState({ upload: found, youtube: found, publish: { publishAt: at } }, now) : plan.mark ? markedState(plan.mark, at, now) : { status: 'idea', at, tentative: true };
    items.push({ id: `${slug}/plan/${plan.date}/${plan.title}`, channel: slug, video: null, title: plan.title, ...state, kind: plan.kind, short: plan.kind !== 'long', seen: Boolean(found), marked: !found && plan.mark ? plan.mark.status : null, url: plan.mark?.url ?? null, studio: null, ...(found ? linksOf(found.videoId) : {}), cover: null, views: Number.isFinite(found?.views) ? found.views : null, checkedAt: found?.checkedAt ?? null });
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
  for (const item of items) if (item.status === 'missing' || item.status === 'notPublic' || item.status === 'notPosted') add(item.status, item, item.reason ? { reason: item.reason } : {});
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
    if (!schedule && !channels.find((channel) => channel.slug === slug).instagramOnly) add('noRhythm', { slug });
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

/**
 * The user says how a video stands that the office did not upload: "scheduled" (it goes public by itself at its time), "published", or null to take it back.
 * Returns false when there is no such video or YouTube itself has answered for it.
 */
export function markVideo(root, id, { status = null, url = null } = {}, now = new Date()) {
  if (status !== null && !markable.includes(status)) return false;
  const item = readCalendar(root).items.find((entry) => entry.id === id);
  if (!item || item.seen) return false;
  const mark = status ? { status, ...(/^https:\/\/\S+$/.test(url ?? '') ? { url } : {}), markedAt: now.toISOString() } : null;
  const dir = path.join(root, item.channel);
  const planFile = path.join(dir, 'planned.json');
  const plan = readJson(planFile);
  // An idea has no folder; a video that took an idea over may still have the mark there.
  const own = Array.isArray(plan) ? plan.filter((entry) => (item.video ? entry?.mark && (findVideo([{ name: item.video }], entry.video) || (typeof entry.title === 'string' && sameTitle(entry.title, item.title))) : `${item.channel}/plan/${entry?.date}/${String(entry?.title ?? '').trim().slice(0, 160)}` === id)) : [];
  if (own.length && (!item.video || !mark)) {
    for (const entry of own) { delete entry.mark; if (mark) entry.mark = mark; }
    writeFileSync(planFile, `${JSON.stringify(plan, null, 2)}\n`);
  }
  if (item.video) {
    const file = path.join(dir, videoPath(item.video), 'marked.json');
    if (mark) writeFileSync(file, `${JSON.stringify(mark, null, 2)}\n`); else rmSync(file, { force: true });
  }
  return true;
}
