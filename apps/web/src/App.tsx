import { lazy, Suspense, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { applyEvent, createOfficeState } from './domain/officeState';
import { canUseLive, connectLive, loadConfig, saveLanguage, sendDecision, type LiveStatus } from './live/liveConnection';
import type { OfficeState } from './domain/officeState';
import { SampleRunner } from './domain/sampleRunner';
import type { AgentId, ApprovalDecision, DepartmentId, TimedEvent } from './domain/types';
import type { TimeOfDay } from './scene/theme';
import { AgentDetail } from './ui/AgentDetail';
import { ApprovalCard } from './ui/ApprovalCard';
import { NewJob, type StartRequest } from './ui/NewJob';
import { DepartmentList, Feed, SimpleOffice, StageStrip } from './ui/Panels';
import { getLang, setLang, type Lang } from './i18n/lang';
import { t } from './i18n/strings';

function LiveWelcome({ finished }: { finished: boolean }) {
  const s = t();
  return (
    <section className="new-job">
      <h2>{finished ? s.jobDone : s.liveReady}</h2>
      <p>{s.liveHelp}</p>
      <p className="hint">{s.youCanType}</p>
      <ul className="commands">
        {s.commands.map(([command, meaning]) => <li key={command}><code>{command}</code><span>{meaning}</span></li>)}
      </ul>
    </section>
  );
}

const OfficeScene = lazy(() => import('./scene/OfficeScene').then((module) => ({ default: module.OfficeScene })));

function useNarrow() {
  const query = '(max-width: 900px)';
  const [narrow, setNarrow] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const change = () => setNarrow(list.matches);
    list.addEventListener('change', change);
    return () => list.removeEventListener('change', change);
  }, []);
  return narrow;
}

function canRender3d() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

type Action = TimedEvent | { type: 'reset'; events: TimedEvent[] };
const reducer = (state: OfficeState, action: Action): OfficeState =>
  action.type === 'reset' ? action.events.reduce(applyEvent, createOfficeState()) : applyEvent(state, action);
const initialTime = (): TimeOfDay => (new Date().getHours() >= 7 && new Date().getHours() < 19 ? 'day' : 'night');

