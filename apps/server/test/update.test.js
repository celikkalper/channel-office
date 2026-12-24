import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { autoSync, syncNotes } from '../../../scripts/notes.mjs';
import { updateCode } from '../../../scripts/update.mjs';
import { createUpdateCheck, isNewer } from '../src/updates.js';

const temp = (name) => mkdtempSync(path.join(tmpdir(), `${name}-`));
const write = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
const read = (file) => readFileSync(file, 'utf8');
const lines = (change = {}) => Array.from({ length: 30 }, (_, index) => change[index] ?? `line ${index}`).join('\n') + '\n';

/** An "official" repository with a clone that is one version behind. */
function twoVersions(newFiles) {
  const official = temp('official');
  const mine = path.join(temp('mine'), 'office');
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  git(official, 'init', '-q', '-b', 'main');
  write(path.join(official, 'render.mjs'), lines());
  write(path.join(official, 'package-lock.json'), lines());
  git(official, 'add', '-A');
  git(official, 'commit', '-qm', 'one');
  git(official, 'clone', '-q', official, mine);
  for (const [name, text] of Object.entries(newFiles)) write(path.join(official, name), text);
  git(official, 'add', '-A');
  git(official, 'commit', '-qm', 'two');
  return { mine, git: (...args) => git(mine, ...args), newest: git(official, 'rev-parse', 'HEAD') };
}

test('an untouched folder is updated, a second time there is nothing to do', async () => {
  const { mine, git, newest } = twoVersions({ 'render.mjs': lines({ 2: 'new' }) });
  assert.equal((await updateCode(mine)).status, 'updated');
  assert.equal(git('rev-parse', 'HEAD'), newest);
  let asked = false;
  assert.equal((await updateCode(mine, { before: async () => { asked = true; return true; } })).status, 'current');
  assert.equal(asked, false);
});

test('changes made in the folder are kept', async () => {
  const { mine, git, newest } = twoVersions({ 'render.mjs': lines({ 2: 'new' }) });
  write(path.join(mine, 'render.mjs'), lines({ 25: 'my 2K' }));
  assert.deepEqual(await updateCode(mine), { status: 'updated', kept: true });
  assert.equal(read(path.join(mine, 'render.mjs')), lines({ 2: 'new', 25: 'my 2K' }));
  assert.equal(git('rev-parse', 'HEAD'), newest);
  assert.equal(git('stash', 'list'), '');
});

test('when the same lines changed, the folder is left exactly as it was', async () => {
  const { mine, git } = twoVersions({ 'render.mjs': lines({ 2: 'new' }), 'other.mjs': 'x' });
  const start = git('rev-parse', 'HEAD');
  write(path.join(mine, 'render.mjs'), lines({ 2: 'mine' }));
  assert.deepEqual(await updateCode(mine), { status: 'conflict', files: ['render.mjs'] });
  assert.equal(read(path.join(mine, 'render.mjs')), lines({ 2: 'mine' }));
  assert.equal(git('rev-parse', 'HEAD'), start);
  assert.equal(git('stash', 'list'), '');
  assert.equal(existsSync(path.join(mine, 'other.mjs')), false);
});

test('package-lock.json never stops an update, and other changes stay', async () => {
  const { mine, git } = twoVersions({ 'package-lock.json': lines({ 2: 'new' }) });
  write(path.join(mine, 'package-lock.json'), lines({ 2: 'npm wrote this' }));
  write(path.join(mine, 'render.mjs'), lines({ 25: 'my 2K' }));
  assert.equal((await updateCode(mine)).status, 'updated');
  assert.equal(read(path.join(mine, 'package-lock.json')), lines({ 2: 'new' }));
  assert.equal(read(path.join(mine, 'render.mjs')), lines({ 25: 'my 2K' }));
  assert.equal(git('stash', 'list'), '');
});

