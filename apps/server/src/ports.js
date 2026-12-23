import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';

/** The office server and its screen. Each project folder keeps its own pair, so two folders can be open at once. */
export const defaultPorts = { server: 5174, web: 5173 };
const portsFile = (root) => path.join(root, 'workspace', '.office', 'ports.json');
const valid = (port) => Number.isInteger(port) && port > 1023 && port < 65536;

/** The pair this folder uses now. Read at every call: the office may have been opened on another pair meanwhile. */
export function readPorts(root) {
  if (process.env.OFFICE_PORT) return { server: Number(process.env.OFFICE_PORT), web: Number(process.env.OFFICE_WEB_PORT ?? defaultPorts.web) };
  try {
    const { server, web } = JSON.parse(readFileSync(portsFile(root), 'utf8'));
    if (valid(server) && valid(web)) return { server, web };
  } catch { /* first time: the usual pair */ }
  return { ...defaultPorts };
}

export function savePorts(root, ports) {
  mkdirSync(path.dirname(portsFile(root)), { recursive: true });
  writeFileSync(portsFile(root), `${JSON.stringify(ports)}\n`);
}

const free = (port) => new Promise((resolve) => {
  const probe = createServer();
  probe.once('error', () => resolve(false));
  probe.listen({ port, host: '127.0.0.1', exclusive: true }, () => probe.close(() => resolve(true)));
});

/** The folder's own pair if nothing else uses it, otherwise the next free one. */
export async function pickPorts(root, isFree = free) {
  const own = readPorts(root);
  const candidates = [own, ...Array.from({ length: 10 }, (_, index) => ({ server: defaultPorts.server + index * 10, web: defaultPorts.web + index * 10 }))];
  for (const pair of candidates) if ((await isFree(pair.server)) && (await isFree(pair.web))) return pair;
  return null;
}

/** Claude Code's hooks name the address in a file, so it follows the port. Returns true when the file changed. */
export function syncHookUrls(root, port) {
  const file = path.join(root, '.claude', 'settings.json');
  if (!existsSync(file)) return false;
  const text = readFileSync(file, 'utf8');
  const next = text.replace(/http:\/\/127\.0\.0\.1:\d+\/hooks/g, `http://127.0.0.1:${port}/hooks`);
  if (next === text) return false;
  writeFileSync(file, next);
  return true;
}
