// Starts the office server and the screen together; if one stops, it stops the other.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPorts } from '../apps/server/src/ports.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ports = readPorts(root);
const env = { ...process.env, OFFICE_PORT: String(ports.server), OFFICE_WEB_PORT: String(ports.web) };
const children = [
  spawn(process.execPath, ['apps/server/src/index.js'], { cwd: root, stdio: 'inherit', windowsHide: true, env }),
  spawn(process.execPath, [path.join(root, 'apps/web/node_modules/vite/bin/vite.js')], { cwd: path.join(root, 'apps/web'), stdio: 'inherit', windowsHide: true, env }),
];
const stop = (code = 0) => {
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exit(code);
};
for (const child of children) child.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
