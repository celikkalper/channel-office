// Tells the office screen that a command is working, so the right worker shows as busy. Never fails the command.
// `folder` (the video or channel folder) puts it on the right job when several are running.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPorts } from '../apps/server/src/ports.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function activity(agentId, phase, text, folder) {
  await fetch(`http://127.0.0.1:${readPorts(root).server}/activity`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agentId, phase, text, folder }),
    signal: AbortSignal.timeout(1500),
  }).catch(() => {});
}
