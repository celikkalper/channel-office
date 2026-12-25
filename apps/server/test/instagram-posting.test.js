import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

process.env.CHANNEL_OFFICE_SECRETS = mkdtempSync(path.join(tmpdir(), 'ig-secrets-'));
const { accountsOf, approvePost, fingerprint, listInstagram, postDue, postFolder, readPost, saveConnection } = await import('../src/instagram.js');
const { openFiles } = await import('../src/publicFiles.js');
const { askForSecret } = await import('../src/tokenPage.js');
const { readCalendar } = await import('../src/calendar.js');
const { createVersionStore } = await import('../src/versions.js');
const { remindersFor } = await import('../src/phone.js');

const start = Date.parse('2026-12-26T16:00:00Z');
const json = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(value)); };
saveConnection('hatch', { token: 'EAAsecret', account: { id: '17841', username: 'hatchfiles' } });

function reel(more = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'ig-'));
  const dir = path.join(root, 'hatch', 'videos', 'instagram', 'egg');
  mkdirSync(path.join(dir, 'output'), { recursive: true });
  writeFileSync(path.join(dir, 'output', 'video.mp4'), 'film');
  json(path.join(dir, 'publish.json'), { title: 'Egg', platform: 'instagram', text: { caption: 'An egg.\n\n#egg', hashtags: ['egg', '#dino'], aiLabel: true }, publishAt: new Date(start).toISOString(), ...more });
  return { root, dir };
}
function carousel(format = 'carousel', count = 3) {
  const root = mkdtempSync(path.join(tmpdir(), 'ig-'));
  const dir = path.join(root, 'hatch', 'instagram', 'posts', 'facts');
  mkdirSync(path.join(dir, 'output'), { recursive: true });
  const slides = Array.from({ length: count }, (_, at) => ({ alt: `Picture ${at + 1}` }));
  slides.forEach((_, at) => writeFileSync(path.join(dir, 'output', `0${at + 1}.jpg`), `jpg${at}`));
  json(path.join(dir, 'post.json'), { format, slides });
  json(path.join(dir, 'publish.json'), { title: 'Facts', platform: 'instagram', format, caption: 'Facts', hashtags: ['egg'], aiLabel: false, publishAt: new Date(start).toISOString() });
  return { root, dir };
}

/** The part of Meta's interface the office uses. */
function meta({ status = () => 'FINISHED', publish = null, upload = null } = {}) {
  const calls = [];
  const published = [];
  let count = 0;
  const reply = (body, code = 200) => new Response(JSON.stringify(body), { status: code });
  const fetchImpl = async (url, { method = 'GET', headers, body } = {}) => {
    const { hostname, pathname, searchParams } = new URL(url);
    const place = pathname.replace(/^\/(ig-api-upload\/)?v26\.0\//, '');
    const fields = body instanceof URLSearchParams ? Object.fromEntries(body) : {};
    assert.ok(!url.includes('secret'), 'the token is not in the address');
    assert.match(headers.authorization, /EAAsecret$/);
    calls.push({ hostname, method, place, fields, headers, ...(body instanceof Blob ? { sent: await body.text() } : {}) });
    if (hostname === 'rupload.facebook.com') return upload?.() ?? reply({ success: true });
    if (place.endsWith('content_publishing_limit')) return reply({ data: [{ quota_usage: 1, config: { quota_total: 50 } }] });
    if (place.endsWith('media_publish')) { const refused = publish?.(fields.creation_id, published); if (refused) return refused; published.push(fields.creation_id); return reply({ id: `m${published.length}` }); }
    if (method === 'POST') { count += 1; return reply({ id: `c${count}` }); }
    if (searchParams.get('fields') === 'permalink') return reply({ permalink: `https://www.instagram.com/p/${place}/` });
    return reply({ status_code: published.includes(place) ? 'PUBLISHED' : status(place) });
  };
  return { fetchImpl, calls, published };
}
const refusal = (error, code = 400) => new Response(JSON.stringify({ error }), { status: code });
const open = async (files) => ({ urls: files.map((_, at) => `https://x.trycloudflare.com/k/${at + 1}.jpg`), close: async () => { open.closed = (open.closed ?? 0) + 1; } });
const quick = { slug: 'hatch', open, wait: async () => {}, now: () => start };

test('a Reel goes from this computer straight to Meta, with its text and the AI label', async () => {
  const { dir } = reel();
  const { fetchImpl, calls, published } = meta();
  const { url } = await postFolder(dir, { ...quick, fetchImpl });
  const made = calls.find((call) => call.place === '17841/media').fields;
  assert.deepEqual(made, { media_type: 'REELS', upload_type: 'resumable', caption: 'An egg.\n\n#egg\n\n#dino', is_ai_generated: 'true' });
  const sent = calls.find((call) => call.hostname === 'rupload.facebook.com');
  assert.equal(sent.place, 'c1'); assert.equal(sent.sent, 'film'); assert.equal(sent.headers.file_size, '4'); assert.equal(sent.headers.offset, '0');
  assert.deepEqual(published, ['c1']);
  assert.equal(url, 'https://www.instagram.com/p/m1/');
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'posted.json'), 'utf8')).url, url);
  assert.ok(!existsSync(path.join(dir, 'posting.json')));
  await assert.rejects(postFolder(dir, { ...quick, fetchImpl }), { reason: 'already' });
});

