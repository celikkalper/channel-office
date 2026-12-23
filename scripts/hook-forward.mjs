// Hook command for Gemini CLI and Antigravity, which only run command hooks: passes the hook's JSON to the office
// server (which knows both formats) and always answers "{}" so the agent carries on. Never blocks anything.
//   node scripts/hook-forward.mjs            forward stdin to the office
//   node scripts/hook-forward.mjs --session  start the office if it is closed (SessionStart)
//   --platform <name>                        tells the office which tool sends the hook (codex, whose hooks look like Claude Code's)
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPorts } from '../apps/server/src/ports.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const done = () => { process.stdout.write('{}\n'); process.exit(0); };

if (process.argv.includes('--session')) {
  // Its messages go to stderr: these tools read only JSON from stdout.
  spawnSync(process.execPath, [path.join(root, 'scripts', 'ensure-office.mjs')], { cwd: root, stdio: ['ignore', 2, 2] });
  done();
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', async () => {
  try {
    const platform = process.argv.includes('--platform') ? process.argv[process.argv.indexOf('--platform') + 1] : '';
    await fetch(`http://127.0.0.1:${readPorts(root).server}/hooks${platform ? `?platform=${encodeURIComponent(platform)}` : ''}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: input || '{}', signal: AbortSignal.timeout(2000),
    });
  } catch { /* the office is closed: nothing to show */ }
  done();
});
setTimeout(done, 4000).unref();
