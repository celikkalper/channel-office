// The render script reports how far it is; the office screen shows it as a bar with the time left.
// Only whole-percent changes become events, so a render adds about a hundred events, not thousands.

const phases = ['waiting', 'bundle', 'frames', 'done', 'failed'];
const last = new Map(); // by video, because several jobs may report

const whole = (value, max) => Math.min(max, Math.max(0, Math.round(Number(value) || 0)));

/** Turns what the render script posted into an office event, or null when nothing changed. */
export function normalizeRenderProgress(body) {
  const phase = phases.includes(body?.phase) ? body.phase : null;
  if (!phase) return null;
  const percent = phase === 'done' ? 100 : whole(body.percent, 100);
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
  if (phase === 'done') event.elapsedSeconds = whole(body.elapsedSeconds, 86_400);
  return event;
}

/** Tests start from a clean slate. */
export const resetRenderProgress = () => last.clear();
