import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkPost, checkPublish } from '../../render/postCheck.mjs';
import { tidyChannel } from '../../../scripts/videos.mjs';
import { markVideo, readCalendar } from '../src/calendar.js';
import { channelOfVideo, videoFolders } from '../src/videoFolders.js';

const now = Date.parse('2026-12-24T14:00:00Z');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const write = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)); };
const office = (files) => { const root = mkdtempSync(path.join(tmpdir(), 'instagram-')); for (const [name, value] of Object.entries(files)) write(path.join(root, name), value); return root; };
const read = (root) => readCalendar(root, { now, days: 21, zone: 'Europe/Istanbul' });
const schedule = (...args) => spawnSync(process.execPath, [path.join(repo, 'scripts', 'schedule.mjs'), ...args], { encoding: 'utf8' });
const levels = (found) => found.filter((item) => item.level === 'FAIL').length;
const cover = { layout: 'cover', title: 'One' };

test('posts of a video and posts on their own stand in the calendar with their format', () => {
  const root = office({
    'bread/profile.md': 'x',
    'bread/videos/stale/script.md': 'x',
    'bread/videos/stale/instagram/facts/post.json': { format: 'carousel' }, 'bread/videos/stale/instagram/facts/output/01.jpg': 'x',
    'bread/videos/stale/instagram/facts/publish.json': { title: 'Bread facts', publishAt: '2026-12-27T16:00:00Z', thumbnail: 'output/01.jpg' },
    'bread/instagram/posts/keep/post.json': { format: 'story' }, 'bread/instagram/posts/keep/publish.json': { title: 'Keep bread' },
    'bread/instagram/posts/reel/output/video.mp4': 'x',
  });
  const calendar = read(root);
  const item = (video) => calendar.items.find((entry) => entry.video === video);
  assert.deepEqual([item('stale/instagram/facts').status, item('stale/instagram/facts').format, item('stale/instagram/facts').cover], ['ready', 'carousel', 'bread/videos/stale/instagram/facts/output/01.jpg']);
  // Written but not drawn yet: not ready.
  assert.deepEqual([item('instagram/posts/keep').status, item('instagram/posts/keep').format], ['production', 'story']);
  assert.deepEqual([item('instagram/posts/reel').status, item('instagram/posts/reel').format, item('instagram/posts/reel').kind], ['ready', 'reel', 'instagram']);
  assert.equal(item('stale').format, undefined);
  assert.equal(markVideo(root, 'bread/instagram/posts/keep', { status: 'published', url: 'https://www.instagram.com/p/x/' }), true);
  assert.ok(existsSync(path.join(root, 'bread', 'instagram', 'posts', 'keep', 'marked.json')));
  assert.equal(read(root).items.find((entry) => entry.video === 'instagram/posts/keep').status, 'published');
});

test('a post on its own belongs to its channel and is never moved', () => {
  const root = office({ 'workspace/channels/bread/profile.md': 'x', 'workspace/channels/bread/videos/keep/script.md': 'x', 'workspace/channels/bread/instagram/posts/keep-short-1/post.json': { format: 'image' } });
  const channel = path.join(root, 'workspace', 'channels', 'bread');
  assert.equal(channelOfVideo(path.join(channel, 'instagram', 'posts', 'keep-short-1')), channel);
  assert.equal(channelOfVideo(path.join(channel, 'videos', 'keep', 'instagram', 'a')), channel);
  assert.deepEqual(tidyChannel(root, channel), { moved: [], left: [] });
  assert.deepEqual(videoFolders(channel).map((video) => video.name), ['keep', 'instagram/posts/keep-short-1']);
});

test('a profile on Instagram alone is not asked for a rhythm of long videos', () => {
  const calendar = read(office({ 'solo/profile.md': 'x', 'solo/instagram/profile.md': 'x', 'tube/profile.md': 'x' }));
  assert.deepEqual(calendar.attention.filter((notice) => notice.kind === 'noRhythm').map((notice) => notice.channel), ['tube']);
});

test('Instagram keeps its own rhythm, and a post can get a fixed time', () => {
  const root = office({ 'bread/profile.md': 'x', 'bread/schedule.json': { days: ['tue'], time: '18:00', timezone: 'Europe/Istanbul' }, 'bread/instagram/posts/keep/publish.json': { title: 'Keep' } });
  const channel = path.join(root, 'bread');
  const post = path.join(channel, 'instagram', 'posts', 'keep');
  assert.equal(schedule('config', channel, '--platform', 'instagram', '--days', 'mon', '--time', '19:30', '--tz', 'Europe/Istanbul').status, 0);
  assert.deepEqual(JSON.parse(readFileSync(path.join(channel, 'schedule.json'))).days, ['tue']);
  assert.equal(schedule('set', channel, post).status, 0);
  const at = () => new Date(JSON.parse(readFileSync(path.join(post, 'publish.json'))).publishAt);
  assert.deepEqual([at().getUTCDay(), at().getUTCHours(), at().getUTCMinutes()], [1, 16, 30]);
  assert.equal(schedule('set', channel, post, '--date', '2027-02-03', '--time', '09:15').status, 0);
  assert.equal(at().toISOString(), '2027-02-03T06:15:00.000Z');
  assert.equal(schedule('set', channel, post, '--date', '2027-02-31').status, 1);
});

test('the checks know the limits of Instagram', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'post-'));
  assert.equal(levels(checkPost({ format: 'carousel', slides: [cover, { layout: 'text', title: 'Two' }] }, dir)), 0);
  assert.equal(levels(checkPost({ format: 'carousel', slides: [cover] }, dir)), 1);
  assert.equal(levels(checkPost({ format: 'carousel', slides: Array(11).fill(cover) }, dir)), 1);
  assert.equal(levels(checkPost({ format: 'image', slides: [{ layout: 'picture', title: 'x', image: 'missing.png' }] }, dir)), 1);
  assert.equal(levels(checkPost({ format: 'image', slides: [{ layout: 'fact', title: 'x' }] }, dir)), 1);
  assert.equal(levels(checkPost({ format: 'poster', slides: [] }, dir)), 1);
  const text = { caption: 'A line\n\n#bread #Bread', hashtags: ['bread', '#toast'], aiLabel: false };
  assert.equal(levels(checkPublish(text, { format: 'carousel' })), 0);
  assert.equal(levels(checkPublish({ ...text, hashtags: ['a', 'b', 'c', 'd', 'e'] }, { format: 'carousel' })), 1);
  assert.equal(levels(checkPublish({ ...text, aiLabel: undefined }, { format: 'carousel' })), 1);
  assert.equal(levels(checkPublish({ caption: '', aiLabel: false }, { format: 'story' })), 0);
  assert.equal(levels(checkPublish({ caption: 'x'.repeat(2201), aiLabel: false }, { format: 'image' })), 1);
});
