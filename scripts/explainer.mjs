// Explainer Video styles (doorlessai/explainer-video, MIT): 132 code-drawn 3D and animation templates (Three.js and Canvas).
// They are made as short silent clips (mp4) that a scene uses as its `visual`, so they cost no image or video credits.
//   npm run explainer -- add                      download the engine into apps/render/packs/explainer-video and install it
//   npm run explainer -- update                   pull the newest version
//   npm run explainer -- list [words]             categories and styles (words filter the list)
//   npm run explainer -- info <style>             the style's own description file
//   npm run explainer -- sample <style> <out.mp4> [--aspect 16:9|9:16]   render the style's demo film (placeholder text, for looking)
//   npm run explainer -- check <project> [--aspect 16:9|9:16|both]       layout check of a project the agent wrote
//   npm run explainer -- build <project> <out.mp4> [--aspect 16:9|9:16] [--fps 30]   render a project silently
//   npm run explainer -- skill                    where the engine's own instructions (SKILL.md) are
// A "project" is a folder with an index.html written for one video (see SKILL.md, step 3). Voice and music stay with the office's own agents.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const engineDir = process.env.EXPLAINER_DIR ?? path.join(root, 'apps', 'render', 'packs', 'explainer-video');
const indexDir = process.env.PACKS_INDEX_DIR ?? path.join(root, 'workspace', 'packs');
const indexFile = path.join(indexDir, 'explainer.md');
export const SOURCE = 'https://github.com/doorlessai/explainer-video.git';

const fail = (text) => { console.error(text); process.exit(1); };

/** Rows of styles/INDEX.md as [{ id, title, category, bestFor, bgm }]. The channel names in the "benchmark" column are left out on purpose. */
export function parseIndex(text) {
  const items = [];
  let category = '';
  for (const line of text.split('\n')) {
    const heading = line.match(/^##\s+\d+\s*·\s*(.+?)(?:\s*\(|$)/);
    if (heading) { category = heading[1].trim(); continue; }
    const row = line.match(/^\|\s*\d+\s*\|\s*\[`([a-z0-9-]+)`\][^|]*\|\s*\*\*(.+?)\*\*(?:<br>[^|]*)?\|\s*([^|]*)\|\s*([^|]*)\|\s*`?([^`|]*?)`?\s*\|/);
    if (row) items.push({ id: row[1], title: row[2].trim(), category, demo: row[3].trim().replace(/^\*|\*$/g, ''), bestFor: row[4].trim(), bgm: row[5].trim() });
  }
  return items;
}

const need = () => { if (!existsSync(path.join(engineDir, 'core', 'cli.mjs'))) fail(msg('Önce indir: npm run explainer -- add', 'Download it first: npm run explainer -- add')); };
const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: 'inherit' });
const items = () => { need(); return parseIndex(readFileSync(path.join(engineDir, 'styles', 'INDEX.md'), 'utf8')); };

function writeIndex() {
  const list = items();
  mkdirSync(indexDir, { recursive: true });
  const lines = ['# Explainer Video styles (code-drawn, silent clips)', '', 'Look at one: npm run explainer -- info <style>  ·  sample: npm run explainer -- sample <style> <out.mp4>', '',
    ...list.map((item) => `- \`explainer/${item.id}\` | ${item.title} | ${item.category} | ${item.bestFor}`)];
  writeFileSync(indexFile, `${lines.join('\n')}\n`);
  return list.length;
}

const option = (args, name, fallback) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] ? args[at + 1] : fallback; };
const aspectOf = (args) => { const aspect = option(args, '--aspect', '16:9'); if (!['16:9', '9:16', 'both'].includes(aspect)) fail(msg('--aspect: 16:9, 9:16 ya da both', '--aspect: 16:9, 9:16 or both')); return aspect; };
const run = (file, args) => { const result = spawnSync(process.execPath, [path.join(engineDir, file), ...args], { cwd: engineDir, stdio: 'inherit' }); if (result.status !== 0) process.exit(result.status ?? 1); };
const absolute = (file) => path.resolve(process.cwd(), file);

