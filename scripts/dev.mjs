// Starts the office server and the screen together; if one stops, it stops the other.
//   --log   writes to workspace/.office/office.log instead of the window
import { spawn } from 'node:child_process';
import { mkdirSync, openSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPorts } from '../apps/server/src/ports.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ports = readPorts(root);
const env = { ...process.env, OFFICE_PORT: String(ports.server), OFFICE_WEB_PORT: String(ports.web) };
const logDir = path.join(root, 'workspace', '.office');
if (process.argv.includes('--log')) mkdirSync(logDir, { recursive: true });
const log = process.argv.includes('--log') ? openSync(path.join(logDir, 'office.log'), 'a') : null;
const stdio = log === null ? 'inherit' : ['ignore', log, log];
const children = [
  spawn(process.execPath, ['apps/server/src/index.js'], { cwd: root, stdio, windowsHide: true, env }),
  spawn(process.execPath, [path.join(root, 'apps/web/node_modules/vite/bin/vite.js')], { cwd: path.join(root, 'apps/web'), stdio, windowsHide: true, env }),
];
const stop = (code = 0) => {
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exit(code);
};
for (const child of children) child.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
