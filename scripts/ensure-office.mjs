// Starts the office in the background if it is closed, leaves it alone if it is open.
//   --open   (npm run office, start-office.cmd) also shows the screen in the browser when no browser has it open
// Claude, Antigravity and other tools may call this at the same moment: only one of them starts the office, the rest wait for it.
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, rmSync, statSync, writeSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPorts, pickPorts, readPorts, savePorts, syncHookUrls } from '../apps/server/src/ports.js';
import { msg } from './lang.mjs';
import { startApart } from './startApart.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wantsScreen = process.argv.includes('--open');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const address = () => `http://127.0.0.1:${readPorts(root).web}`;
const samePath = (a, b) => {
  const real = (value) => { try { return realpathSync.native(value); } catch { return path.resolve(value); } };
  return process.platform === 'win32' ? real(a).toLowerCase() === real(b).toLowerCase() : real(a) === real(b);
};

async function ask(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(2000) });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}
const answers = async (url) => { try { return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok; } catch { return false; } };

/** This folder's office: null when closed. */
async function running() {
  const { server, web } = readPorts(root);
  const health = await ask(server);
  if (!health?.root || !samePath(health.root, root)) return null;
  return { ...health, ready: await answers(`http://127.0.0.1:${web}/`) };
}

function openBrowser(url) {
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref(); } catch { /* the address is printed anyway */ }
}

function alreadyOpen(health, justStarted = false) {
  syncHookUrls(root, readPorts(root).server);
  if (wantsScreen && !justStarted && !health.screens) openBrowser(address());
  console.log(msg(`Ofis zaten açık: ${address()}`,
    `The office is already open: ${address()}`));
  process.exit(0);
}

const logDir = path.join(root, 'workspace', '.office');
mkdirSync(logDir, { recursive: true });
const lockFile = path.join(logDir, 'starting.lock');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };
function takeLock() {
  try {
    const handle = openSync(lockFile, 'wx');
    writeSync(handle, String(process.pid));
    closeSync(handle);
    process.on('exit', () => rmSync(lockFile, { force: true }));
    return true;
  } catch {
    let pid = 0;
    try { pid = Number(readFileSync(lockFile, 'utf8')); } catch { return false; }
    let age = 0;
    try { age = Date.now() - statSync(lockFile).mtimeMs; } catch { return false; }
    // Left behind by a start that was cut off.
    if ((pid && !alive(pid)) || age > 10 * 60_000) rmSync(lockFile, { force: true });
    return false;
  }
}

/** Waits a little for a screen that is still starting. */
async function settled(seconds) {
  let health = await running();
  for (let attempt = 0; health && !health.ready && attempt < seconds; attempt += 1) { await sleep(1000); health = await running(); }
  return health;
}

let health = await running();
if (health?.ready) alreadyOpen(health);
let waited = false; // then the tool that started it opened the browser too
for (let attempt = 0; !takeLock(); attempt += 1) {
  waited = true;
  if (attempt === 0) console.log(msg('Ofis şu an başka bir araç tarafından açılıyor, bekleniyor...', 'Another tool is opening the office right now, waiting...'));
  if (attempt > 280) { console.log(msg('Ofis açılamadı. Ayrıntı: workspace/.office/office.log', 'The office did not open. Details: workspace/.office/office.log')); process.exit(1); }
  await sleep(1000);
}
health = await settled(8);
if (health?.ready) alreadyOpen(health, waited);
if (health) {
  // The server runs but its screen does not: close it and start both again.
  await fetch(`http://127.0.0.1:${readPorts(root).server}/shutdown?force=1`, { method: 'POST' }).catch(() => {});
  await sleep(1000);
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

// Another folder's office, or another program, may use the usual address: this folder then gets its own.
const ports = await pickPorts(root);
if (!ports) { console.log(msg('Boş port bulunamadı.', 'No free port was found.')); process.exit(1); }
savePorts(root, ports);
const hooksMoved = syncHookUrls(root, ports.server);

const script = path.join(root, 'scripts', 'dev.mjs');
function startHere() {
  const log = openSync(path.join(logDir, 'office.log'), 'a');
  spawn(process.execPath, [script], {
    cwd: root, detached: true, windowsHide: true, stdio: ['ignore', log, log],
    env: { ...process.env, OFFICE_PORT: String(ports.server), OFFICE_WEB_PORT: String(ports.web) },
  }).unref();
}
let apart = startApart(script, root);
if (!apart) startHere();

for (let attempt = 0; attempt < 90; attempt += 1) {
  await sleep(500);
  // Windows took it over but nothing came of it: the ordinary way.
  if (apart && attempt === 40 && !(await running())) { apart = false; startHere(); }
  if ((await running())?.ready) {
    console.log(msg(`Ofis açıldı, tarayıcıda açılıyor: ${address()}`, `The office is open, opening it in your browser: ${address()}`));
    if (ports.server !== defaultPorts.server) {
      console.log(msg('Her zamanki adres dolu (başka bir klasörün ofisi ya da başka bir program), bu yüzden boş bir adres seçildi. Bu klasör hep bu adresi kullanır.', 'The usual address was taken (another folder\'s office or another program), so a free one was chosen. This folder keeps it.'));
      if (hooksMoved) console.log(msg('Ajanların ekranda görünmesi için Claude\'da yeni bir sohbet aç.', 'Open a new chat in Claude so the agents show on the screen.'));
    }
    process.exit(0);
  }
}
console.log(msg('Ofis başlatıldı ama henüz cevap vermiyor. Ayrıntı: workspace/.office/office.log', 'The office started but is not answering yet. Details: workspace/.office/office.log'));
