import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

test('a command that goes through a shell gets its folder as cwd, never as an argument', () => {
  // The shell joins the arguments with spaces, so "C:\\Youtube Ofis" would become two of them.
  const lines = ['scripts', 'apps/render'].flatMap((dir) => readdirSync(path.join(root, dir)).filter((name) => name.endsWith('.mjs'))
    .flatMap((name) => readFileSync(path.join(root, dir, name), 'utf8').split('\n').filter((line) => /shell:/.test(line)).map((line) => ({ name, line }))));
  assert.ok(lines.length >= 4);
  for (const { name, line } of lines) {
    const args = /\((?:'npm'|[^,]+), (\[[^\]]*\]|args)/.exec(line)?.[1] ?? line;
    assert.ok(/cwd:/.test(line) && !/--prefix|Dir\b|root|path\./.test(args), `${name}: ${line.trim()}`);
  }
});

test('the commands work in a folder with spaces and other letters in its name', () => {
  const home = path.join(mkdtempSync(path.join(tmpdir(), 'spaces-')), 'Youtube Ofis (yeni) ığü');
  mkdirSync(path.join(home, 'apps'), { recursive: true });
  for (const name of ['scripts', 'setup', 'package.json', 'CLAUDE.md']) cpSync(path.join(root, name), path.join(home, name), { recursive: true });
  cpSync(path.join(root, 'apps/server/src'), path.join(home, 'apps/server/src'), { recursive: true });
  cpSync(path.join(root, 'apps/server/package.json'), path.join(home, 'apps/server/package.json'));
  symlinkSync(path.join(root, 'apps/server/node_modules'), path.join(home, 'apps/server/node_modules'), 'junction');
  const channel = path.join(home, 'workspace/channels/kanal');
  mkdirSync(path.join(channel, 'videos/kraken'), { recursive: true });
  cpSync(path.join(root, 'CLAUDE.md'), path.join(channel, 'profile.md'));
  const run = (script, ...args) => { const result = spawnSync(process.execPath, [path.join(home, 'scripts', script), ...args], { cwd: home, encoding: 'utf8' }); assert.equal(result.status, 0, `${script}: ${result.stderr}`); return result.stdout; };
  for (const target of ['gemini', 'antigravity', 'codex']) run('setup-target.mjs', target);
  run('schedule.mjs', 'config', channel, '--days', 'tue', '--time', '18:00', '--tz', 'Europe/Istanbul');
  assert.match(run('videos.mjs', 'list', channel), /videos\/kraken/);
  // The hooks these tools run go through a shell, so the script's path has to stand in quotes.
  const { hooks } = JSON.parse(readFileSync(path.join(home, '.gemini/settings.json'), 'utf8'));
  for (const command of [hooks.SessionStart, hooks.BeforeTool].map((list) => list.at(-1).hooks[0].command)) assert.match(command, /"[^"]*Youtube Ofis[^"]*hook-forward\.mjs"/);
});
