import type { RenderState } from '../domain/officeState';
import { t } from '../i18n/strings';

/** "2 dk 5 sn" / "2 min 5 s". */
export function duration(seconds: number): string {
  const s = t().render;
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  return minutes > 0 ? `${minutes} ${s.minute} ${total % 60} ${s.second}` : `${total} ${s.second}`;
}

/** Percentage bar and time left for the render in progress; nothing is shown before a render starts. */
export function RenderBar({ render }: { render: RenderState | null }) {
  if (!render) return null;
  const s = t().render;
  const working = render.phase === 'waiting' || render.phase === 'bundle' || render.phase === 'frames';
  const label = render.phase === 'waiting' ? s.waiting : render.phase === 'bundle' ? s.bundle
    : render.phase === 'failed' ? s.failed
    : render.phase === 'done' ? s.done(duration(render.elapsedSeconds ?? 0))
    : render.etaSeconds === undefined ? s.estimating : s.left(duration(render.etaSeconds));
  return (
    <div className="render-bar" data-phase={render.phase} role="status" aria-live="polite">
      <div className="render-head">
        <strong>{s.title(render.draft)}</strong>
        {render.phase !== 'waiting' && render.phase !== 'bundle' && render.phase !== 'failed' && <span>{s.frames(render.percent)}</span>}
        <em>{label}</em>
      </div>
      <progress max={100} value={render.phase === 'waiting' || render.phase === 'bundle' ? undefined : render.percent} aria-label={s.title(render.draft)} />
      {working && render.video && <small>{render.video}</small>}
    </div>
  );
}
