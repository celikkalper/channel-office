// The render script reports how far it is; the office screen shows it as a bar with the time left.
// Only whole-percent changes become events, so a render adds about a hundred events, not thousands.

const phases = ['waiting', 'bundle', 'frames', 'finishing', 'done', 'failed', 'stopped'];
export const working = (phase) => ['waiting', 'bundle', 'frames', 'finishing'].includes(phase);
const last = new Map(); // by video, because several jobs may report

const whole = (value, max) => Math.min(max, Math.max(0, Math.round(Number(value) || 0)));

/** Turns what the render script posted into an office event, or null when nothing changed. */
export function normalizeRenderProgress(body) {
  const phase = phases.includes(body?.phase) ? body.phase : null;
  if (!phase) return null;
  const percent = phase === 'done' || phase === 'finishing' ? 100 : whole(body.percent, 100);
  const video = typeof body.video === 'string' ? body.video.slice(0, 200) : '';
  const key = `${body.folder ?? ''}|${video}`;
  if (last.get(key) === `${phase}:${percent}`) return null;
  last.set(key, `${phase}:${percent}`);
  if (last.size > 50) last.delete(last.keys().next().value);
  const event = { type: 'render.progress', phase, percent, draft: Boolean(body.draft), video };
  if (phase === 'frames') {
    if (Number.isFinite(Number(body.etaSeconds))) event.etaSeconds = whole(body.etaSeconds, 86_400);
    event.elapsedSeconds = whole(body.elapsedSeconds, 86_400);
  }
  if (phase === 'failed' && typeof body.message === 'string' && body.message.trim()) event.message = body.message.trim().slice(0, 300);
  if (phase === 'done') event.elapsedSeconds = whole(body.elapsedSeconds, 86_400);
  return event;
}

// A render says every ten seconds that it is alive. When it goes quiet (closed, stopped, computer restarted) the bar must not count on for ever.
const quietAfter = 60_000;
const alive = new Map(); // key -> { at, body }

export function noteAlive(body, now = Date.now()) {
  if (!body?.beat) return;
  const key = `${body.folder ?? ''}|${typeof body.video === 'string' ? body.video.slice(0, 200) : ''}`;
  if (working(body.phase)) alive.set(key, { at: now, body });
  else alive.delete(key);
}

/** Renders that went quiet, as if they had said so themselves. If one comes back (the computer slept), its next sign of life shows it again. */
export function quietRenders(now = Date.now()) {
  const gone = [...alive].filter(([, { at }]) => now - at > quietAfter);
  return gone.map(([key, { body }]) => { alive.delete(key); return { ...body, phase: 'stopped' }; });
}

/** Tests start from a clean slate. */
export const resetRenderProgress = () => { last.clear(); alive.clear(); };