test('a carousel keeps the order and the alternative texts; the address is closed afterwards', async () => {
  const { dir } = carousel();
  const { fetchImpl, calls, published } = meta();
  open.closed = 0;
  await postFolder(dir, { ...quick, fetchImpl });
  const made = calls.filter((call) => call.place === '17841/media').map((call) => call.fields);
  assert.equal(made.length, 4);
  assert.deepEqual(made[1], { image_url: 'https://x.trycloudflare.com/k/2.jpg', is_carousel_item: 'true', alt_text: 'Picture 2' });
  assert.deepEqual(made[3], { media_type: 'CAROUSEL', children: 'c1,c2,c3', caption: 'Facts\n\n#egg' });
  assert.deepEqual(published, ['c4']);
  assert.equal(open.closed, 1);
});

test('nothing goes out twice when the answer to publishing is lost', async () => {
  const { dir } = reel();
  let time = start;
  const lost = meta({ publish: (id, published) => { published.push(id); throw new TypeError('fetch failed'); } });
  await assert.rejects(postFolder(dir, { ...quick, now: () => time, fetchImpl: lost.fetchImpl }), { reason: 'offline' });
  await assert.rejects(postFolder(dir, { ...quick, now: () => time, fetchImpl: lost.fetchImpl }), { reason: 'running' });
  time += 5 * 60_000;
  const { notes } = await postFolder(dir, { ...quick, now: () => time, fetchImpl: lost.fetchImpl });
  assert.deepEqual(notes, ['found']);
  assert.equal(lost.published.length, 1);
  // Still in progress at Meta: stop, do not guess.
  const other = reel().dir;
  json(path.join(other, 'posting.json'), { step: 'unsure', at: start - 600_000, container: 'c9' });
  const busy = meta({ status: () => 'IN_PROGRESS' });
  await assert.rejects(postFolder(other, { ...quick, fetchImpl: busy.fetchImpl }), { reason: 'uncertain' });
  assert.equal(busy.published.length, 0);
});

test('stories that went out only in part are left to the user', async () => {
  const { dir } = carousel('story', 3);
  const half = meta({ publish: (id, published) => (published.length === 1 ? refusal({ code: 100, message: 'no' }) : null) });
  await assert.rejects(postFolder(dir, { ...quick, fetchImpl: half.fetchImpl }), { reason: 'partial' });
  await assert.rejects(postFolder(dir, { ...quick, now: () => start + 3_600_000, fetchImpl: half.fetchImpl }), { reason: 'partial' });
  assert.equal(half.published.length, 1);
});

