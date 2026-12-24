import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const secrets = mkdtempSync(path.join(tmpdir(), 'phone-secrets-'));
process.env.CHANNEL_OFFICE_SECRETS = secrets;
const { createPhone, parseReminders } = await import('../src/phone.js');
const { OfficeHub } = await import('../src/officeHub.js');
const { createOfficeServer } = await import('../src/server.js');

const HOUR = 3_600_000;
const start = Date.parse('2026-12-25T10:00:00Z');
const video = (id, hours, more = {}) => ({ id: `hatch/${id}`, channel: 'hatch', title: id, status: 'ready', at: hours === null ? null : new Date(start + hours * HOUR).toISOString(), kind: 'long', url: null, studio: null, ...more });

/** The part of ntfy the office uses: a message waits under its sequence id, the same id replaces it, DELETE takes it back. */
function ntfy() {
  const waiting = new Map();
  const now = [];
  const calls = [];
  let fault = null;
  const fetchImpl = async (url, { method, body }) => {
    if (fault) { const status = fault; if (status === 'offline') throw new TypeError('fetch failed'); return { ok: false, status }; }
    calls.push(method);
    if (method === 'DELETE') { waiting.delete(new URL(url).pathname.slice(1)); return { ok: true, status: 200 }; }
    const message = JSON.parse(body);
    if (message.delay) waiting.set(`${message.topic}/${message.sequence_id}`, message); else now.push(message);
    return { ok: true, status: 200 };
  };
  return { fetchImpl, waiting, now, calls, fail: (status) => { fault = status; }, list: () => [...waiting.values()].map((item) => [item.title, item.message.split('\n')[0], (Number(item.delay) * 1000 - start) / HOUR]) };
}
function setup(items, config = { language: 'en' }) {
  const dir = mkdtempSync(path.join(tmpdir(), 'phone-'));
  const files = { configFile: path.join(dir, 'config.json'), stateFile: path.join(dir, 'state.json') };
  writeFileSync(files.configFile, JSON.stringify(config));
  const box = { items, now: start };
  const service = ntfy();
  const phone = createPhone({ ...files, calendar: () => ({ channels: [{ slug: 'hatch', name: 'Hatch & Keep' }], items: box.items }), fetchImpl: service.fetchImpl, now: () => box.now });
  return { ...files, box, service, phone };
}

test('reminder times are read as minutes, wrong ones are refused', () => {
  assert.deepEqual(parseReminders('1h,1d'), [1440, 60]);
  assert.deepEqual(parseReminders('2g,3sa,30dk'), [2880, 180, 30]);
  for (const wrong of ['', 'soon', '-5', '3d', '1m', '1h,2h,3h,4h,5h']) assert.equal(parseReminders(wrong), null);
});

