import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getAgent } from '../domain/catalog';
import { applyEvent, createOfficeState } from '../domain/officeState';
import { SampleRunner } from '../domain/sampleRunner';
import type { AgentId, ApprovalDecision, DepartmentId, TimedEvent } from '../domain/types';
import { pick, setLang } from '../i18n/lang';
import { OfficeScene } from '../scene/OfficeScene';

const speed = 2.2;

/** The live office on the website: a sample video goes from desk to desk, and the visitor gives the approvals. */
function HeroOffice({ onReady }: { onReady: () => void }) {
  const [office, dispatch] = useReducer((state: ReturnType<typeof createOfficeState>, event: TimedEvent) => applyEvent(state, event), undefined, createOfficeState);
  const runner = useMemo(() => new SampleRunner(dispatch), []);
  const [focus, setFocus] = useState<DepartmentId | null>(null);
  const [hidden, setHidden] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [option, setOption] = useState<string | undefined>();
  const box = useRef<HTMLDivElement>(null);
  const { approval } = office;

  useEffect(() => {
    runner.speed = speed;
    void runner.start('video');
    const ready = setTimeout(onReady, 600);
    const seen = new IntersectionObserver(([entry]) => setHidden(!entry!.isIntersecting));
    seen.observe(box.current!);
    return () => { clearTimeout(ready); seen.disconnect(); runner.stop(); };
  }, [runner]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setOption(approval?.options?.[0]?.id); }, [approval]);

  const last = [...office.log].reverse().find((event) => event.type === 'agent.progressed' || event.type === 'agent.started');
  const busy = (Object.entries(office.agents) as [AgentId, (typeof office.agents)[AgentId]][]).filter(([, agent]) => agent.status === 'working').map(([id]) => getAgent(id).name);
  const decide = (decision: ApprovalDecision) => runner.decide(approval!.id, decision);
  const canReturn = approval?.kind === 'script' || approval?.kind === 'idea';

  return (
    <>
      <div ref={box} className="live-office">
        <OfficeScene office={office} time="day" calm={false} still paused={hidden || stopped} focus={focus} selected={null} onFocus={setFocus} onSelect={() => {}} onOpenApproval={() => {}} />
      </div>
      <div className="live-card" aria-live="polite" data-waiting={approval !== null}>
        {approval ? (
          <>
            <strong>{approval.title}</strong>
            {approval.options && approval.kind === 'idea'
              ? approval.options.map((item) => (
                <label key={item.id}><input type="radio" name="idea" checked={option === item.id} onChange={() => setOption(item.id)} />{item.title}</label>
              ))
              : <p>{approval.body.split('\n').filter((line) => line && line !== line.toUpperCase())[0]}</p>}
            <div className="live-card__actions">
              <button type="button" data-main onClick={() => decide({ approved: true, ...(option ? { optionId: option } : {}) })}>{pick('Onayla', 'Approve')}</button>
              {canReturn && <button type="button" onClick={() => decide({ approved: false, note: pick('Daha kısa olsun', 'Make it shorter') })}>{pick('Geri gönder', 'Send back')}</button>}
            </div>
          </>
        ) : office.jobFinished ? (
          <>
            <strong>{pick('Video hazır', 'The video is ready')}</strong>
            <div className="live-card__actions"><button type="button" data-main onClick={() => void runner.start('video')}>{pick('Baştan izle', 'Watch again')}</button></div>
          </>
        ) : (
          <>
            <strong>{busy.join(', ') || pick('Ekip hazırlanıyor', 'The crew is getting ready')}</strong>
            <p>{last && 'text' in last ? last.text : last && 'task' in last ? last.task : ' '}</p>
          </>
        )}
      </div>
      <button type="button" className="loop-pause live-pause" aria-pressed={stopped} aria-label={stopped ? pick('Devam ettir', 'Play') : pick('Durdur', 'Pause')} onClick={() => { setStopped(!stopped); runner.speed = stopped ? speed : 0.0001; }}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">{stopped ? <path d="M3 1.5v9l7.5-4.5z" /> : <path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" />}</svg>
      </button>
    </>
  );
}

export function mount(host: HTMLElement) {
  setLang(document.documentElement.lang === 'tr' ? 'tr' : 'en');
  const layer = document.createElement('div');
  layer.className = 'live';
  host.append(layer);
  createRoot(layer).render(<HeroOffice onReady={() => { host.dataset.live = 'on'; }} />);
}
