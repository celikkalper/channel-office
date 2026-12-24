// Brings this folder to the newest version, keeping the changes made in it.
//   npm run update     (or double-click update-office.cmd on Windows)
// 1. downloads the new version  2. closes the office  3. puts local changes aside, applies the version, puts them back
// 4. installs packages and refreshes the AI tool's files  5. opens the office again if it was open
// If a local change and the new version touch the same lines, everything is put back as it was and the files are named.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPorts } from '../apps/server/src/ports.js';
import { msg } from './lang.mjs';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The git part. Returns { status: 'current' | 'updated' | 'conflict' | 'failed', files?, detail? }; before() runs only when there is something to apply. */
export async function updateCode(root, { before = async () => true } = {}) {
  // A name is needed to put changes aside; the user's own git settings are not touched.
  const run = (...args) => spawnSync('git', ['-c', 'user.name=Framecrew', '-c', 'user.email=framecrew@localhost', '-c', 'core.quotepath=off', ...args], { cwd: root, encoding: 'utf8', windowsHide: true });
  const git = (...args) => run(...args).stdout?.trim() ?? '';
  const failed = (result) => ({ status: 'failed', detail: `${result.stderr ?? ''}${result.stdout ?? ''}`.trim() || String(result.error?.message ?? '') });
  const fetched = run('fetch', '--quiet', 'origin');
  if (fetched.status !== 0) return failed(fetched);
  const target = git('rev-parse', '--verify', '--quiet', '@{upstream}') || git('rev-parse', '--verify', '--quiet', 'origin/main');
  if (!target) return { status: 'failed', detail: 'origin/main not found' };
  if (run('merge-base', '--is-ancestor', target, 'HEAD').status === 0) return { status: 'current' };
  if (git('diff', '--name-only', '--diff-filter=U')) return { status: 'failed', detail: msg('Yarım kalmış bir git birleştirmesi var.', 'There is an unfinished git merge.') };
  if (!await before()) return { status: 'stopped' };

  const start = git('rev-parse', 'HEAD');
  const dirty = Boolean(git('status', '--porcelain', '--untracked-files=no'));
  if (dirty) {
    const aside = run('stash', 'push', '--message', 'framecrew update');
    if (aside.status !== 0) return failed(aside);
  }
  const merged = run('merge', '--no-edit', target);
  if (merged.status !== 0) {
    const files = git('diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean);
    run('merge', '--abort');
    if (dirty) run('stash', 'pop');
    return files.length ? { status: 'conflict', files } : failed(merged);
  }
  if (!dirty) return { status: 'updated' };
  const back = run('stash', 'pop');
  if (back.status === 0) return { status: 'updated', kept: true };
  const files = git('diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean);
  // package-lock.json is written by npm install, which runs right after this.
  const real = files.filter((file) => path.posix.basename(file) !== 'package-lock.json');
  if (files.length && !real.length) {
    run('checkout', 'HEAD', '--', ...files);
    run('reset', '--quiet');
    run('stash', 'drop', '--quiet');
    return { status: 'updated', kept: true };
  }
  // The changes are still in the stash: go back to the old version and put them where they were.
  run('reset', '--hard', '--quiet', start);
  const restored = run('stash', 'pop');
  if (restored.status !== 0) return failed(restored);
  return real.length ? { status: 'conflict', files: real } : failed(back);
}

const versionOf = (root) => JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;

async function main(root) {
  if (!existsSync(path.join(root, '.git'))) {
    console.log(msg('Bu klasör git ile indirilmemiş, kendiliğinden güncellenemez. Yeni sürümü indir: https://github.com/celikkalper/framecrew/releases', 'This folder was not downloaded with git, so it cannot update itself. Download the new version: https://github.com/celikkalper/framecrew/releases'));
    return 1;
  }
  const from = versionOf(root);
  const server = `http://127.0.0.1:${readPorts(root).server}`;
  // Windows may write the same folder with other capitals.
  const plain = (value) => (process.platform === 'win32' ? path.resolve(value ?? '').toLowerCase() : path.resolve(value ?? ''));
  const samePath = (value) => plain(value) === plain(root);
  const isOpen = () => fetch(`${server}/health`, { signal: AbortSignal.timeout(2000) }).then((response) => response.json()).then((health) => samePath(health.root)).catch(() => false);
  let wasOpen = false;
  const before = async () => {
    try {
      const { pid, video } = JSON.parse(readFileSync(path.join(root, 'apps', 'render', '.cache', 'render.lock'), 'utf8'));
      let alive = true;
      try { process.kill(pid, 0); } catch (error) { alive = error.code === 'EPERM'; }
      if (alive) { console.log(msg(`Şu an bir video render ediliyor (${video}). Bitince yeniden dene.`, `A video is rendering right now (${video}). Try again when it is done.`)); return false; }
    } catch { /* nothing is rendering */ }
    wasOpen = await isOpen();
    if (!wasOpen) return true;
    const closed = await fetch(`${server}/shutdown`, { method: 'POST', signal: AbortSignal.timeout(2000) }).catch(() => null);
    if (closed?.status === 409) { console.log(msg('Birden fazla iş sürüyor. Önce işleri bitir ya da ofisi kapat, sonra yeniden dene.', 'Several jobs are running. Finish them or close the office first, then try again.')); return false; }
    for (let attempt = 0; attempt < 20 && await isOpen(); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 250));
    await new Promise((resolve) => setTimeout(resolve, 2000)); // the screen's process lets go of its files a moment later
    return true;
  };
  const npm = (...args) => spawnSync('npm', args, { cwd: root, stdio: 'inherit', shell: true, windowsHide: true }).status === 0;

  console.log(msg('Yeni sürüm aranıyor...', 'Looking for a new version...'));
  const result = await updateCode(root, { before });
  const reopen = () => { if (wasOpen) npm('run', 'office'); };
  if (result.status === 'stopped') return 1;
  if (result.status === 'current') { console.log(msg(`Zaten güncel: v${from}`, `Already up to date: v${from}`)); return 0; }
  if (result.status === 'conflict') {
    console.log(msg('Güncelleme uygulanmadı; klasör eskisi gibi duruyor. Şu dosyaları sen de değiştirmişsin, yeni sürüm de aynı satırları değiştiriyor:', 'The update was not applied; the folder is as it was. You changed these files and the new version changes the same lines:'));
    for (const file of result.files) console.log(`  - ${file}`);
    console.log(msg('Sohbete şunu yaz: "Ofisi güncelle, benim değişikliklerimi yeni sürümle birleştir"', 'Write in the chat: "Update office and merge my changes with the new version"'));
    reopen();
    return 1;
  }
  if (result.status === 'failed') { console.log(`${msg('Güncellenemedi:', 'Could not update:')}\n${result.detail}`); reopen(); return 1; }

  if (result.kept) console.log(msg('Bu klasörde yaptığın değişiklikler korundu.', 'The changes you made in this folder were kept.'));
  if (!npm('run', 'setup')) { console.log(msg('Paketler kurulamadı. "npm run setup" komutunu yeniden dene.', 'The packages could not be installed. Try "npm run setup" again.')); return 1; }
  const { platform } = (() => { try { return JSON.parse(readFileSync(path.join(root, 'workspace', 'office.config.json'), 'utf8')); } catch { return {}; } })();
  const other = ['gemini', 'antigravity', 'codex'].includes(platform);
  if (other) npm('run', `setup:${platform}`);
  reopen();
  console.log(msg(`\nGüncellendi: v${from} -> v${versionOf(root)}`, `\nUpdated: v${from} -> v${versionOf(root)}`));
  console.log(other ? msg('Açık sohbeti kapatıp yeni bir sohbet başlat.', 'Close the open chat and start a new one.')
    : msg('Son adım: sohbete "Ofisi güncelle" yaz (ajan dosyalarını yeniler), sonra yeni bir sohbet başlat.', 'Last step: write "Update office" in the chat (it refreshes the agent files), then start a new chat.'));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main(here));
