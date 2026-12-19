// Publish times and the channel calendar.
//   npm run schedule -- calendar "<channel folder>"            every video of the channel: status and publish time
//   npm run schedule -- next "<channel folder>" [count]        the next free slots
//   npm run schedule -- set "<channel folder>" "<video folder>"   writes the next free slot into the video's publish.json (publishAt)
//   npm run schedule -- config "<channel folder>" --days tue,fri --time 18:00 --tz Europe/Istanbul
// The rhythm lives in <channel folder>/schedule.json: { "days": ["tue","fri"], "time": "18:00", "timezone": "Europe/Istanbul" }.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { nextSlots, normalizeSchedule } from '../apps/server/src/schedule.js';
import { msg } from './lang.mjs';

const fail = (text) => { console.error(text); process.exit(1); };
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const [command, channelArg, ...rest] = process.argv.slice(2);
const flag = (name) => { const at = rest.indexOf(`--${name}`); return at >= 0 ? rest[at + 1] : undefined; };
const positional = rest.filter((item, index) => !item.startsWith('--') && !String(rest[index - 1] ?? '').startsWith('--'));

if (!command || !channelArg) fail(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 7).map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
const channel = path.resolve(channelArg);
if (!existsSync(path.join(channel, 'profile.md'))) fail(msg(`Kanal klasörü değil (profile.md yok): ${channel}`, `Not a channel folder (no profile.md): ${channel}`));
const scheduleFile = path.join(channel, 'schedule.json');

function videos() {
  const base = path.join(channel, 'videos');
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => {
    const dir = path.join(base, entry.name);
    const publish = readJson(path.join(dir, 'publish.json'), {});
    const upload = readJson(path.join(dir, 'upload.json'), null);
    const status = upload ? 'uploaded' : existsSync(path.join(dir, 'publish.json')) ? 'ready' : existsSync(path.join(dir, 'script.md')) ? 'in production' : 'idea';
    return { slug: entry.name, dir, title: publish.title ?? entry.name, publishAt: publish.publishAt, status, url: upload?.url };
  });
}

const takenTimes = () => videos().map((video) => video.publishAt).filter(Boolean);
const show = (date, timezone) => `${new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'full', timeStyle: 'short' }).format(date)} (${timezone})`;

if (command === 'config') {
  const current = readJson(scheduleFile, {});
  const merged = normalizeSchedule({
    days: flag('days') ? flag('days').split(',') : current.days,
    time: flag('time') ?? current.time,
    timezone: flag('tz') ?? current.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  writeFileSync(scheduleFile, `${JSON.stringify(merged, null, 2)}\n`);
  console.log(msg(`Kaydedildi: ${scheduleFile}\n${JSON.stringify(merged)}`, `Saved: ${scheduleFile}\n${JSON.stringify(merged)}`));
} else if (command === 'next' || command === 'set') {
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
    const others = videos().filter((video) => video.dir !== videoDir).map((video) => video.publishAt).filter(Boolean);
    const { slots, schedule: used } = nextSlots(schedule, { count: 1, taken: others });
    meta.publishAt = slots[0].toISOString();
    writeFileSync(file, `${JSON.stringify(meta, null, 2)}\n`);
    console.log(msg(`Yayın zamanı yazıldı: ${show(slots[0], used.timezone)}`, `Publish time written: ${show(slots[0], used.timezone)}`));
  }
} else if (command === 'calendar') {
  const schedule = existsSync(scheduleFile) ? normalizeSchedule(readJson(scheduleFile, {})) : null;
  const list = videos().sort((a, b) => String(a.publishAt ?? 'z').localeCompare(String(b.publishAt ?? 'z')));
  if (!list.length) console.log(msg('Henüz video klasörü yok.', 'No video folders yet.'));
  for (const video of list) console.log(`${(video.publishAt ? show(new Date(video.publishAt), schedule?.timezone ?? 'UTC') : msg('zaman yok', 'no time set')).padEnd(60)} ${video.status.padEnd(14)} ${video.title}${video.url ? `  ${video.url}` : ''}`);
  if (schedule) console.log(`\n${msg('Ritim', 'Rhythm')}: ${schedule.days.join(', ')} ${schedule.time} ${schedule.timezone}`);
} else {
  fail(msg('Komutlar: calendar, next, set, config', 'Commands: calendar, next, set, config'));
}
