import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { removeDrafts } from '../src/drafts.js';
import { createVersionStore } from '../src/versions.js';

const DAY = 86_400_000;
function office() {
  const root = mkdtempSync(path.join(tmpdir(), 'clean-'));
  const [channelsDir, dir] = [path.join(root, 'channels'), path.join(root, 'versions')];
  const video = path.join(channelsDir, 'hatch', 'videos', 'egg');
  mkdirSync(path.join(video, 'output'), { recursive: true });
  let time = 1_800_000_000_000;
  return { dir, video, store: createVersionStore({ channelsDir, dir, now: () => time }), later: (ms) => { time += ms; }, write: (name, text) => writeFileSync(path.join(video, name), text), read: (name) => readFileSync(path.join(video, name), 'utf8'), objects: () => readdirSync(path.join(dir, 'objects')).length };
}

test('finished renders are not kept, and going back leaves them where they are', async () => {
  const { store, video, write, read } = office();
  write('script.md', 'one'); write('output/video.mp4', 'film 1'); write('output/captions.srt', 'a');
  const point = await store.save(video);
  assert.deepEqual(Object.keys(point.files).sort(), ['output/captions.srt', 'script.md']);
  write('script.md', 'two'); write('output/video.mp4', 'film 2'); write('output/video-draft.mp4', 'draft');
  await store.restore(point.id);
  assert.equal(read('script.md'), 'one'); assert.equal(read('output/video.mp4'), 'film 2'); assert.equal(read('output/video-draft.mp4'), 'draft');
});

test('cleaning takes renders of older versions and old points, never the newest point of a folder', async () => {
  const { dir, store, video, write, read, later, objects } = office();
  write('script.md', 'one');
  const first = await store.save(video);
  later(40 * DAY); write('script.md', 'two');
  const second = await store.save(video);
  // As 1.21.0 wrote it: with the render inside.
  const file = path.join(dir, 'points', `${second.id}.json`);
  writeFileSync(path.join(dir, 'objects', 'a'.repeat(64)), 'film');
  writeFileSync(file, JSON.stringify({ ...second, files: { ...second.files, 'output/video.mp4': { hash: 'a'.repeat(64), size: 4 } } }));
  assert.ok(await store.clean() > 0);
  assert.deepEqual(store.list(video).map((point) => point.id), [second.id]);
  assert.equal(objects(), 1);
  later(90 * DAY); await store.clean();
  assert.equal(store.list(video).length, 1);
  write('script.md', 'three'); await store.restore(second.id);
  assert.equal(read('script.md'), 'two');
  assert.ok(!existsSync(path.join(dir, 'points', `${first.id}.json`)));
});

test('a point that cannot be read stops the cleaning, and saving at the same time loses nothing', async () => {
  const { dir, store, video, write, objects } = office();
  write('script.md', 'one');
  const [point] = await Promise.all([store.save(video), store.clean(), store.save(video, { reason: 'manual' }), store.clean()]);
  assert.ok(existsSync(path.join(dir, 'objects', point.files['script.md'].hash)));
  writeFileSync(path.join(dir, 'objects', 'b'.repeat(64)), 'unknown');
  writeFileSync(path.join(dir, 'points', '1800000000001-abcdef.json'), '{broken');
  assert.equal(await store.clean(), 0); assert.equal(objects(), 2);
});

test('the draft goes once the video is public, everything else stays', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'drafts-'));
  const make = (name, files) => { const dir = path.join(root, 'hatch', 'videos', name); mkdirSync(path.join(dir, 'output'), { recursive: true }); for (const [file, text] of Object.entries(files)) writeFileSync(path.join(dir, file), text); return (file) => existsSync(path.join(dir, file)); };
  const [draft, final] = ['output/video-draft.mp4', 'output/video.mp4'];
  const marked = JSON.stringify({ status: 'published', markedAt: '2026-12-20T10:00:00Z' });
  const out = make('out', { [draft]: 'draft', [final]: 'film', 'marked.json': marked });
  const waiting = make('waiting', { [draft]: 'draft', [final]: 'film', 'publish.json': '{"title":"Waiting"}' });
  const onlyDraft = make('only-draft', { [draft]: 'draft', 'marked.json': marked });
  assert.equal(removeDrafts(root), 5);
  assert.deepEqual([out(draft), out(final), waiting(draft), onlyDraft(draft)], [false, true, true, true]);
});