export function App() {
  const [sampleOffice, dispatchSample] = useReducer(reducer, undefined, createOfficeState);
  const [liveOffice, dispatchLive] = useReducer(reducer, undefined, createOfficeState);
  const runner = useMemo(() => new SampleRunner(dispatchSample), []);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('off');
  const [showSample, setShowSample] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const live = liveStatus === 'live' && !showSample;
  const restartSample = useRef<(() => void) | null>(null);
  const [lang, setLangState] = useState<Lang>(getLang);
  const changeLang = (next: Lang) => {
    setLang(next);
    setLangState(next);
    if (liveStatus === 'live') void saveLanguage(next).catch(() => {});
    // A running sample job was written in the old language; start it again in the new one.
    if (!live && sampleOffice.jobTitle && !sampleOffice.jobFinished) restartSample.current?.();
  };
  const office = live ? liveOffice : sampleOffice;

  useEffect(() => {
    if (!canUseLive()) return;
    return connectLive({
      onStatus: setLiveStatus,
      onSnapshot: (events) => dispatchLive({ type: 'reset', events }),
      onEvent: dispatchLive,
    });
  }, []);
  useEffect(() => {
    if (liveStatus !== 'live') return;
    loadConfig().then((config) => {
      if (config.language === 'tr' || config.language === 'en') { setLang(config.language); setLangState(config.language); }
    }).catch(() => {});
  }, [liveStatus]);
  useEffect(() => { document.documentElement.lang = lang; document.title = t().appName; }, [lang]);
  const s = t();
  const [time, setTime] = useState<TimeOfDay>(initialTime);
  const has3d = useMemo(canRender3d, []);
  const [simple, setSimple] = useState(!has3d);
  const [fast, setFast] = useState(false);
  const [tab, setTab] = useState<'departments' | 'feed'>('departments');
  const [focus, setFocus] = useState<DepartmentId | null>(null);
  const [selected, setSelected] = useState<AgentId | null>(null);
  const panel = useRef<HTMLElement>(null);
  const narrow = useNarrow();
  const [sheetOpen, setSheetOpen] = useState(true);
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  useEffect(() => () => runner.stop(), [runner]);
  useEffect(() => { runner.speed = fast ? 4 : 1; }, [fast, runner]);
  useEffect(() => { document.documentElement.dataset.time = time; }, [time]);
  useEffect(() => { if (live && liveOffice.jobTitle && !liveOffice.jobFinished) setTab('feed'); }, [live, liveOffice.jobKind, liveOffice.jobFinished]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!office.approval) return;
    setSelected(null);
    setSheetOpen(true);
    panel.current?.scrollTo({ top: 0 });
  }, [office.approval]);

  const [lastJob, setLastJob] = useState<StartRequest>({ kind: 'video', prompt: null });
  const start = (request: StartRequest) => {
    setLastJob(request);
    setSelected(null); setFocus(null); setTab('feed');
    void runner.start(request.kind, request.prompt);
  };
  restartSample.current = () => start(lastJob);
  const openAgent = (id: AgentId) => { setSelected(id); panel.current?.scrollTo({ top: 0 }); };
  const openApproval = () => { setSelected(null); setFocus(null); setSheetOpen(true); panel.current?.scrollTo({ top: 0 }); };
  const running = office.jobTitle !== null && !office.jobFinished;
  const decide = (decision: ApprovalDecision) => {
    const approval = office.approval!;
    if (!live) return runner.decide(approval.id, decision);
    setDecisionError(null);
    sendDecision(approval.id, decision).catch((error: Error) => setDecisionError(error.message));
  };
  const approvalCard = office.approval && (
    <>
      <ApprovalCard key={office.approval.id} approval={office.approval} jobTitle={office.jobTitle ?? ''} onDecide={decide} />
      {decisionError && <p className="notice is-error decision-error" role="alert">{decisionError} {s.decisionFailed}</p>}
    </>
  );

  return (
    <div className="app">
      <main className="stage-area">
        <header>
          <h1>{s.appName}</h1>
          {live ? <span className="live-badge">{s.live}</span> : <span className="sample">{s.sampleData}</span>}
          {liveStatus === 'live' && (
            <button type="button" className="mode-switch" onClick={() => setShowSample(!showSample)}>{showSample ? s.backToLive : s.showSample}</button>
          )}
          <div className="toggles">
            <div className="lang" role="group" aria-label={s.languageLabel}>
              {(['tr', 'en'] as const).map((code) => (
                <button key={code} type="button" aria-pressed={lang === code} onClick={() => changeLang(code)}>{code.toUpperCase()}</button>
              ))}
            </div>
            <button type="button" onClick={() => setTime(time === 'day' ? 'night' : 'day')}>{time === 'day' ? s.toNight : s.toDay}</button>
            {has3d && <button type="button" onClick={() => setSimple(!simple)}>{simple ? s.view3d : s.viewSimple}</button>}
          </div>
        </header>
        <div className="view">
          {simple
            ? <SimpleOffice office={office} onSelect={openAgent} />
            : (
              <Suspense fallback={<p className="loading">{s.opening}</p>}>
                <OfficeScene office={office} time={time} calm={calm} focus={focus} selected={selected} onFocus={setFocus} onSelect={openAgent} onOpenApproval={openApproval} />
              </Suspense>
            )}
        </div>
        <footer>
          <div className="job">
            <strong>{office.jobTitle ?? s.noJob}</strong>
            {running && !live && <button type="button" aria-pressed={fast} onClick={() => setFast(!fast)}>{fast ? s.normalSpeed : s.faster}</button>}
            {office.jobTitle && !live && <button type="button" onClick={() => start(lastJob)}>{s.restart}</button>}
          </div>
          <StageStrip office={office} />
        </footer>
      </main>

      <aside ref={panel} aria-label={s.panel}>
        {!narrow && !selected && approvalCard}
        {(!office.jobTitle || office.jobFinished) && !selected && (live
          ? <LiveWelcome finished={office.jobFinished} />
          : <NewJob finished={office.jobFinished} onStart={start} />)}

        {selected ? (
          <AgentDetail id={selected} state={office.agents[selected]} onClose={() => setSelected(null)} />
        ) : (
          <section className="lists">
            <div className="tabs" role="tablist" aria-label="Panel">
              <button type="button" role="tab" id="tab-departments" aria-controls="tab-panel" aria-selected={tab === 'departments'} onClick={() => setTab('departments')}>{s.departments}</button>
              <button type="button" role="tab" id="tab-feed" aria-controls="tab-panel" aria-selected={tab === 'feed'} onClick={() => setTab('feed')}>{s.feed}</button>
            </div>
            <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
              {tab === 'departments'
                ? <DepartmentList office={office} focus={focus} onFocus={setFocus} onSelect={openAgent} />
                : <Feed office={office} />}
            </div>
          </section>
        )}
      </aside>

      {narrow && office.approval && (sheetOpen ? (
        <div className="sheet" role="dialog" aria-modal="true" aria-label={s.awaitingYou}>
          <div className="sheet-body">
            <button type="button" className="sheet-close" onClick={() => setSheetOpen(false)}>{s.showOffice}</button>
            {approvalCard}
          </div>
        </div>
      ) : (
        <button type="button" className="sheet-reopen primary" onClick={() => setSheetOpen(true)}>{s.reopenCard}</button>
      ))}
    </div>
  );
}
