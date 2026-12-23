// Stops the office running in the background. With jobs of several chats running it asks for --force first.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPorts } from '../apps/server/src/ports.js';
import { msg } from './lang.mjs';

const { server } = readPorts(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
try {
  const response = await fetch(`http://127.0.0.1:${server}/shutdown${process.argv.includes('--force') ? '?force=1' : ''}`, { method: 'POST', signal: AbortSignal.timeout(2000) });
  if (response.status === 409) {
    const { jobs = [] } = await response.json();
    console.log(msg('Ofis kapatılmadı, birden fazla iş sürüyor:', 'The office was not closed, several jobs are running:'));
    for (const job of jobs) console.log(`  - ${job.title}${job.platform ? ` (${job.platform})` : ''}`);
    console.log(msg('Yine de kapatmak için: npm run office:stop -- --force', 'To close it anyway: npm run office:stop -- --force'));
    process.exitCode = 1;
  } else console.log(response.ok ? msg('Ofis kapatıldı.', 'The office was closed.') : msg('Ofis kapatılamadı.', 'The office could not be closed.'));
} catch {
  console.log(msg('Ofis zaten kapalı.', 'The office is already closed.'));
}
