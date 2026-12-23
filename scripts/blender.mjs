// Blender scenes for the office (optional; Blender 4.2 or newer has to be installed: https://www.blender.org).
// The agent writes a small scene.py, Blender renders it in the background and the result is a silent clip a scene uses as its `visual`.
//   npm run blender -- check                                 is Blender there, and which version
//   npm run blender -- start <project>                       a scene.py to begin with
//   npm run blender -- still <project> <out.png> [--at 2]    one frame, to look at before the long render (also for thumbnails)
//   npm run blender -- build <project> <out.mp4>             the whole clip; run it again if it was stopped, finished frames are kept
// Options: --aspect 16:9|9:16   --engine eevee|cycles (eevee is fast, cycles is realistic and slow)   --samples 64   --fps 30   --size 1080
// Blender is looked for in the usual places; "blender": { "path": "C:\\...\\blender.exe" } in workspace/office.config.json or BLENDER_PATH names it.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stageFile = path.join(root, 'setup', 'blender', 'stage.py');
const starterFile = path.join(root, 'setup', 'blender', 'starter.py');
const fail = (text) => { console.error(text); process.exit(1); };
export const MINIMUM = [4, 2];

/** "Blender 4.10.1" -> [4, 10]; newer versions sort after older ones. */
export const versionOf = (text) => { const found = text.match(/(\d+)\.(\d+)/); return found ? [Number(found[1]), Number(found[2])] : null; };
export const isNewer = (a, b) => (a[0] - b[0] || a[1] - b[1]) > 0;

/** Where Blender may be, the most likely first. */
export function candidates({ platform = process.platform, env = process.env, configured, list = (dir) => (existsSync(dir) ? readdirSync(dir) : []) } = {}) {
  const found = [configured, env.BLENDER_PATH].filter(Boolean);
  if (platform === 'win32') {
    for (const base of [env.PROGRAMFILES ?? 'C:\\Program Files', env.LOCALAPPDATA && path.win32.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean)) {
      const home = path.win32.join(base, 'Blender Foundation');
      const versions = list(home).filter((name) => versionOf(name)).sort((a, b) => (isNewer(versionOf(a), versionOf(b)) ? -1 : 1));
      found.push(...versions.map((name) => path.win32.join(home, name, 'blender.exe')));
    }
    found.push(path.win32.join(env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)', 'Steam', 'steamapps', 'common', 'Blender', 'blender.exe'));
  } else if (platform === 'darwin') {
    found.push('/Applications/Blender.app/Contents/MacOS/Blender', path.posix.join(env.HOME ?? '', 'Applications/Blender.app/Contents/MacOS/Blender'));
  }
  return [...found, 'blender'];
}

function findBlender() {
  let configured;
  try { configured = JSON.parse(readFileSync(path.join(root, 'workspace', 'office.config.json'), 'utf8')).blender?.path; } catch { /* no settings yet */ }
  for (const file of candidates({ configured })) {
    if (file !== 'blender' && !existsSync(file)) continue;
    const { stdout, status } = spawnSync(file, ['--version'], { encoding: 'utf8', timeout: 60_000, windowsHide: true });
    const version = status === 0 ? versionOf(stdout.match(/Blender \d[^\n]*/)?.[0] ?? '') : null;
    if (version) return { file, version };
  }
  return null;
}

function needBlender() {
  const blender = findBlender();
  if (!blender) fail(msg('Blender bulunamadı. https://www.blender.org adresinden kur (ücretsiz) ya da yolunu workspace/office.config.json içine yaz: "blender": { "path": "..." }', 'Blender was not found. Install it from https://www.blender.org (free), or write its path into workspace/office.config.json: "blender": { "path": "..." }'));
  if (isNewer(MINIMUM, blender.version)) fail(msg(`Blender ${blender.version.join('.')} eski; en az ${MINIMUM.join('.')} gerekli.`, `Blender ${blender.version.join('.')} is too old; ${MINIMUM.join('.')} or newer is needed.`));
  return blender;
}

export function readOptions(args) {
  const value = (name, fallback) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] ? args[at + 1] : fallback; };
  const number = (name, fallback, low, high) => { const given = Number(value(name, fallback)); return Number.isFinite(given) ? Math.min(high, Math.max(low, given)) : fallback; };
  const engine = value('--engine', 'eevee');
  const aspect = value('--aspect', '16:9');
  if (!['eevee', 'cycles'].includes(engine) || !['16:9', '9:16'].includes(aspect)) return null;
  const short = Math.round(number('--size', 1080, 180, 2160) / 2) * 2;
  const long = Math.round((short * 16) / 9 / 2) * 2;
  const [width, height] = aspect === '9:16' ? [short, long] : [long, short];
  return { engine, width, height, fps: Math.round(number('--fps', 30, 1, 60)), samples: Math.round(number('--samples', engine === 'cycles' ? 64 : 48, 1, 4096)), at: number('--at', 0, 0, 3600) };
}

