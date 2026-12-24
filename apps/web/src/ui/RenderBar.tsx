import { useEffect, useState } from 'react';
import type { RenderState } from '../domain/officeState';
import { t } from '../i18n/strings';

/** "2 dk 5 sn" / "1 h 2 min 5 s". */
export function duration(seconds: number): string {
  const s = t().render;
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  return [hours ? `${hours} ${s.hour}` : '', total >= 60 ? `${minutes} ${s.minute}` : '', `${total % 60} ${s.second}`].filter(Boolean).join(' ');
}

/** What the bar says at a given moment. A percent can take a minute, so the time left runs down on its own between two reports. */
export function renderLabel(render: RenderState, now: number): string {
  const s = t().render;
  const since = Math.max(0, (now - render.at) / 1000);
  switch (render.phase) {
    case 'waiting': return s.waiting;
    case 'bundle': return s.bundle;
    case 'finishing': return s.finishing(duration(since));
    case 'failed': return s.failed;
    case 'stopped': return s.stopped;
    case 'done': return render.elapsedSeconds ? s.done(duration(render.elapsedSeconds)) : s.ready;
    default: {
      if (render.etaSeconds === undefined) return s.estimating;
      const left = render.etaSeconds - since;
      return left >= 1 ? s.left(duration(left)) : s.almost;
    }
  }
}

/** Percentage bar and time left for the render in progress; nothing is shown before a render starts. */
export function RenderBar({ render }: { render: RenderState | null }) {
  const [now, setNow] = useState(Date.now);
  const counting = render?.phase === 'finishing' || (render?.phase === 'frames' && render.etaSeconds !== undefined);
  useEffect(() => {
    if (!counting) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [counting, render?.at]);
  if (!render) return null;
  const s = t().render;
  const unknown = ['waiting', 'bundle', 'finishing'].includes(render.phase);
  const detail = render.message ?? (unknown || render.phase === 'frames' ? render.video : '');
  return (
    <div className="render-bar" data-phase={render.phase}>
      <div className="render-head">
        <strong>{s.title(render.draft)}</strong>
        {['frames', 'done', 'stopped'].includes(render.phase) && <span>{s.frames(render.percent)}</span>}
        <em role={counting ? 'timer' : 'status'}>{renderLabel(render, now)}</em>
      </div>
      <progress max={100} value={unknown ? undefined : render.percent} aria-label={s.title(render.draft)} />
      {detail && <small>{detail}</small>}
    </div>
  );
}
