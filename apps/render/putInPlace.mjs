import { renameSync } from 'node:fs';

const inUse = ['EBUSY', 'EPERM', 'EACCES'];

/** Moves a finished file over the old one. Windows refuses while another program reads the old one, so it is tried for a while; onRetry lets go of it where we can. */
export async function putInPlace(from, to, { tries = 20, pause = 1500, onRetry = () => {}, rename = renameSync } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    await onRetry();
    try { return rename(from, to); } catch (error) {
      if (!inUse.includes(error.code) || attempt >= tries) throw error;
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  }
}
