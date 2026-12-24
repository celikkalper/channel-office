import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { syncOffice } from '../../../scripts/notes.mjs';
import { shareVideo, tidyChannel } from '../../../scripts/videos.mjs';
import { overlaps } from '../src/officeHub.js';
import { createVersionStore } from '../src/versions.js';
import { findVideo, videoFolders } from '../src/videoFolders.js';

function office(files) {
  const root = mkdtempSync(path.join(tmpdir(), 'videos-'));
  for (const [name, value] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), typeof value === 'string' ? value : JSON.stringify(value));
  }
  return { root, channel: path.join(root, 'workspace', 'channels', 'hatch') };
}
const json = (...parts) => JSON.parse(readFileSync(path.join(...parts), 'utf8'));
const at = 'workspace/channels/hatch';

test('tidy moves the Shorts with their plan, restore points and vault notes, and nothing comes back', () => {
  const { root, channel } = office({
    [`${at}/videos/spino/script.md`]: 'long', [`${at}/videos/spino-short-1/script.md`]: 'one', [`${at}/videos/spino-short-1/scenes.json`]: { format: 'vertical' }, [`${at}/videos/spino-short-2/script.md`]: 'two',
    [`${at}/planned.json`]: [{ date: '2027-01-02', title: 'x', video: 'spino-short-1' }],
    'workspace/.versions/points/1.json': { id: '1', folder: 'hatch/videos/spino-short-1', files: {} }, 'workspace/.versions/points/2.json': { id: '2', folder: 'hatch/videos/spino', files: {} },
    'vault/.obsidian/app.json': '{}',
  });
  const obsidian = { vault: path.join(root, 'vault'), folder: 'Framecrew' };
  writeFileSync(path.join(root, 'workspace', 'office.config.json'), JSON.stringify({ obsidian }));
  syncOffice(root, obsidian);
  const busy = (folder) => folder.endsWith('spino-short-2');
  assert.deepEqual(tidyChannel(root, channel, { dry: true, busy }).moved, [{ from: 'spino-short-1', to: 'spino/shorts/spino-short-1' }]);
  assert.ok(existsSync(path.join(channel, 'videos', 'spino-short-1')), 'a dry run moves nothing');
  assert.deepEqual(tidyChannel(root, channel, { busy }), { moved: [{ from: 'spino-short-1', to: 'spino/shorts/spino-short-1' }], left: [{ from: 'spino-short-2', why: 'busy' }] });
  assert.deepEqual(videoFolders(channel).map((video) => [video.name, video.kind]), [['spino', 'long'], ['spino/shorts/spino-short-1', 'shorts'], ['spino-short-2', 'shorts']]);
  assert.equal(json(channel, 'planned.json')[0].video, 'spino/shorts/spino-short-1');
  assert.equal(json(root, 'workspace/.versions/points/1.json').folder, 'hatch/videos/spino/shorts/spino-short-1');
  assert.equal(json(root, 'workspace/.versions/points/2.json').folder, 'hatch/videos/spino');
  const next = syncOffice(root, obsidian);
  assert.deepEqual([next.copiedToVault, next.copiedToProject, next.conflicts], [[], [], []]);
  assert.equal(existsSync(path.join(channel, 'videos', 'spino-short-1')), false);
  assert.ok(existsSync(path.join(root, 'vault/Framecrew/hatch/videos/spino/shorts/spino-short-1/script.md')));
  assert.deepEqual(tidyChannel(root, channel).moved, [{ from: 'spino-short-2', to: 'spino/shorts/spino-short-2' }]);
});

test('a Short without its long video goes to videos/shorts, and nothing there is overwritten', () => {
  const { root, channel } = office({ [`${at}/videos/a-short-1/script.md`]: 'new', [`${at}/videos/shorts/a-short-1/script.md`]: 'old' });
  assert.deepEqual(tidyChannel(root, channel), { moved: [], left: [{ from: 'a-short-1', why: 'exists' }] });
  assert.equal(readFileSync(path.join(channel, 'videos/shorts/a-short-1/script.md'), 'utf8'), 'old');
});

