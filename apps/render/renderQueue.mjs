// One render at a time: two at once would be slower than one after the other and they share the bundle's job folder.
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeSync } from 'node:fs';
import path from 'node:path';

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };

/** Waits for the turn, then holds it until the process ends. onWait gets the video that is rendering, every `every` ms. */
export async function waitForTurn(lockFile, video, { onWait = () => {}, every = 3000 } = {}) {
  mkdirSync(path.dirname(lockFile), { recursive: true });
  for (;;) {
    try {
      const handle = openSync(lockFile, 'wx');
      writeSync(handle, JSON.stringify({ pid: process.pid, video }));
      closeSync(handle);
      const release = () => {
        try { if (JSON.parse(readFileSync(lockFile, 'utf8')).pid === process.pid) rmSync(lockFile, { force: true }); } catch { /* already gone */ }
      };
      process.on('exit', release);
      return release;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    let holder = null;
    try { holder = JSON.parse(readFileSync(lockFile, 'utf8')); } catch { /* being written, or already gone */ }
    if (holder && !alive(holder.pid)) { rmSync(lockFile, { force: true }); continue; }
    onWait(holder?.video ?? '');
    await new Promise((resolve) => setTimeout(resolve, every));
  }
}
