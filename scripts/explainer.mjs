// Explainer Video styles (doorlessai/explainer-video, MIT): 132 code-drawn 3D and animation templates (Three.js and Canvas).
// 82 more styles are guides of our own office (setup/explainer/extra-styles.json, adapted from Vidbucks and Lemo-Opuscar, MIT): they have no
// demo film; the agent draws them with the same engine, starting from the code of the nearest engine style.
// They are made as short silent clips (mp4) that a scene uses as its `visual`, so they cost no image or video credits.
//   npm run explainer -- add                      download the engine into apps/render/packs/explainer-video and install it
//   npm run explainer -- update                   pull the newest version
//   npm run explainer -- list [words]             categories and styles (words filter the list)
//   npm run explainer -- info <style>             the style's own description file
//   npm run explainer -- sample <style> <out.mp4> [--aspect 16:9|9:16]   render the style's demo film (placeholder text, for looking)
//   npm run explainer -- check <project> [--aspect 16:9|9:16|both]       layout and reading time check of a project the agent wrote
//   npm run explainer -- build <project> <out.mp4> [--aspect 16:9|9:16] [--fps 30]   render a project silently
//   npm run explainer -- start <style> <project>  an index.html to begin a guide style with (its colours, fonts and rules)
//   npm run explainer -- start three <project>    an index.html for a Three.js scene of your own (guide: setup/guides/threejs.md)
//   npm run explainer -- model [<name> <project>]  ready Three.js models (person, car, plane, robot, cat): list them, or copy one into a project
//   npm run explainer -- still <project> <out.png> [--at 2] [--aspect 16:9|9:16]   one frame of a project, to look at
//   npm run explainer -- skill                    where the engine's own instructions (SKILL.md) are
// A "project" is a folder with an index.html written for one video (see SKILL.md, step 3). Voice and music stay with the office's own agents.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { msg } from './lang.mjs';
import { readPieces, STEP, tooShort } from './readingTime.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const engineDir = process.env.EXPLAINER_DIR ?? path.join(root, 'apps', 'render', 'packs', 'explainer-video');
const indexDir = process.env.PACKS_INDEX_DIR ?? path.join(root, 'workspace', 'packs');
const indexFile = path.join(indexDir, 'explainer.md');
const extraFile = path.join(root, 'setup', 'explainer', 'extra-styles.json');
const threeStarter = path.join(root, 'setup', 'three', 'starter.html');
const modelsDir = path.join(root, 'setup', 'three', 'models');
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

/** The guide styles in the same shape as the engine's own ones. */
export const extraStyles = () => JSON.parse(readFileSync(extraFile, 'utf8')).map((style) => ({ ...style, bestFor: style.bestFor.join(', '), guide: true }))
  .sort((a, b) => a.category.localeCompare(b.category) || a.id.localeCompare(b.id));

/** A guide style as text for the agent. */
export function describeGuide(style) {
  const { palette: color } = style;
  return [
    `# ${style.title} (${style.id})`, '',
    `Best for: ${style.bestFor}`,
    `Signature: ${style.signature}. Without it the clip is not this style.`,
    `Colours: background ${color.bg}, ink ${color.ink}, accent ${color.accent}, second accent ${color.accent2}, highlight ${color.highlight}`,
    `Texture: ${style.texture}`,
    `Type: titles ${style.display}, text ${style.text} (Google Fonts). ${style.typeRule}. If the title font lacks letters of the video's language (ğ, ş, İ), set titles in the text font`,
    `Camera: ${style.camera}. Shots of ${style.shotSeconds.join('-')} seconds. Between shots: ${style.transitions.join(', ')}`,
    `Rules: ${style.rules.join('; ')}`,
    `Avoid: ${style.avoid.join('; ')}`,
    `Drawing: ${style.three ? 'Three.js suits it' : 'Canvas 2D suits it'}`, '',
    'This is a guide, not a ready template: there is no demo film.',
    `Begin with: npm run explainer -- start ${style.id} <project>`,
    `Nearest code to learn from: styles/${style.base}/demo/index.html in the engine folder (${engineDir}). Take its technique, not its picture.`,
  ].join('\n');
}