test('share gives each platform the file and its own text, and keeps what was added there', () => {
  const { channel } = office({
    [`${at}/videos/shorts/egg/output/video.mp4`]: 'film', [`${at}/videos/shorts/egg/covers/cover-1.png`]: 'png',
    [`${at}/videos/shorts/egg/publish.json`]: { title: 'The egg #Shorts', platforms: { instagram: { caption: 'Look closer', hashtags: ['#egg', '#dino'] } } },
  });
  const source = path.join(channel, 'videos', 'shorts', 'egg');
  shareVideo(source, ['instagram', 'tiktok']);
  const reel = path.join(channel, 'videos', 'instagram', 'egg');
  assert.equal(readFileSync(path.join(reel, 'output', 'video.mp4'), 'utf8'), 'film');
  assert.deepEqual([json(reel, 'publish.json').title, json(reel, 'publish.json').madeFrom], ['The egg', 'videos/shorts/egg']);
  assert.match(readFileSync(path.join(reel, 'publish.md'), 'utf8'), /Look closer[\s\S]*#egg #dino/);
  writeFileSync(path.join(reel, 'publish.json'), JSON.stringify({ ...json(reel, 'publish.json'), publishAt: '2027-01-02T10:00:00Z' }));
  shareVideo(source, ['instagram']);
  assert.equal(json(reel, 'publish.json').publishAt, '2027-01-02T10:00:00Z');
  assert.throws(() => shareVideo(reel.replace('instagram', 'nothing'), ['tiktok']));
});

test('a Short shared from inside its long video stays inside it', () => {
  const { channel } = office({ [`${at}/videos/spino/script.md`]: 'x', [`${at}/videos/spino/shorts/spino-short-1/output/video.mp4`]: 'film', [`${at}/videos/spino/shorts/spino-short-1/publish.json`]: { title: 'S' } });
  shareVideo(path.join(channel, 'videos/spino/shorts/spino-short-1'), ['instagram', 'tiktok']);
  assert.deepEqual(videoFolders(channel).map((video) => video.name), ['spino', 'spino/shorts/spino-short-1', 'spino/instagram/spino-short-1', 'spino/tiktok/spino-short-1']);
  assert.equal(json(channel, 'videos/spino/instagram/spino-short-1/publish.json').madeFrom, 'videos/spino/shorts/spino-short-1');
  assert.equal(findVideo(videoFolders(channel), 'spino-short-1').name, 'spino/shorts/spino-short-1');
});

test('going back in a long video leaves its Shorts alone, and both can be worked on at once', async () => {
  const { root, channel } = office({ [`${at}/videos/spino/script.md`]: 'first' });
  const versions = createVersionStore({ channelsDir: path.dirname(channel), dir: path.join(root, '.versions') });
  const point = await versions.save('hatch/videos/spino');
  const short = path.join(channel, 'videos/spino/shorts/spino-short-1');
  mkdirSync(short, { recursive: true });
  writeFileSync(path.join(short, 'script.md'), 'short');
  writeFileSync(path.join(channel, 'videos/spino/script.md'), 'second');
  await versions.restore(point.id);
  assert.equal(readFileSync(path.join(channel, 'videos/spino/script.md'), 'utf8'), 'first');
  assert.equal(readFileSync(path.join(short, 'script.md'), 'utf8'), 'short');
  assert.deepEqual(Object.keys((await versions.save('hatch/videos/spino/shorts/spino-short-1')).files), ['script.md']);
  assert.equal(overlaps('hatch/videos/spino', 'hatch/videos/spino/shorts/spino-short-1'), false);
  assert.equal(overlaps('hatch', 'hatch/videos/spino/shorts/spino-short-1'), true);
  assert.equal(overlaps('hatch/videos/spino', 'hatch/videos/spino/assets'), true);
});