test('a file of the user\'s own in the way is not overwritten', async () => {
  const { mine } = twoVersions({ 'extra.mjs': 'official' });
  write(path.join(mine, 'extra.mjs'), 'mine');
  write(path.join(mine, 'render.mjs'), lines({ 25: 'my 2K' }));
  const result = await updateCode(mine);
  assert.equal(result.status, 'failed');
  assert.match(result.detail, /extra\.mjs/);
  assert.equal(read(path.join(mine, 'extra.mjs')), 'mine');
  assert.equal(read(path.join(mine, 'render.mjs')), lines({ 25: 'my 2K' }));
});

test('nothing changes when the office cannot be closed', async () => {
  const { mine, git } = twoVersions({ 'render.mjs': lines({ 2: 'new' }) });
  const start = git('rev-parse', 'HEAD');
  assert.equal((await updateCode(mine, { before: async () => false })).status, 'stopped');
  assert.equal(git('rev-parse', 'HEAD'), start);
});

test('the screen hears only of a newer version, and not when the check is off', async () => {
  assert.equal(isNewer('1.13.0', '1.9.9'), true);
  assert.equal(isNewer('1.13.0', '1.13.0'), false);
  assert.equal(isNewer('1.12.9', '1.13.0'), false);
  assert.equal(isNewer('nonsense', '1.0.0'), false);
  let asked = 0;
  const ask = async () => { asked += 1; return { ok: true, json: async () => ({ tag_name: 'v2.0.0' }) }; };
  const check = createUpdateCheck({ version: '1.13.0', ask });
  await check.check();
  await check.check();
  assert.deepEqual([check.newer(), asked], ['2.0.0', 1]);
  const off = createUpdateCheck({ version: '1.13.0', ask, enabled: () => false });
  await off.check();
  assert.deepEqual([off.newer(), asked], [null, 1]);
  const offline = createUpdateCheck({ version: '1.13.0', ask: async () => { throw new Error('offline'); } });
  await offline.check();
  assert.equal(offline.newer(), null);
});

test('a note deleted on one side does not come back, an emptied vault is filled again', () => {
  const [project, vault] = [temp('p'), temp('v')];
  for (const name of ['plan', 'old']) write(path.join(project, 'ch', `${name}.md`), name);
  const first = syncNotes(project, vault, {});
  const withoutOld = temp('v');
  write(path.join(withoutOld, 'ch', 'plan.md'), 'plan');
  const second = syncNotes(project, withoutOld, first.state);
  assert.deepEqual([second.copiedToVault, second.copiedToProject], [[], []]);
  assert.ok(existsSync(path.join(project, 'ch', 'old.md')));
  write(path.join(project, 'ch', 'old.md'), 'changed');
  assert.deepEqual(syncNotes(project, withoutOld, second.state).copiedToVault, ['ch/old.md']);
  assert.equal(syncNotes(project, temp('v'), first.state).copiedToVault.length, 2);
});

test('the open office waits for a note that is being written, and names the copies to compare', () => {
  const [office, vault] = [temp('office'), temp('vault')];
  const mine = path.join(office, 'workspace', 'channels', 'ch', 'plan.md');
  const theirs = path.join(vault, 'Framecrew', 'ch', 'plan.md');
  const old = (file) => utimesSync(file, new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
  assert.equal(autoSync(office), null);
  write(path.join(office, 'workspace', 'office.config.json'), JSON.stringify({ obsidian: { vault } }));
  write(mine, 'plan');
  assert.equal(autoSync(office), null); // not a vault (yet), e.g. its drive is away
  mkdirSync(path.join(vault, '.obsidian'));
  autoSync(office);
  assert.equal(existsSync(theirs), false);
  old(mine);
  autoSync(office);
  assert.equal(read(theirs), 'plan');
  for (const text of ['one', 'two']) {
    write(mine, `office ${text}`); old(mine);
    write(theirs, `vault ${text}`); old(theirs);
    autoSync(office);
    old(theirs);
  }
  const { toCompare } = autoSync(office);
  assert.deepEqual(toCompare, ['ch/plan (vault 2).md', 'ch/plan (vault).md']);
  assert.equal(read(path.join(vault, 'Framecrew', 'ch', 'plan (vault).md')), 'vault one');
});
