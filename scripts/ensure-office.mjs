// Starts the office in the background if it is closed, leaves it alone if it is open.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const health = 'http://127.0.0.1:5174/health';
const screen = 'http://127.0.0.1:5173/';

async function responds(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
    return response.ok;
  } catch {
    return false;
  }
}

const isRunning = async () => (await responds(health)) && (await responds(screen));

if (await isRunning()) {
  console.log(msg('Ofis zaten açık: http://127.0.0.1:5173', 'The office is already open: http://127.0.0.1:5173'));
  process.exit(0);
}

if (await responds(health)) {
  // If the office is half open, close it first.
  await fetch('http://127.0.0.1:5174/shutdown', { method: 'POST' }).catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

const stale = (app) => {
  const modules = path.join(root, 'apps', app, 'node_modules', '.package-lock.json');
  const lock = path.join(root, 'apps', app, 'package-lock.json');
  return !existsSync(modules) || statSync(lock).mtimeMs > statSync(modules).mtimeMs;
};
const missing = ['web', 'server', 'render'].some(stale);
if (missing) {
  console.log(msg('Ofis paketleri kuruluyor (ilk seferde bir iki dakika sürer)...', 'Installing office packages (takes a minute or two the first time)...'));
  const setup = spawnSync('npm', ['run', 'setup'], { cwd: root, stdio: 'inherit', shell: true, windowsHide: true });
  if (setup.status !== 0) {
    console.log(msg('Kurulum başarısız oldu. Yukarıdaki hatayı Claude\'a gösterebilirsin.', 'Setup failed. You can show the error above to Claude.'));
    process.exit(1);
  }
}

const logDir = path.join(root, 'workspace', '.office');
mkdirSync(logDir, { recursive: true });
const log = openSync(path.join(logDir, 'office.log'), 'a');
const child = spawn(process.execPath, [path.join(root, 'scripts', 'dev.mjs')], {
  cwd: root, detached: true, windowsHide: true, stdio: ['ignore', log, log],
});
child.unref();

for (let attempt = 0; attempt < 60; attempt += 1) {
  await new Promise((resolve) => setTimeout(resolve, 500));
  if (await isRunning()) {
    console.log(msg('Ofis açıldı, tarayıcıda açılıyor: http://127.0.0.1:5173', 'The office is open, opening it in your browser: http://127.0.0.1:5173'));
    process.exit(0);
  }
}
console.log(msg('Ofis başlatıldı ama henüz cevap vermiyor. Ayrıntı: workspace/.office/office.log', 'The office started but is not answering yet. Details: workspace/.office/office.log'));
