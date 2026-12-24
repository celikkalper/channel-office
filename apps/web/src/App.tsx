import { lazy, Suspense, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { applyEvent, createOfficeState } from './domain/officeState';
import { applyLive, calendarTab, createLiveOffice, lobbyId, onScreen, type Choice } from './live/liveJobs';
import { CalendarView } from './ui/CalendarView';
import { ChannelSummary, ChannelTabs, CloseJob, JobPicker, platformNames, ToolPicker } from './ui/ChannelTabs';
import { canUseLive, closeJob, connectLive, loadConfig, saveLanguage, savePlatform, sendDecision, type LiveStatus } from './live/liveConnection';
import type { OfficeState } from './domain/officeState';
import { SampleRunner } from './domain/sampleRunner';
import type { AgentId, ApprovalDecision, DepartmentId, TimedEvent } from './domain/types';
import type { TimeOfDay } from './scene/theme';
import { AgentDetail } from './ui/AgentDetail';
import { ApprovalCard } from './ui/ApprovalCard';
import { NewJob, PromptSummary, type StartRequest } from './ui/NewJob';
import { PromptPanel } from './ui/PromptPanel';
import { VersionsPanel } from './ui/VersionsPanel';
import { livePromptStore, localPromptStore, type PromptState } from './prompts/promptStore';
import { DepartmentList, Feed, SimpleOffice, StageStrip } from './ui/Panels';
import { RenderBar } from './ui/RenderBar';
import { getLang, setLang, type Lang } from './i18n/lang';
import { t } from './i18n/strings';

function LiveWelcome({ finished, prompts, onOpenPrompts }: { finished: boolean; prompts: PromptState; onOpenPrompts: () => void }) {
  const s = t();
  return (
    <section className="new-job">
      <h2>{finished ? s.jobDone : s.liveReady}</h2>
      <p>{s.liveHelp}</p>
      <PromptSummary state={prompts} onOpen={onOpenPrompts} />
      <p className="hint">{s.youCanType}</p>
      <ul className="commands">
        {s.commands.map(([command, meaning]) => <li key={command}><code>{command}</code><span>{meaning}</span></li>)}
      </ul>
    </section>
  );
}

const OfficeScene = lazy(() => import('./scene/OfficeScene').then((module) => ({ default: module.OfficeScene })));

const narrowQuery = '(max-width: 959px)';
function useNarrow() {
  const query = narrowQuery;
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

const reducer = (state: OfficeState, event: TimedEvent): OfficeState => applyEvent(state, event);
/** The chosen channel and job are in the address, so two browser tabs can show two channels. */
const fromAddress = (): Choice => { const hash = new URLSearchParams(location.hash.slice(1)); return { channel: hash.get('channel'), job: hash.get('job') }; };
const initialTime = (): TimeOfDay => (new Date().getHours() >= 7 && new Date().getHours() < 19 ? 'day' : 'night');

export function App() {
  const [sampleOffice, dispatchSample] = useReducer(reducer, undefined, createOfficeState);
  const [liveAll, dispatchLive] = useReducer(applyLive, undefined, createLiveOffice);
  const [choice, setChoice] = useState<Choice>(fromAddress);
  const screen = onScreen(liveAll, choice);
  const calendarOpen = choice.channel === calendarTab;
  const { tabs, tab: channelTab, job: liveJob, office: liveOffice } = screen;
  const runner = useMemo(() => new SampleRunner(dispatchSample), []);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('off');
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const live = liveStatus === 'live';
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
      onMessage: dispatchLive,
    });
  }, []);
  useEffect(() => {
    if (liveStatus !== 'live') return;
    loadConfig().then((config) => {
      if (config.language === 'tr' || config.language === 'en') { setLang(config.language); setLangState(config.language); }
    }).catch(() => {});
  }, [liveStatus]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const waitingCount = live ? tabs.reduce((sum, item) => sum + item.waiting, 0) : 0;
  const officeName = platformNames[liveAll.platform];
  const channelTitle = channelTab.channel?.name;
  useEffect(() => {
    const about = live ? [officeName, channelTitle].filter(Boolean).join(' · ') : '';
    document.title = `${waitingCount ? `(${waitingCount}) ` : ''}${about ? `${about} · ` : ''}${t().appName}`;
  }, [lang, live, officeName, channelTitle, waitingCount]);
  useEffect(() => {
    const change = () => setChoice(fromAddress());
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const s = t();
  const [time, setTime] = useState<TimeOfDay>(initialTime);
  const has3d = useMemo(canRender3d, []);
  const [simple, setSimple] = useState(!has3d);
  const [fast, setFast] = useState(false);
  const [tab, setTab] = useState<'departments' | 'feed'>('departments');
  const [focus, setFocus] = useState<DepartmentId | null>(null);
  const [selected, setSelected] = useState<AgentId | null>(null);
  const panel = useRef<HTMLElement>(null);
  const [view, setView] = useState<'office' | 'prompts' | 'versions'>('office');
  const emptyPrompts: PromptState = { items: [], activeId: null };
  const [samplePrompts, setSamplePrompts] = useState<PromptState>(emptyPrompts);
  const [livePrompts, setLivePrompts] = useState<PromptState>(emptyPrompts);
  const promptStore = live ? livePromptStore : localPromptStore;
  const prompts = live ? livePrompts : samplePrompts;
  const setPrompts = live ? setLivePrompts : setSamplePrompts;
  const narrow = useNarrow();
  const [showUpdate, setShowUpdate] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  /** Brings the panel into view: it scrolls on its own beside the scene, with the page on small screens. */
  const showPanel = () => {
    if (matchMedia(narrowQuery).matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }));
    else panel.current?.scrollTo({ top: 0 });
  };
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  useEffect(() => () => runner.stop(), [runner]);
  useEffect(() => { promptStore.load().then(setPrompts).catch(() => {}); }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { runner.speed = fast ? 4 : 1; }, [fast, runner]);
  useEffect(() => { document.documentElement.dataset.time = time; }, [time]);
  useEffect(() => { if (live && liveOffice.jobTitle && !liveOffice.jobFinished) setTab('feed'); }, [live, liveOffice.jobKind, liveOffice.jobFinished]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!office.approval) return;
    setSelected(null);
    setView('office');
    showPanel();
  }, [office.approval]); // eslint-disable-line react-hooks/exhaustive-deps

  const [lastJob, setLastJob] = useState<StartRequest>({ kind: 'video', prompt: null });
  const start = (request: StartRequest) => {
    setLastJob(request);
    setSelected(null); setFocus(null); setTab('feed');
    void runner.start(request.kind, request.prompt);
  };
  restartSample.current = () => start(lastJob);
  const openPrompts = () => { setSelected(null); setView('prompts'); setMenuOpen(false); showPanel(); };
  const openAgent = (id: AgentId) => { setView('office'); setSelected(id); showPanel(); };
  const openApproval = () => { setSelected(null); setFocus(null); setView('office'); showPanel(); };
  const choose = (next: Choice) => {
    history.replaceState(null, '', `#${new URLSearchParams(Object.entries(next).filter(([, value]) => value) as [string, string][])}`);
    setChoice(next); setSelected(null); setFocus(null); setView('office'); setDecisionError(null);
    if (!narrow) panel.current?.scrollTo({ top: 0 });
  };
  const running = office.jobTitle !== null && !office.jobFinished;
  const decide = (decision: ApprovalDecision) => {
    const approval = office.approval!;
    if (!live) return runner.decide(approval.id, decision);
    setDecisionError(null);
    sendDecision(approval.id, decision).catch((error: Error) => setDecisionError(error.message));
  };
  const approvalCard = office.approval && (
    <>
      <ApprovalCard key={office.approval.id} approval={office.approval} jobTitle={office.jobTitle ?? ''} silent={live && liveJob?.info.silent} onDecide={decide} />
      {decisionError && <p className="notice is-error decision-error" role="alert">{decisionError} {s.decisionFailed}</p>}
    </>
  );

  return (
    <div className="app" data-waiting={office.approval !== null && !(live && calendarOpen)}>
      <div className="top">
        <header>
          <h1>{s.appName}</h1>
          {live
            ? <ToolPicker platform={liveAll.platform} connected={liveAll.clients.length > 0} onChange={(platform) => void savePlatform(platform).catch(() => {})} />
            : <span className="sample">{s.sampleData}</span>}
          <button type="button" className="menu-button" aria-expanded={menuOpen} aria-controls="menu" onClick={() => setMenuOpen(!menuOpen)}>{s.menu}</button>
          <div id="menu" className="menu" data-open={menuOpen}>
            <button type="button" className="prompt-button" aria-pressed={view === 'prompts'} onClick={() => (view === 'prompts' ? setView('office') : openPrompts())}>
              {s.masterPrompt}
              {prompts.activeId && <span className="dot" aria-label={s.promptChosen} />}
            </button>
            <button type="button" onClick={() => setTime(time === 'day' ? 'night' : 'day')}>{time === 'day' ? s.toNight : s.toDay}</button>
            {has3d && <button type="button" onClick={() => setSimple(!simple)}>{simple ? s.view3d : s.viewSimple}</button>}
            <div className="lang" role="group" aria-label={s.languageLabel}>
              {(['tr', 'en'] as const).map((code) => (
                <button key={code} type="button" aria-pressed={lang === code} onClick={() => changeLang(code)}>{code.toUpperCase()}</button>
              ))}
            </div>
            <a className="version" href={`https://github.com/celikkalper/framecrew/releases/tag/v${__APP_VERSION__}`} target="_blank" rel="noreferrer" title={s.versionHint}>v{__APP_VERSION__}</a>
            {live && liveAll.news.newVersion && <button type="button" className="new-version" onClick={() => { setShowUpdate(true); setSelected(null); setView('office'); setMenuOpen(false); showPanel(); }}>{s.newVersion(liveAll.news.newVersion)}</button>}
          </div>
        </header>
        {live && <ChannelTabs tabs={tabs} selected={live && calendarOpen ? calendarTab : channelTab.key} onSelect={(key) => choose({ channel: key, job: null })} />}
      </div>

      {live && calendarOpen ? (
        <CalendarView version={liveAll.channels} jobs={liveAll.jobs} onOpen={(channel, job) => choose({ channel, job })} />
      ) : (
      <>
      <section className="job-strip" aria-label={s.jobs}>
        {live && <JobPicker jobs={channelTab.jobs} selected={liveJob?.info.id ?? null} onSelect={(id) => choose({ channel: channelTab.key, job: id })} />}
        <div className="job">
          <strong>{office.jobTitle ?? s.noJob}</strong>
          {running && !live && <button type="button" aria-pressed={fast} onClick={() => setFast(!fast)}>{fast ? s.normalSpeed : s.faster}</button>}
          {office.jobTitle && !live && <button type="button" onClick={() => start(lastJob)}>{s.restart}</button>}
          {liveJob && live && (
            <>
              <button type="button" aria-pressed={view === 'versions'} onClick={() => { setSelected(null); setView(view === 'versions' ? 'office' : 'versions'); showPanel(); }}>{s.versions}</button>
              <CloseJob key={liveJob.info.id} job={liveJob} onClose={() => { choose({ channel: channelTab.key, job: null }); void closeJob(liveJob.info.id).catch(() => {}); }} />
            </>
          )}
        </div>
        <RenderBar render={office.render} />
        <StageStrip office={office} />
      </section>

      <main className="view">
        {simple
          ? <SimpleOffice office={office} onSelect={openAgent} />
          : (
            <Suspense fallback={<p className="loading">{s.opening}</p>}>
              <OfficeScene office={office} time={time} calm={calm} still={narrow} focus={focus} selected={selected} onFocus={setFocus} onSelect={openAgent} onOpenApproval={openApproval} />
            </Suspense>
          )}
      </main>

      <aside ref={panel} aria-label={s.panel}>
        {view === 'prompts' && !selected ? (
          <PromptPanel key={live ? 'live' : 'sample'} store={promptStore} live={live} onChange={setPrompts} onClose={() => setView('office')} />
        ) : view === 'versions' && live && !selected ? (
          <VersionsPanel key={liveJob?.info.id ?? lobbyId} jobId={liveJob?.info.id ?? null} busy={Object.values(office.agents).some((agent) => agent.status === 'working')} refreshKey={office.log.length} onClose={() => setView('office')} />
        ) : (
        <>
        {!selected && approvalCard}
        {!selected && live && showUpdate && liveAll.news.newVersion && (
          <section className="update-help">
            <h2>{s.newVersion(liveAll.news.newVersion)}</h2>
            <p>{s.updateHelp}</p>
            <pre><code>npm run update</code></pre>
            <p>{s.updateKeeps}</p>
            <div className="actions">
              <a href={`https://github.com/celikkalper/framecrew/releases/tag/v${liveAll.news.newVersion}`} target="_blank" rel="noreferrer">{s.whatsNew}</a>
              <button type="button" onClick={() => setShowUpdate(false)}>{s.closeNotice}</button>
            </div>
          </section>
        )}
        {!selected && live && liveAll.news.notesToCompare.length > 0 && (
          <section className="notes-help">
            <h2>{s.notesCompare}</h2>
            <p>{s.notesCompareHelp}</p>
            <ul>{liveAll.news.notesToCompare.slice(0, 5).map((note) => <li key={note}>{note}</li>)}</ul>
          </section>
        )}
        {!selected && !office.approval && live && liveJob?.info.unheard && <section className="unheard" role="status"><h2>{s.decisionKept}</h2><p>{s.decisionKeptHelp}</p></section>}
        {live && !office.jobTitle && !selected && channelTab.channel && <ChannelSummary channel={channelTab.channel} />}
        {(!office.jobTitle || office.jobFinished) && !selected && (live
          ? <LiveWelcome finished={office.jobFinished} prompts={prompts} onOpenPrompts={openPrompts} />
          : <NewJob finished={office.jobFinished} prompts={prompts} onStart={start} onOpenPrompts={openPrompts} />)}

        {selected ? (
          <AgentDetail id={selected} state={office.agents[selected]} live={live} officePlatform={liveAll.platform} onClose={() => setSelected(null)} />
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
        </>
        )}
      </aside>
      </>
      )}
    </div>
  );
}