/** The first index.html of a guide style: stage, colours and fonts are ready, the drawing is the agent's. */
export function starterPage(style) {
  const fonts = [...new Set([style.display, style.text])];
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${style.title}</title>
  <link href="https://fonts.googleapis.com/css2?${fonts.map((font) => `family=${font.replaceAll(' ', '+')}`).join('&')}&display=swap" rel="stylesheet" />
</head>
<body>
<script type="module">
// ${style.title}
${describeGuide(style).split('\n').slice(2, 11).filter(Boolean).map((line) => `// ${line}`).join('\n')}
import { ExplainerStage } from "/core/runtime/stage.js";
import { clamp, createRng, Easing, noise2D, smoothstep } from "/core/runtime/motion.js";

const COLOR = ${JSON.stringify(style.palette)};
const DISPLAY = '"${style.display}", serif';
const TEXT = '"${style.text}", sans-serif';
// The canvas does not wait for web fonts by itself; without internet the fallback font is used after 5 seconds.
await Promise.race([
  Promise.all([DISPLAY, TEXT].flatMap((font) => [400, 700].map((weight) => document.fonts.load(\`\${weight} 40px \${font}\`, "Aa ğşıİçöü 0123")))).catch(() => {}),
  new Promise((resolve) => setTimeout(resolve, 5000)),
]);
const st = new ExplainerStage({ id: "${style.id}", title: "${style.title}", duration: 6, fps: 30, bg: COLOR.bg });

// Everything is a pure function of t: no Math.random(), no Date.now(); createRng(seed) and noise2D() instead.
// st.W, st.H and st.safe give the frame, st.isPortrait the vertical layout. Visible text goes through st.drawText.
st.start((t) => {
  const { ctx, W, H } = st;
  ctx.fillStyle = COLOR.bg;
  ctx.fillRect(0, 0, W, H);
  // TODO: draw the signature: ${style.signature}
});
</script>
</body>
</html>
`;
}

const need = () => { if (!existsSync(path.join(engineDir, 'core', 'cli.mjs'))) fail(msg('Önce indir: npm run explainer -- add', 'Download it first: npm run explainer -- add')); };
const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: 'inherit' });
const items = () => { need(); return [...parseIndex(readFileSync(path.join(engineDir, 'styles', 'INDEX.md'), 'utf8')), ...extraStyles()]; };
const findGuide = (id) => extraStyles().find((style) => style.id === id);

function writeIndex() {
  const list = items();
  mkdirSync(indexDir, { recursive: true });
  const lines = ['# Explainer Video styles (code-drawn, silent clips)', '', 'Look at one: npm run explainer -- info <style>  ·  sample: npm run explainer -- sample <style> <out.mp4>',
    'Styles marked "guide" have no demo film; the clip is drawn from their description (info, then start).', '',
    ...list.map((item) => `- \`explainer/${item.id}\` | ${item.title} | ${item.category} | ${item.bestFor}${item.guide ? ' | guide' : ''}`)];
  writeFileSync(indexFile, `${lines.join('\n')}\n`);
  return list.length;
}

const option = (args, name, fallback) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] ? args[at + 1] : fallback; };
const aspectOf = (args) => { const aspect = option(args, '--aspect', '16:9'); if (!['16:9', '9:16', 'both'].includes(aspect)) fail(msg('--aspect: 16:9, 9:16 ya da both', '--aspect: 16:9, 9:16 or both')); return aspect; };
const run = (file, args) => { const result = spawnSync(process.execPath, [path.join(engineDir, file), ...args], { cwd: engineDir, stdio: 'inherit' }); if (result.status !== 0) process.exit(result.status ?? 1); };
const absolute = (file) => path.resolve(process.cwd(), file);

/** Opens a project the same way as the film is drawn and hands the page to `work`. */
async function withPage(project, aspect, work) {
  const load = (file) => import(pathToFileURL(path.join(engineDir, 'core', 'render', file)).href);
  const [{ launchHeadlessBrowser, resolveTargetUrl }, { startStaticServer }] = await Promise.all([load('browser.mjs'), load('server.mjs')]);
  const target = resolveTargetUrl(project, '', engineDir);
  const server = await startStaticServer({ rootDir: engineDir, extraMount: target.extraMount });
  const browser = await launchHeadlessBrowser();
  try {
    const viewport = aspect === '9:16' ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${server.baseUrl}${target.urlPath}?aspect=${encodeURIComponent(aspect)}&capture=1`, { waitUntil: 'networkidle', timeout: 30_000 });
    try { await page.waitForFunction(() => window.READY === true, null, { timeout: 20_000 }); } catch { throw new Error(errors.join('\n') || 'The page never became ready (st.start missing?)'); }
    const result = await work(page);
    if (errors.length) throw new Error(errors.join('\n'));
    return result;
  } finally {
    await browser.close();
    server.close?.();
    server.server?.close?.();
  }
}

/** One frame of a project as a PNG. */
const writeStill = (project, output, aspect, at) => withPage(project, aspect, async (page) => {
  await page.evaluate((second) => window.seekTo(second), at);
  await page.screenshot({ path: output });
});

/** Every piece of writing of a project with the time it is on screen. */
const readProject = (project, aspect) => withPage(project, aspect, async (page) => readPieces(await page.evaluate((step) => {
  const looks = [];
  for (let index = 0; index * step < window.DUR; index += 1) {
    const { width, height, texts } = window.__EXPLAINER_READCHECK__(index * step);
    looks.push({ width, height, texts });
  }
  return looks;
}, STEP)));

const printShort = (found, aspect) => {
  for (const { text, from, shown, needed } of found) console.log(msg(
    `[${aspect}] Yazı okunacak kadar kalmıyor: "${text.slice(0, 60)}" ${from}. saniyede ${shown} sn görünüyor, en az ${needed} sn gerekir. Daha uzun tut ya da kısalt.`,
    `[${aspect}] Writing is gone too soon: "${text.slice(0, 60)}" at ${from}s is shown for ${shown}s and needs ${needed}s. Hold it longer or shorten it.`));
};

async function checkReading(project, aspects) {
  let found = 0;
  for (const aspect of aspects) {
    const pieces = await readProject(project, aspect);
    const short = tooShort(pieces);
    found += short.length;
    printShort(short, aspect);
    if (!short.length) console.log(pieces.length
      ? msg(`[${aspect}] Okuma süresi: ${pieces.length} yazının hepsi yeterince kalıyor.`, `[${aspect}] Reading time: all ${pieces.length} pieces of writing stay long enough.`)
      : msg(`[${aspect}] Okuma süresi: st.drawText ile çizilmiş yazı yok, ölçülmedi.`, `[${aspect}] Reading time: no writing drawn with st.drawText, not measured.`));
  }
  return found === 0;
}

/** Leaves the reading times next to the project for the render's check. A clip is not refused for them. */
async function noteReading(project, aspect, clip) {
  const pieces = await readProject(project, aspect);
  writeFileSync(path.join(project, 'reading.json'), `${JSON.stringify({ clip: path.relative(project, clip).split(path.sep).join('/'), aspect, pieces }, null, 2)}\n`);
  printShort(tooShort(pieces), aspect);
}

/** The ready models with the first line of their file. */
export const models = () => readdirSync(modelsDir).filter((name) => name.endsWith('.js')).sort()
  .map((name) => ({ id: name.slice(0, -3), about: readFileSync(path.join(modelsDir, name), 'utf8').split('\n')[0].replace(/^\/\/ /, '') }));

function addEngine() {
  if (!existsSync(path.join(engineDir, '.git'))) {
    mkdirSync(path.dirname(engineDir), { recursive: true });
    git(['clone', '--depth', '1', SOURCE, engineDir]);
  }
  console.log(msg('Explainer Video paketleri kuruluyor (birkaç dakika sürebilir)...', 'Installing the Explainer Video packages (this can take a few minutes)...'));
  // On Windows npm needs a shell, and a shell splits a path at its spaces: the folder goes in as cwd, never as an argument.
  execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: engineDir, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, PUPPETEER_SKIP_DOWNLOAD: '1' } });
  console.log(msg(`${writeIndex()} stil dizinlendi: workspace/packs/explainer.md`, `${writeIndex()} styles indexed: workspace/packs/explainer.md`));
}

function main(argv) {
  const [command, ...rest] = argv;
  const args = rest.filter((item, index) => !item.startsWith('--') && !(index > 0 && rest[index - 1].startsWith('--')));
  switch (command) {
    case 'add': {
      // --soft (used by npm run setup): a failure only prints a note, so a missing network or git never breaks the setup.
      if (rest.includes('--soft') && existsSync(path.join(engineDir, 'node_modules', 'three'))) { writeIndex(); return; } // the index may have new guide styles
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
        console.log(`  ${item.id} - ${item.title} (${item.bestFor})${item.guide ? msg(' [rehber]', ' [guide]') : ''}`);
      }
      if (!found.length) console.log(msg('Eşleşen stil yok.', 'No style matches.'));
      return;
    }
    case 'info': {
      const guide = findGuide(args[0]);
      if (guide) { console.log(describeGuide(guide)); return; }
      need();
      const file = path.join(engineDir, 'styles', args[0] ?? '', 'STYLE.md');
      if (!args[0] || !/^[a-z0-9-]+$/.test(args[0]) || !existsSync(file)) fail(msg('Bilinmeyen stil. Liste: npm run explainer -- list', 'Unknown style. List: npm run explainer -- list'));
      console.log(readFileSync(file, 'utf8'));
      return;
    }
    case 'start': {
      const [id, project] = args;
      const guide = findGuide(id);
      if ((!guide && id !== 'three') || !project) fail(msg('Biçim: start <rehber stil ya da three> <proje klasörü>', 'Use: start <guide style or three> <project folder>'));
      const page = path.join(absolute(project), 'index.html');
      if (existsSync(page)) fail(msg(`Zaten var: ${page}`, `Already there: ${page}`));
      mkdirSync(path.dirname(page), { recursive: true });
      writeFileSync(page, guide ? starterPage(guide) : readFileSync(threeStarter, 'utf8'));
      console.log(page);
      return;
    }
    case 'model': {
      const [id, project] = args;
      if (!id) { for (const model of models()) console.log(`${model.id} - ${model.about}`); return; }
      if (!models().some((model) => model.id === id) || !project) fail(msg(`Biçim: model <${models().map((model) => model.id).join('|')}> <proje klasörü>`, `Use: model <${models().map((model) => model.id).join('|')}> <project folder>`));
      const file = path.join(absolute(project), `${id}.js`);
      if (existsSync(file)) fail(msg(`Zaten var: ${file}`, `Already there: ${file}`));
      mkdirSync(path.dirname(file), { recursive: true });
      copyFileSync(path.join(modelsDir, `${id}.js`), file);
      const name = `create${id[0].toUpperCase()}${id.slice(1)}`;
      console.log(`${file}\nimport { ${name} } from "./${id}.js";\n${readFileSync(file, 'utf8').split('\n').filter((line) => line.startsWith('//')).map((line) => line.replace(/^\/\/ ?/, '')).join('\n')}`);
      return;
    }
    case 'still': {
      need();
      const [project, out] = args;
      if (!project || !out || !existsSync(absolute(project))) fail(msg('Biçim: still <proje> <çıktı.png> [--at 2]', 'Use: still <project> <out.png> [--at 2]'));
      const aspect = aspectOf(rest) === '9:16' ? '9:16' : '16:9';
      mkdirSync(path.dirname(absolute(out)), { recursive: true });
      writeStill(absolute(project), absolute(out), aspect, Number(option(rest, '--at', '1')) || 0)
        .then(() => { console.log(absolute(out)); process.exit(0); }, (error) => fail(error.message));
      return;
    }
    case 'sample': {
      need();
      const [style, out] = args;
      const guide = findGuide(style);
      if (guide) fail(msg(`"${guide.title}" bir rehber stil, hazır örnek filmi yok. Anlatımı: npm run explainer -- info ${guide.id}`, `"${guide.title}" is a guide style without a demo film. Its description: npm run explainer -- info ${guide.id}`));
      if (!style || !out || !/^[a-z0-9-]+$/.test(style) || !existsSync(path.join(engineDir, 'styles', style))) fail(msg('Biçim: sample <stil> <çıktı.mp4>', 'Use: sample <style> <out.mp4>'));
      mkdirSync(path.dirname(absolute(out)), { recursive: true });
      run(path.join('core', 'cli.mjs'), ['render', style, '--out', absolute(out), '--aspect', aspectOf(rest)]);
      return;
    }
    case 'check': {
      need();
      if (!args[0] || !existsSync(absolute(args[0]))) fail(msg('Proje klasörü bulunamadı.', 'Project folder not found.'));
      const aspect = aspectOf(rest);
      run(path.join('core', 'render', 'readcheck.mjs'), [absolute(args[0]), '--aspect', aspect]);
      checkReading(absolute(args[0]), aspect === 'both' ? ['16:9', '9:16'] : [aspect]).then((ok) => process.exit(ok ? 0 : 1), (error) => fail(error.message));
      return;
    }
    case 'build': {
      need();
      const [project, out] = args;
      if (!project || !out || !existsSync(absolute(project))) fail(msg('Biçim: build <proje> <çıktı.mp4>', 'Use: build <project> <out.mp4>'));
      mkdirSync(path.dirname(absolute(out)), { recursive: true });
      // No --with-voice: the narration is made by the voice artist, the clip stays silent b-roll.
      run(path.join('core', 'build-film.mjs'), [absolute(project), '--aspect', aspectOf(rest), '--fps', option(rest, '--fps', '30'), '--out', absolute(out)]);
      if (aspectOf(rest) !== 'both') noteReading(absolute(project), aspectOf(rest), absolute(out)).then(() => process.exit(0), (error) => { console.log(msg(`Okuma süresi ölçülemedi: ${error.message}`, `Reading time could not be measured: ${error.message}`)); process.exit(0); });
      return;
    }
    case 'skill':
      need();
      console.log(path.join(engineDir, 'skills', 'explainer-video', 'SKILL.md'));
      return;
    default:
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].split('\n').slice(1).map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