test('off by default; turning it on gives a code and hands over what is due within three days', async () => {
  const { phone, service, configFile } = setup([video('kraken', 30), video('mole', 200), video('old', -5), video('none', null), video('out', 40, { status: 'published' }), video('reel', 5, { kind: 'instagram' })]);
  await phone.sync();
  assert.deepEqual([phone.status(), service.calls.length], [{ on: false }, 0]);
  const details = await phone.change({ on: true });
  assert.match(details.code, /^framecrew-[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  assert.deepEqual(service.list(), [['Hatch & Keep: out in 1 day', 'kraken', 6], ['Hatch & Keep: out in 1 hour', 'kraken', 29], ['Hatch & Keep: out in 1 hour', 'reel [Instagram]', 4], ['Hatch & Keep: post it now', 'reel [Instagram]', 5]]);
  assert.equal(readFileSync(configFile, 'utf8').includes(details.code), false, 'the code stays out of the project');
  assert.equal(JSON.stringify(phone.status()).includes('framecrew-'), false);
});

test('only changes are sent; a moved video moves, one taken back goes, a far one comes when its time is near', async () => {
  const { phone, service, box } = setup([video('kraken', 30), video('mole', 120)]);
  await phone.change({ on: true, reminders: [60] });
  const sent = service.calls.length;
  await phone.sync();
  assert.equal(service.calls.length, sent);
  box.items = [video('kraken', 50, { status: 'scheduled' }), video('mole', 120)];
  await phone.sync();
  assert.deepEqual(service.list(), [['Hatch & Keep: out in 1 hour', 'kraken', 49]]);
  box.items = [video('mole', 120)];
  await phone.sync();
  assert.deepEqual(service.list(), []);
  box.now = start + 60 * HOUR;
  await phone.sync();
  assert.deepEqual(service.list(), [['Hatch & Keep: out in 1 hour', 'mole', 119]]);
  await phone.change({ on: false });
  assert.deepEqual([service.list(), phone.status()], [[], { on: false }]);
});

test('two offices use one code without touching each other; a new code moves what is planned', async () => {
  const one = setup([video('kraken', 30)]);
  const two = setup([video('kraken', 40)]);
  two.phone = createPhone({ configFile: two.configFile, stateFile: two.stateFile, calendar: () => ({ channels: [], items: two.box.items }), fetchImpl: one.service.fetchImpl, now: () => start });
  const first = await one.phone.change({ on: true, reminders: [60] });
  assert.equal((await two.phone.change({ on: true, reminders: [60] })).code, first.code);
  assert.equal(one.service.waiting.size, 2);
  two.box.items = [];
  await two.phone.sync();
  assert.equal(one.service.waiting.size, 1);
  // 1.18.0 kept the code itself in this file.
  writeFileSync(one.stateFile, JSON.stringify({ ...JSON.parse(readFileSync(one.stateFile, 'utf8')), code: first.code, codeMark: undefined }));
  const next = await one.phone.change({ on: true, renew: true });
  assert.notEqual(next.code, first.code);
  assert.deepEqual([...one.service.waiting.values()].map((item) => item.topic), [next.code]);
  for (const code of [first.code, next.code]) assert.equal(readFileSync(one.stateFile, 'utf8').includes(code), false, 'the code stays out of the project');
});

test('a problem is named and the next run finishes the work', async () => {
  const { phone, service } = setup([video('kraken', 30)]);
  service.fail('offline');
  assert.equal((await phone.change({ on: true })).problem, 'offline');
  service.fail(429);
  assert.equal((await phone.sync()).problem, 'busy');
  assert.equal((await phone.test()).problem, 'busy');
  service.fail(null);
  assert.deepEqual(await phone.sync(), { sent: 2, removed: 0, problem: null });
  assert.equal(phone.status().problem, null);
  assert.equal((await phone.test()).problem, null);
  assert.equal(await phone.change({ reminders: ['9d'] }), null);
});

test('a card nobody answers for three minutes reaches the phone, once', async () => {
  const { phone, service, box } = setup([], { language: 'tr' });
  await phone.change({ on: true });
  const job = [{ title: 'Kraken', events: [{ type: 'approval.requested', at: start, approval: { id: 'a' } }], pending: [{ id: 'a', title: 'Senaryo onayı' }] }];
  box.now = start + 60_000;
  assert.equal(await phone.askForAnswers(job), 0);
  box.now = start + 4 * 60_000;
  assert.equal(await phone.askForAnswers(job), 1);
  assert.equal(await phone.askForAnswers(job), 0);
  assert.deepEqual([service.now[0].title, service.now[0].message], ['Onayını bekliyor', 'Senaryo onayı\nKraken']);
  await phone.sync();
  assert.equal(await phone.askForAnswers(job), 0, 'still known after the reminders were written');
  await phone.change({ approvals: false });
  assert.equal(await phone.askForAnswers([{ ...job[0], events: [{ ...job[0].events[0], approval: { id: 'b' } }], pending: [{ id: 'b', title: 'x' }] }]), 0);
});

test('the office screen turns it on, changes it and sends a test', async () => {
  const { phone, configFile, service } = setup([video('kraken', 30)]);
  const server = createOfficeServer(new OfficeHub(), { phone, configFile, channelsRoot: mkdtempSync(path.join(tmpdir(), 'empty-')) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const at = `http://127.0.0.1:${server.address().port}`;
  const post = (place, body = {}) => fetch(`${at}${place}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    assert.deepEqual((await (await fetch(`${at}/calendar`)).json()).phone, { on: false });
    const on = await (await post('/phone', { on: true })).json();
    assert.ok(on.on && on.code);
    assert.equal((await post('/phone', { reminders: [1] })).status, 400);
    assert.deepEqual((await (await post('/phone', { reminders: [180], approvals: false })).json()).reminders, [180]);
    assert.equal((await (await fetch(`${at}/calendar`)).json()).phone.code, undefined);
    assert.deepEqual(await (await post('/phone/test')).json(), { problem: null });
    assert.equal(service.now.length, 1);
    assert.equal((await fetch(`${at}/phone`, { headers: { origin: 'https://evil.example' } })).status, 403);
  } finally { server.close(); }
});