/** Runs one scene in Blender; resolves with { code, tail, done }. */
function runScene(blender, options, onFrame) {
  const jobFile = path.join(os.tmpdir(), `office-blender-${process.pid}.json`);
  writeFileSync(jobFile, JSON.stringify(options));
  return new Promise((resolve) => {
    // --factory-startup: the user's own start file and add-ons stay out of it, the result is the same on every computer.
    const child = spawn(blender.file, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', stageFile, '--', jobFile], { windowsHide: true });
    let tail = [];
    let done = false;
    let total = 0;
    const read = (chunk) => {
      for (const line of String(chunk).split(/\r?\n/).filter(Boolean)) {
        if (line.startsWith('OFFICE frames ')) total = Number(line.slice(14));
        else if (line === 'OFFICE done') done = true;
        else if (line.startsWith('OFFICE ')) console.log(line.slice(7));
        else if (/^\s*(\d+:\d+\.\d+\s.*\|\s*)?Saved:/.test(line)) onFrame?.(total);
        tail = [...tail, line].slice(-25);
      }
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('error', (error) => { rmSync(jobFile, { force: true }); resolve({ code: 1, tail: [error.message], done: false }); });
    child.on('close', (code) => { rmSync(jobFile, { force: true }); resolve({ code: code ?? 1, tail, done }); });
  });
}

async function encode(framesDir, fps, output) {
  const { runFfmpeg } = await import('../apps/render/quality.mjs');
  await runFfmpeg(['-v', 'error', '-y', '-framerate', String(fps), '-start_number', '1', '-i', path.join(framesDir, 'f%04d.png'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output]);
}

/** Eevee needs a graphics card; where it cannot run, Cycles does the same scene on the processor. */
async function render(blender, options, onFrame) {
  let result = await runScene(blender, options, onFrame);
  const pythonError = result.tail.some((line) => /^(\w*Error|SystemExit|Traceback|scene\.py)/.test(line.trim()));
  if (result.code !== 0 && options.engine === 'eevee' && !pythonError) {
    console.log(msg('Eevee bu bilgisayarda çalışmadı, Cycles ile deneniyor (daha yavaş).', 'Eevee did not run on this computer, trying Cycles (slower).'));
    result = await runScene(blender, { ...options, engine: 'cycles', samples: 48 }, onFrame);
  }
  return result;
}

async function main([command, ...rest]) {
  const [projectArg, outArg] = rest.filter((item, index) => !item.startsWith('--') && !(index > 0 && rest[index - 1].startsWith('--')));
  const project = path.resolve(projectArg ?? '');
  const scene = path.join(project, 'scene.py');
  if (command === 'check') {
    const blender = needBlender();
    console.log(`Blender ${blender.version.join('.')}: ${blender.file}`);
    return;
  }
  if (command === 'start') {
    if (!projectArg) fail(msg('Biçim: start <proje klasörü>', 'Use: start <project folder>'));
    if (existsSync(scene)) fail(msg(`Zaten var: ${scene}`, `Already there: ${scene}`));
    mkdirSync(project, { recursive: true });
    copyFileSync(starterFile, scene);
    console.log(scene);
    return;
  }
  if (command !== 'still' && command !== 'build') {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].split('\n').map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
    return;
  }
  const settings = readOptions(rest);
  if (!projectArg || !outArg || !settings) fail(msg(`Biçim: ${command} <proje> <çıktı> [--aspect 16:9|9:16] [--engine eevee|cycles]`, `Use: ${command} <project> <output> [--aspect 16:9|9:16] [--engine eevee|cycles]`));
  if (!existsSync(scene)) fail(msg(`Bulunamadı: ${scene}`, `Not found: ${scene}`));
  const blender = needBlender();
  const output = path.resolve(outArg);
  mkdirSync(path.dirname(output), { recursive: true });
  const startedAt = Date.now();
  const { at, ...options } = { ...settings, scene };
  if (command === 'still') {
    rmSync(output, { force: true });
    const result = await render(blender, { ...options, still: at, out: output });
    if (result.code !== 0 || !existsSync(output)) fail(result.tail.join('\n'));
  } else {
    // The folder name follows the scene and the settings, so frames of an older version are never mixed in.
    const mark = createHash('sha256').update(readFileSync(scene)).update(readFileSync(stageFile)).update(JSON.stringify(options)).digest('hex').slice(0, 10);
    const framesDir = path.join(project, '.frames', mark);
    for (const old of existsSync(path.dirname(framesDir)) ? readdirSync(path.dirname(framesDir)) : []) if (old !== mark) rmSync(path.join(path.dirname(framesDir), old), { recursive: true, force: true });
    mkdirSync(framesDir, { recursive: true });
    // An empty or half-written last frame (the render was stopped) is made again.
    const existing = readdirSync(framesDir).sort();
    if (existing.length) rmSync(path.join(framesDir, existing.at(-1)));
    let count = Math.max(0, existing.length - 1);
    if (count) console.log(msg(`${count} hazır kareden devam ediliyor.`, `Going on from ${count} finished frames.`));
    let shown = -1;
    const result = await render(blender, { ...options, out: framesDir.replaceAll('\\', '/') }, (total) => {
      count += 1;
      const percent = total ? Math.floor((count / total) * 10) * 10 : 0;
      if (percent > shown) { shown = percent; console.log(`%${percent}  ${count}/${total}`); }
    });
    if (result.code !== 0 || !result.done) fail(result.tail.join('\n'));
    await encode(framesDir, options.fps, output);
    rmSync(path.join(project, '.frames'), { recursive: true, force: true });
  }
  console.log(`${output} (${Math.round((Date.now() - startedAt) / 1000)}s)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((error) => fail(error.message));