test('two at the same time: only one posts', async () => {
  const { dir } = reel();
  const one = meta();
  const results = await Promise.allSettled([postFolder(dir, { ...quick, fetchImpl: one.fetchImpl }), postFolder(dir, { ...quick, fetchImpl: one.fetchImpl })]);
  assert.deepEqual(results.map((result) => result.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(one.published.length, 1);
});

test('what is missing is said before anything is sent', () => {
  assert.throws(() => readPost(reel({ text: { caption: 'x', hashtags: [] } }).dir), { reason: 'aiLabel' });
  assert.throws(() => readPost(reel({ text: { caption: '#a #b #c', hashtags: ['d', 'e', 'f'], aiLabel: true } }).dir), { reason: 'hashtags' });
  const { dir } = carousel();
  json(path.join(dir, 'post.json'), { format: 'carousel', slides: [{}, {}] });
  assert.throws(() => readPost(dir), { reason: 'notDrawn' });
});

test('the open office posts what was approved, at its time, and only unchanged', async () => {
  const { root, dir } = reel();
  approvePost(dir, start - 3_600_000);
  const folders = [{ slug: 'hatch', dir }];
  const { fetchImpl, published } = meta();
  const told = [];
  const options = { open, fetchImpl, wait: async () => {}, tell: async (what) => told.push(what) };
  const item = () => readCalendar(root, { now: start - 60_000 }).items[0];
  assert.deepEqual([item().status, item().auto], ['scheduled', true]);
  assert.deepEqual(remindersFor({ channels: [], items: [item()] }, { reminders: [60], language: 'en', now: start - 7_200_000 }).map((entry) => entry.key.split('|')[1]), ['60'], 'no "post it now" for a post the office makes itself');
  assert.equal(await postDue(folders, { ...options, now: () => start - 1000 }), 0);
  assert.equal(await postDue(folders, { ...options, now: () => start + 60_000 }), 1);
  assert.equal(await postDue(folders, { ...options, now: () => start + 120_000 }), 0);
  assert.equal(published.length, 1); assert.equal(told[0].url, 'https://www.instagram.com/p/m1/');
  assert.equal(item().status, 'published');

  const changed = reel();
  approvePost(changed.dir, start - 1000);
  writeFileSync(path.join(changed.dir, 'output', 'video.mp4'), 'another film');
  await postDue([{ slug: 'hatch', dir: changed.dir }], { ...options, now: () => start + 1000 });
  assert.equal(told.at(-1).reason, 'changed');
  const calendar = readCalendar(changed.root, { now: start + 2000 });
  assert.equal(calendar.items[0].status, 'notPosted'); assert.equal(calendar.attention[0].reason, 'changed');

  const late = reel();
  approvePost(late.dir, start - 1000);
  await postDue([{ slug: 'hatch', dir: late.dir }], { ...options, now: () => start + 4 * 3_600_000 });
  assert.equal(told.at(-1).reason, 'late');
  assert.equal(published.length, 1);
});

test('without internet it tries again a little later, a dead token stops at once', async () => {
  const { dir } = reel();
  approvePost(dir, start - 1000);
  const told = [];
  const run = (now, fetchImpl) => postDue([{ slug: 'hatch', dir }], { open, fetchImpl, wait: async () => {}, tell: async (what) => told.push(what), now: () => now });
  await run(start, async () => { throw new TypeError('fetch failed'); });
  assert.equal(told.length, 0);
  const { fetchImpl, calls } = meta();
  await run(start + 60_000, fetchImpl); assert.equal(calls.length, 0, 'not before five minutes');
  await run(start + 6 * 60_000, async () => refusal({ code: 190, message: 'expired' }, 401));
  assert.equal(told[0].reason, 'token');
});

test('going back to an earlier point does not forget that a post is out', async () => {
  const { root, dir } = reel();
  const store = createVersionStore({ channelsDir: root, dir: mkdtempSync(path.join(tmpdir(), 'ig-points-')) });
  const point = await store.save(dir);
  json(path.join(dir, 'posted.json'), { postedAt: new Date(start).toISOString() });
  await store.restore(point.id);
  assert.ok(existsSync(path.join(dir, 'posted.json')));
});

test('the token is kept outside the project and listed without it', () => {
  const file = path.join(process.env.CHANNEL_OFFICE_SECRETS, 'instagram', 'hatch.json');
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(listInstagram(), [{ slug: 'hatch', account: { id: '17841', username: 'hatchfiles' } }]);
});

test('the accounts of a token, also with the older login', async () => {
  const older = async (url) => (url.includes('assigned') ? refusal({ code: 100, message: 'unknown field' }) : new Response(JSON.stringify({ data: [{}, { instagram_business_account: { id: '5', username: 'x' } }] })));
  assert.deepEqual(await accountsOf('EAAsecret', older), [{ id: '5', username: 'x' }]);
  await assert.rejects(accountsOf('EAAsecret', async () => refusal({ code: 190 }, 401)), { reason: 'token' });
});

test('the page for the token asks again after a mistake and lets the user choose', async () => {
  let seen = null;
  const texts = { title: 'T', intro: 'I', label: 'L', button: 'B', safe: 'S', which: 'W', done: (label) => `Done ${label}`, close: 'C', timeout: 'late' };
  const post = (fields) => fetch(seen, { method: 'POST', body: new URLSearchParams(fields) }).then((response) => response.text());
  const answer = askForSecret({ texts, open: (url) => { seen = url; }, check: async (value) => { if (value !== 'EAAok') throw new Error('<wrong>'); return [{ id: '1', label: '@one' }, { id: '2', label: '@two' }]; } });
  while (!seen) await new Promise((resolve) => { setTimeout(resolve, 5); });
  assert.equal((await fetch(new URL('/', seen))).status, 404);
  assert.match(await post({ secret: 'no' }), /&#60;wrong/);
  const choices = await post({ secret: ' EAA\nok ' });
  assert.match(choices, /@two/); assert.ok(!choices.includes('EAAok'));
  assert.match(await post({ choice: '2' }), /Done @two/);
  assert.deepEqual(await answer, { secret: 'EAAok', choice: { id: '2', label: '@two' } });
});

test('only the named pictures can be reached, and only until it is closed', { skip: process.platform === 'win32' }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ig-tunnel-'));
  const program = path.join(dir, 'tunnel');
  const place = path.join(dir, 'port');
  writeFileSync(program, `#!/bin/sh\necho "$@" > ${place}\necho "https://api.trycloudflare.com" >&2\necho "https://some-words.trycloudflare.com" >&2\necho "INF Registered tunnel connection" >&2\nexec sleep 30\n`);
  chmodSync(program, 0o755);
  writeFileSync(path.join(dir, 'a.jpg'), 'picture');
  let local = null;
  const { urls, close } = await openFiles([path.join(dir, 'a.jpg')], { program, fetchImpl: (url, options) => { if (url.includes('dns-query')) return Promise.resolve(new Response('{"Answer":[{}]}')); local ??= readFileSync(place, 'utf8').match(/http:\/\/127\.0\.0\.1:\d+/)[0]; return fetch(local + new URL(url).pathname, options); } });
  assert.match(urls[0], /^https:\/\/some-words\.trycloudflare\.com\/[\w-]{24}\/1\.jpg$/);
  assert.equal(await fetch(local + new URL(urls[0]).pathname).then((response) => response.text()), 'picture');
  assert.equal((await fetch(`${local}/1.jpg`)).status, 404);
  await close();
  await assert.rejects(fetch(local));
});

test('the fingerprint follows files, text and label', () => {
  const { dir } = reel();
  const before = fingerprint(readPost(dir));
  json(path.join(dir, 'publish.json'), { text: { caption: 'Another.', aiLabel: true } });
  assert.notEqual(fingerprint(readPost(dir)), before);
});
