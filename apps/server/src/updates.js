// Asks GitHub now and then whether there is a newer version, so the screen can say so. Nothing about the user is sent.
// "updateCheck": false in workspace/office.config.json turns it off.
const latestRelease = 'https://api.github.com/repos/celikkalper/framecrew/releases/latest';
const every = 6 * 60 * 60_000;

/** Is version `a` newer than `b`? Only plain x.y.z versions count. */
export function isNewer(a, b) {
  const parts = (value) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value ?? '')?.slice(1).map(Number);
  const [x, y] = [parts(a), parts(b)];
  if (!x || !y) return false;
  const at = x.findIndex((number, index) => number !== y[index]);
  return at >= 0 && x[at] > y[at];
}

export function createUpdateCheck({ version, enabled = () => true, ask = fetch, now = () => Date.now() }) {
  let checkedAt = -Infinity;
  let latest = null;
  return {
    async check() {
      if (!enabled() || now() - checkedAt < every) return;
      checkedAt = now();
      try {
        const response = await ask(latestRelease, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(8000) });
        if (response.ok) latest = String((await response.json()).tag_name ?? '').replace(/^v/, '');
      } catch { /* offline: try again later */ }
    },
    /** The newer version, or null. */
    newer: () => (enabled() && isNewer(latest, version) ? latest : null),
  };
}