function addEngine() {
  if (!existsSync(path.join(engineDir, '.git'))) {
    mkdirSync(path.dirname(engineDir), { recursive: true });
    git(['clone', '--depth', '1', SOURCE, engineDir]);
  }
  console.log(msg('Explainer Video paketleri kuruluyor (birkaç dakika sürebilir)...', 'Installing the Explainer Video packages (this can take a few minutes)...'));
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['--prefix', engineDir, 'install', '--no-audit', '--no-fund'], { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, PUPPETEER_SKIP_DOWNLOAD: '1' } });
  console.log(msg(`${writeIndex()} stil dizinlendi: workspace/packs/explainer.md`, `${writeIndex()} styles indexed: workspace/packs/explainer.md`));
}

function main(argv) {
  const [command, ...rest] = argv;
  const args = rest.filter((item, index) => !item.startsWith('--') && !(index > 0 && rest[index - 1].startsWith('--')));
  switch (command) {
    case 'add': {
      // --soft (used by npm run setup): a failure only prints a note, so a missing network or git never breaks the setup.
      if (rest.includes('--soft') && existsSync(path.join(engineDir, 'node_modules', 'three')) && existsSync(indexFile)) return;
      try { addEngine(); } catch (error) {
        if (!rest.includes('--soft')) throw error;
        console.log(msg('Explainer Video kurulamadı (ofis yine çalışır). Sonra dene: npm run explainer -- add', 'Explainer Video could not be installed (the office still works). Try later: npm run explainer -- add'));
      }
      return;
    }
    case 'update': {
      need();
      git(['pull', '--ff-only'], engineDir);
      console.log(msg(`${writeIndex()} stil dizinlendi.`, `${writeIndex()} styles indexed.`));
      return;
    }
    case 'list': {
      const words = args.map((word) => word.toLowerCase());
      const found = items().filter((item) => words.every((word) => `${item.id} ${item.title} ${item.category} ${item.bestFor}`.toLowerCase().includes(word)));
      let category = '';
      for (const item of found) {
        if (item.category !== category) { category = item.category; console.log(`\n${category}`); }
        console.log(`  ${item.id} - ${item.title} (${item.bestFor})`);
      }
      if (!found.length) console.log(msg('Eşleşen stil yok.', 'No style matches.'));
      return;
    }
    case 'info': {
      need();
      const file = path.join(engineDir, 'styles', args[0] ?? '', 'STYLE.md');
      if (!args[0] || !/^[a-z0-9-]+$/.test(args[0]) || !existsSync(file)) fail(msg('Bilinmeyen stil. Liste: npm run explainer -- list', 'Unknown style. List: npm run explainer -- list'));
      console.log(readFileSync(file, 'utf8'));
      return;
    }
    case 'sample': {
      need();
      const [style, out] = args;
      if (!style || !out || !/^[a-z0-9-]+$/.test(style) || !existsSync(path.join(engineDir, 'styles', style))) fail(msg('Biçim: sample <stil> <çıktı.mp4>', 'Use: sample <style> <out.mp4>'));
      mkdirSync(path.dirname(absolute(out)), { recursive: true });
      run(path.join('core', 'cli.mjs'), ['render', style, '--out', absolute(out), '--aspect', aspectOf(rest)]);
      return;
    }
    case 'check': {
      need();
      if (!args[0] || !existsSync(absolute(args[0]))) fail(msg('Proje klasörü bulunamadı.', 'Project folder not found.'));
      run(path.join('core', 'render', 'readcheck.mjs'), [absolute(args[0]), '--aspect', aspectOf(rest)]);
      return;
    }
    case 'build': {
      need();
      const [project, out] = args;
      if (!project || !out || !existsSync(absolute(project))) fail(msg('Biçim: build <proje> <çıktı.mp4>', 'Use: build <project> <out.mp4>'));
      mkdirSync(path.dirname(absolute(out)), { recursive: true });
      // No --with-voice: the narration is made by the voice artist, the clip stays silent b-roll.
      run(path.join('core', 'build-film.mjs'), [absolute(project), '--aspect', aspectOf(rest), '--fps', option(rest, '--fps', '30'), '--out', absolute(out)]);
      return;
    }
    case 'skill':
      need();
      console.log(path.join(engineDir, 'skills', 'explainer-video', 'SKILL.md'));
      return;
    default:
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 12).map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
