// Publish times and the channel calendar.
//   npm run schedule -- calendar "<channel folder>"            every video of the channel: status and publish time
//   npm run schedule -- next "<channel folder>" [count]        the next free slots
//   npm run schedule -- set "<channel folder>" "<video folder>"   writes the next free slot into the video's publish.json (publishAt)
//                          [--date 2027-01-02 [--time 17:00]]   writes this time instead of the next free one
//   npm run schedule -- config "<channel folder>" --days tue,fri --time 18:00 --tz Europe/Istanbul [--platform instagram]   Instagram has a rhythm of its own
//   npm run schedule -- plan "<channel folder>" 2027-01-02 "<title>" [--time 17:00] [--video <folder under videos/>] [--short | --platform instagram|tiktok]   an idea with a date, for the calendar on the screen
//   npm run schedule -- unplan "<channel folder>" "<title>"      takes it off again
//   npm run schedule -- mark "<channel folder>" "<title>" scheduled|published|none [--url <link>]   how a video stands that was uploaded outside the office
// Planned ideas are kept in <channel folder>/planned.json. Planning the same title (or video) again moves it.
// The rhythm lives in <channel folder>/schedule.json (Instagram: instagram/schedule.json; without it, the channel's): { "days": ["tue","fri"], "time": "18:00", "timezone": "Europe/Istanbul" }.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { markVideo, readCalendar, readPlanned } from '../apps/server/src/calendar.js';
import { nextSlots, normalizeSchedule, zonedInstant } from '../apps/server/src/schedule.js';
import { findVideo, platformFolders, videoFolders } from '../apps/server/src/videoFolders.js';
import { msg } from './lang.mjs';

const fail = (text) => { console.error(text); process.exit(1); };
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const [command, channelArg, ...rest] = process.argv.slice(2);
const flag = (name) => { const at = rest.indexOf(`--${name}`); return at >= 0 ? rest[at + 1] : undefined; };
const positional = rest.filter((item, index) => !item.startsWith('--') && (rest[index - 1] === '--short' || !String(rest[index - 1] ?? '').startsWith('--')));

if (!command || !channelArg) fail(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 12).map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
const channel = path.resolve(channelArg);
if (!existsSync(path.join(channel, 'profile.md'))) fail(msg(`Kanal klasörü değil (profile.md yok): ${channel}`, `Not a channel folder (no profile.md): ${channel}`));
const ownRhythm = path.join(channel, 'instagram', 'schedule.json');
const rhythmFor = (instagram) => (instagram && (command === 'config' || existsSync(ownRhythm)) ? ownRhythm : path.join(channel, 'schedule.json'));
let scheduleFile = rhythmFor(flag('platform') === 'instagram');

const videos = () => videoFolders(channel).map(({ name, dir, kind }) => {
  const publish = readJson(path.join(dir, 'publish.json'), {});
  const upload = readJson(path.join(dir, 'upload.json'), null) ?? readJson(path.join(dir, 'posted.json'), null) ?? readJson(path.join(dir, 'marked.json'), null);
  const status = upload ? 'uploaded' : existsSync(path.join(dir, 'publish.json')) ? 'ready' : existsSync(path.join(dir, 'script.md')) ? 'in production' : 'idea';
  return { slug: name, dir, kind, title: publish.title ?? name, publishAt: publish.publishAt, status, url: upload?.url };
});

const takenTimes = () => videos().filter((video) => video.kind === (flag('platform') === 'instagram' ? 'instagram' : 'long')).map((video) => video.publishAt).filter(Boolean);
const show = (date, timezone) => `${new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'full', timeStyle: 'short' }).format(date)} (${timezone})`;

