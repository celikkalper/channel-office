import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// The module reads its secrets folder when it loads, so it is pointed at a temporary one first.
const secrets = mkdtempSync(path.join(os.tmpdir(), 'office-secrets-'));
process.env.CHANNEL_OFFICE_SECRETS = secrets;
const youtube = await import('../src/youtube.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const farFuture = Date.now() + 3600_000;
const writeToken = (slug, extra = {}) => {
  mkdirSync(path.join(secrets, 'tokens'), { recursive: true });
  writeFileSync(path.join(secrets, 'tokens', `${slug}.json`), JSON.stringify({ access_token: `token-${slug}`, expires_at: farFuture, ...extra }));
};

test('each channel folder has its own token and connecting one does not touch another', async () => {
  writeToken('channel-a');
  writeToken('channel-b');
  assert.equal(await youtube.accessToken({ slug: 'channel-a' }), 'token-channel-a');
  assert.equal(await youtube.accessToken({ slug: 'channel-b' }), 'token-channel-b');
  youtube.rememberChannel('channel-a', { id: 'UC_A', title: 'Channel A' });
  const list = youtube.listConnections();
  assert.deepEqual(list.map((item) => [item.slug, item.channelId, item.title]), [['channel-a', 'UC_A', 'Channel A'], ['channel-b', null, null]]);
  assert.equal(await youtube.accessToken({ slug: 'channel-b' }), 'token-channel-b');
});

test('a channel without a connection is refused and the message names the folder', async () => {
  await assert.rejects(youtube.accessToken({ slug: 'no-such-channel' }), /connect "workspace\/channels\/no-such-channel"/);
});

test('connection names cannot escape the tokens folder', () => {
  for (const bad of ['../x', 'a/b', '..', '', '.hidden', 'a b']) assert.throws(() => youtube.tokenFileFor(bad), /Invalid channel name/);
  assert.ok(youtube.tokenFileFor('my-channel_2').startsWith(path.join(secrets, 'tokens')));
});

test('the older single connection can be moved to a channel and is left in place', async () => {
  assert.equal(youtube.hasLegacyConnection(), false);
  writeFileSync(path.join(secrets, 'youtube-token.json'), JSON.stringify({ access_token: 'legacy', expires_at: farFuture }));
  assert.equal(youtube.hasLegacyConnection(), true);
  youtube.adoptLegacyConnection('channel-c');
  assert.equal(await youtube.accessToken({ slug: 'channel-c' }), 'legacy');
  assert.equal(await youtube.accessToken(), 'legacy');
});

test('the command line lists connections and refuses a channel that has none', () => {
  writeFileSync(path.join(secrets, 'google-client.json'), JSON.stringify({ installed: { client_id: 'id', client_secret: 'secret' } }));
  const run = (...args) => spawnSync('node', [path.join(root, 'scripts', 'youtube.mjs'), ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, CHANNEL_OFFICE_SECRETS: secrets, OFFICE_LANG: 'en' },
  });
  const status = run('status');
  assert.equal(status.status, 0);
  assert.match(status.stdout, /channel-a → Channel A \(UC_A\)/);
  assert.match(status.stdout, /channel-b/);
  assert.match(status.stdout, /--use-current/);
  const missing = run('status', 'workspace/channels/never-connected');
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /connect "workspace\/channels\/never-connected"/);
  const outside = run('upload', '/tmp');
  assert.notEqual(outside.status, 0);
  assert.equal(existsSync(path.join(root, 'workspace', 'channels', 'never-connected')), false);
  // Secrets stay in the secrets folder only.
  assert.doesNotMatch(readFileSync(path.join(root, 'package.json'), 'utf8'), /access_token/);
});