if (command === 'config') {
  const current = readJson(scheduleFile, {});
  const merged = normalizeSchedule({
    days: flag('days') ? flag('days').split(',') : current.days,
    time: flag('time') ?? current.time,
    timezone: flag('tz') ?? current.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  mkdirSync(path.dirname(scheduleFile), { recursive: true });
  writeFileSync(scheduleFile, `${JSON.stringify(merged, null, 2)}\n`);
  console.log(msg(`Kaydedildi: ${scheduleFile}\n${JSON.stringify(merged)}`, `Saved: ${scheduleFile}\n${JSON.stringify(merged)}`));
} else if (command === 'next' || command === 'set') {
  const target = command === 'set' ? path.resolve(positional[0] ?? '') : null;
  if (target && videos().find((video) => video.dir === target)?.kind === 'instagram') scheduleFile = rhythmFor(true);
  if (!existsSync(scheduleFile)) fail(msg('Önce ritmi kaydet: npm run schedule -- config "<kanal klasörü>" --days tue,fri --time 18:00 --tz Europe/Istanbul', 'Save the rhythm first: npm run schedule -- config "<channel folder>" --days tue,fri --time 18:00 --tz Europe/Istanbul'));
  const schedule = readJson(scheduleFile, {});
  if (command === 'next') {
    const { slots, schedule: used } = nextSlots(schedule, { count: Number(positional[0]) || 3, taken: takenTimes() });
    for (const slot of slots) console.log(`${slot.toISOString()}  ${show(slot, used.timezone)}`);
  } else {
    const videoDir = path.resolve(positional[0] ?? '');
    const file = path.join(videoDir, 'publish.json');
    if (!existsSync(file)) fail(msg('publish.json yok; önce yayın paketi hazırlanmalı.', 'publish.json is missing; the upload package comes first.'));
    const meta = readJson(file, {});
    // A Short may not take the time of a long video or of another Short; a long video only gives way to long ones.
    const kind = videos().find((video) => video.dir === videoDir)?.kind ?? 'long';
    const others = videos().filter((video) => (video.kind === 'long' || video.kind === kind) && video.dir !== videoDir).map((video) => video.publishAt).filter(Boolean);
    const { slots, schedule: used } = nextSlots(schedule, { count: 1, taken: others });
    const [day, clock] = [/^(\d{4})-(\d{2})-(\d{2})$/.exec(flag('date') ?? ''), /^(\d{1,2}):(\d{2})$/.exec(flag('time') ?? used.time)];
    const real = day && new Date(`${day[0]}T00:00:00Z`).getUTCDate() === Number(day[3]) && new Date(`${day[0]}T00:00:00Z`).getUTCMonth() + 1 === Number(day[2]);
    if (flag('date') && (!real || !clock || Number(clock[1]) > 23 || Number(clock[2]) > 59)) fail(msg('Tarih 2027-01-02, saat 17:00 biçiminde olmalı.', 'The date must look like 2027-01-02 and the time like 17:00.'));
    if (day) slots[0] = zonedInstant(...[...day.slice(1), ...clock.slice(1)].map(Number), used.timezone);
    meta.publishAt = slots[0].toISOString();
    writeFileSync(file, `${JSON.stringify(meta, null, 2)}\n`);
    console.log(msg(`Yayın zamanı yazıldı: ${show(slots[0], used.timezone)}`, `Publish time written: ${show(slots[0], used.timezone)}`));
  }
} else if (command === 'mark') {
  const [title, status] = positional;
  if (!title || !['scheduled', 'published', 'none'].includes(status)) fail('npm run schedule -- mark "<channel folder>" "<title>" scheduled|published|none [--url <link>]');
  const slug = path.basename(channel);
  const plain = (value) => value.trim().toLowerCase();
  const found = readCalendar(path.dirname(channel)).items.filter((item) => item.channel === slug && (plain(item.title) === plain(title) || item.video === title));
  if (found.length !== 1) fail(found.length ? msg(`Bu başlıkta birden çok video var: ${found.map((item) => item.video ?? item.title).join(', ')}. videos/ altındaki klasör adını ver.`, `Several videos have this title: ${found.map((item) => item.video ?? item.title).join(', ')}. Give the folder under videos/.`) : msg(`Takvimde yok: ${title}`, `Not in the calendar: ${title}`));
  if (!markVideo(path.dirname(channel), found[0].id, { status: status === 'none' ? null : status, url: flag('url') })) fail(msg('Bu videonun durumunu YouTube bildiriyor; işaretlemeye gerek yok.', 'YouTube answers for this video; it does not need a mark.'));
  console.log(msg('İşaretlendi.', 'Marked.'));
} else if (command === 'plan' || command === 'unplan') {
  const file = path.join(channel, 'planned.json');
  const planned = readJson(file, []);
  if (!Array.isArray(planned)) fail(msg('planned.json bir liste olmalı.', 'planned.json must be a list.'));
  const [date, title] = command === 'plan' ? positional : [null, positional[0]];
  if (!title) fail(msg('Başlık eksik.', 'The title is missing.'));
  const made = flag('video') ? findVideo(videoFolders(channel), flag('video')) : null;
  const video = made?.name ?? flag('video');
  const platform = flag('platform');
  if (platform && !platformFolders.includes(platform)) fail(msg('Platform instagram ya da tiktok olmalı.', 'The platform must be instagram or tiktok.'));
  const same = (entry) => entry?.title?.trim().toLowerCase() === title.trim().toLowerCase() || (video && (entry?.video === video || entry?.video === path.basename(video)));
  // The same title may be planned once per platform.
  const samePlatform = (entry) => command === 'unplan' ? !platform || entry?.platform === platform : (entry?.platform ?? null) === (platform ?? null);
  const kept = planned.filter((entry) => !(same(entry) && samePlatform(entry)));
  if (command === 'unplan') {
    if (kept.length === planned.length) fail(msg(`Planda yok: ${title}`, `Not planned: ${title}`));
    writeFileSync(file, `${JSON.stringify(kept, null, 2)}\n`);
    console.log(msg(`Plandan çıkarıldı: ${title}`, `Taken off the plan: ${title}`));
  } else {
    const time = flag('time');
    if (time && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(time)) fail(msg('Saat 17:00 biçiminde olmalı.', 'The time must look like 17:00.'));
    if (video && !made) fail(msg(`Video klasörü yok: videos/${video}`, `No such video folder: videos/${video}`));
    const { mark } = planned.find((item) => same(item) && samePlatform(item)) ?? {};
    const entry = { date, title: title.trim(), ...(time ? { time } : {}), ...(video ? { video } : {}), ...(rest.includes('--short') ? { short: true } : {}), ...(platform ? { platform } : {}), ...(mark ? { mark } : {}) };
    const next = [...kept, entry].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const before = existsSync(file) ? readFileSync(file) : null;
    writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
    if (readPlanned(channel).broken.some((item) => item.title === entry.title)) {
      writeFileSync(file, before ?? '[]\n');
      fail(msg('Tarih 2027-01-02 biçiminde ve gerçek bir gün olmalı.', 'The date must look like 2027-01-02 and be a real day.'));
    }
    console.log(msg(`Planlandı: ${date} ${title}`, `Planned: ${date} ${title}`));
  }
} else if (command === 'calendar') {
  const schedule = existsSync(scheduleFile) ? normalizeSchedule(readJson(scheduleFile, {})) : null;
  const list = videos().sort((a, b) => String(a.publishAt ?? 'z').localeCompare(String(b.publishAt ?? 'z')));
  if (!list.length) console.log(msg('Henüz video klasörü yok.', 'No video folders yet.'));
  for (const video of list) console.log(`${(video.publishAt ? show(new Date(video.publishAt), schedule?.timezone ?? 'UTC') : msg('zaman yok', 'no time set')).padEnd(60)} ${video.status.padEnd(14)} ${video.kind.padEnd(10)} ${video.title}${video.url ? `  ${video.url}` : ''}`);
  const { valid, broken } = readPlanned(channel);
  if (valid.length) console.log(`\n${msg('Planlanan fikirler', 'Planned ideas')}:`);
  for (const plan of valid.sort((a, b) => a.date.localeCompare(b.date))) console.log(`${plan.date} ${plan.time ?? schedule?.time ?? ''}  ${plan.title}${plan.video ? ` (${plan.video})` : ''}`);
  for (const entry of broken) console.log(`${msg('planned.json içinde kullanılamayan satır', 'Unusable entry in planned.json')}: ${JSON.stringify(entry)}`);
  if (schedule) console.log(`\n${msg('Ritim', 'Rhythm')}: ${schedule.days.join(', ')} ${schedule.time} ${schedule.timezone}`);
} else {
  fail(msg('Komutlar: calendar, next, set, plan, unplan, config', 'Commands: calendar, next, set, plan, unplan, config'));
}
