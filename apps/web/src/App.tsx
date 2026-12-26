import { lazy, Suspense, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Box, LayoutGrid, Moon, Sun } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { applyEvent, createOfficeState } from './domain/officeState';
import { applyLive, calendarTab, createLiveOffice, lobbyId, onScreen, type ChannelTab, type Choice, type LiveJob } from './live/liveJobs';
import { CalendarView } from './ui/CalendarView';
import { ChannelSummary, ChannelTabs, CloseJob, JobPicker, platformNames, ToolBadge } from './ui/ChannelTabs';
import { canUseLive, closeJob, connectLive, loadConfig, saveLanguage, sendDecision, type LiveStatus } from './live/liveConnection';
import type { OfficeState } from './domain/officeState';
import { SampleRunner } from './domain/sampleRunner';
import { sampleChannels, sampleJobChannel, sampleSource } from './domain/sampleChannels';
import type { AgentId, ApprovalDecision, DepartmentId, TimedEvent } from './domain/types';
import type { TimeOfDay } from './scene/theme';
import { AgentDetail } from './ui/AgentDetail';
import { ApprovalCard } from './ui/ApprovalCard';
import { NewJob, PromptSummary, type StartRequest } from './ui/NewJob';
import { PromptPanel } from './ui/PromptPanel';
import { VersionsPanel } from './ui/VersionsPanel';
import { livePromptStore, localPromptStore, type PromptState } from './prompts/promptStore';
import { Actions, Hint, Notice, Panel, Segmented, Tabbed, Title } from './ui/kit';
import { DepartmentList, Feed, SimpleOffice, StageStrip } from './ui/Panels';
import { WorkBar } from './ui/WorkBar';
import { getLang, setLang, type Lang } from './i18n/lang';
import { t } from './i18n/strings';

function LiveWelcome({ finished, prompts, onOpenPrompts }: { finished: boolean; prompts: PromptState; onOpenPrompts: () => void }) {
  const s = t();
  return (
    <Panel>
      <Title>{finished ? s.jobDone : s.liveReady}</Title>
      <Hint>{s.liveHelp}</Hint>
      <PromptSummary state={prompts} onOpen={onOpenPrompts} />
      <Hint>{s.youCanType}</Hint>
      <ul className="mt-2.5 grid gap-2">
        {s.commands.map(([command, meaning]) => <li key={command} className="grid"><code className="font-sans text-sm font-semibold">{command}</code><span className="text-[13px] text-muted-foreground">{meaning}</span></li>)}
      </ul>
    </Panel>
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

const emptyOffice = createOfficeState();
const noJobs: LiveJob[] = [];

export function App() {
  const [sampleOffice, dispatchSample] = useReducer(reducer, undefined, createOfficeState);
  const [liveAll, dispatchLive] = useReducer(applyLive, undefined, createLiveOffice);
  const [choice, setChoice] = useState<Choice>(fromAddress);
  const screen = onScreen(liveAll, choice);
  const calendarOpen = choice.channel === calendarTab;
  const { job: liveJob, office: liveOffice } = screen;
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
  // The demo shows made-up channels. A page of this computer that waits for its office does not: its real channels come back in a moment.
  const demo = !live && !canUseLive();
  const demoChannels = useMemo(() => (demo ? sampleChannels() : []), [demo, lang]);
  const demoTabs = demoChannels.map((channel): ChannelTab => { const own = channel.slug === sampleJobChannel; return { key: channel.slug, channel, jobs: [], waiting: own && sampleOffice.approval ? 1 : 0, running: own && sampleOffice.jobTitle !== null && !sampleOffice.jobFinished }; });
  const tabs = demo ? demoTabs : screen.tabs;
  const channelTab = demo ? demoTabs.find((item) => item.key === choice.channel) ?? demoTabs[0]! : screen.tab;
  const showChannels = live || demo;
  /** A demo channel without the sample job: an empty office and its list of videos. */
  const quiet = demo && channelTab.key !== sampleJobChannel;
  const office = live ? liveOffice : quiet ? emptyOffice : sampleOffice;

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
      {decisionError && <Notice error className="px-4 pb-3" role="alert">{decisionError} {s.decisionFailed}</Notice>}
    </>
  );

  return (
    <div className="group/app flex min-h-dvh flex-col gap-2.5 pb-[env(safe-area-inset-bottom)] lg:grid lg:h-dvh lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_clamp(370px,36vw,600px)] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-0 lg:pb-0" data-waiting={office.approval !== null && !(showChannels && calendarOpen)}>
      <div className="sticky top-0 z-40 grid gap-2 border-b bg-background px-3 pt-[calc(8px+env(safe-area-inset-top))] pb-2 lg:relative lg:col-span-full lg:border-0 lg:px-4 lg:pt-2.5">
        <header className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-extrabold tracking-tight lg:text-xl">{s.appName}</h1>
          {live
            ? <ToolBadge platform={liveAll.platform} connected={liveAll.clients.length > 0} />
            : <span className="rounded-md bg-work-bg px-2 py-0.5 text-xs font-semibold text-work">{s.sampleData}</span>}
          <Button className="ml-auto lg:hidden" aria-expanded={menuOpen} aria-controls="menu" onClick={() => setMenuOpen(!menuOpen)}>{s.menu}</Button>
          <div id="menu" className={cn('w-full flex-wrap items-center gap-2 lg:ml-auto lg:flex lg:w-auto', menuOpen ? 'flex' : 'hidden')}>
            <Button className="aria-pressed:bg-foreground aria-pressed:text-background" aria-pressed={view === 'prompts'} onClick={() => (view === 'prompts' ? setView('office') : openPrompts())}>
              {s.masterPrompt}
              {prompts.activeId && <span className="size-2 rounded-full bg-[#2fa583]" aria-label={s.promptChosen} />}
            </Button>
            <Button size="icon-sm" title={time === 'day' ? s.toNight : s.toDay} aria-label={time === 'day' ? s.toNight : s.toDay} onClick={() => setTime(time === 'day' ? 'night' : 'day')}>{time === 'day' ? <Moon /> : <Sun />}</Button>
            {has3d && <Button size="icon-sm" title={simple ? s.view3d : s.viewSimple} aria-label={simple ? s.view3d : s.viewSimple} onClick={() => setSimple(!simple)}>{simple ? <Box /> : <LayoutGrid />}</Button>}
            <Segmented label={s.languageLabel} value={lang} onChange={changeLang} options={[['tr', 'TR'], ['en', 'EN']] as const} />
            <a className="px-1 py-2 text-xs font-semibold opacity-80 hover:underline hover:opacity-100" href={`https://github.com/celikkalper/framecrew/releases/tag/v${__APP_VERSION__}`} target="_blank" rel="noreferrer" title={s.versionHint}>v{__APP_VERSION__}</a>
            {live && liveAll.news.newVersion && <Button variant="default" onClick={() => { setShowUpdate(true); setSelected(null); setView('office'); setMenuOpen(false); showPanel(); }}>{s.newVersion(liveAll.news.newVersion)}</Button>}
          </div>
        </header>
        {showChannels && <ChannelTabs tabs={tabs} selected={calendarOpen ? calendarTab : channelTab.key} onSelect={(key) => choose({ channel: key, job: null })} />}
      </div>

      {showChannels && calendarOpen ? (
        <CalendarView version={demo ? demoChannels : liveAll.channels} jobs={demo ? noJobs : liveAll.jobs} source={demo ? sampleSource : undefined} onOpen={(channel, job) => choose({ channel, job })} />
      ) : (
      <>
      <section className="order-1 mx-3 rounded-xl border bg-card px-3 py-2.5 lg:order-none lg:mx-4 lg:mb-4 lg:[grid-area:3/1]" aria-label={s.jobs}>
        {live && <JobPicker jobs={channelTab.jobs} selected={liveJob?.info.id ?? null} onSelect={(id) => choose({ channel: channelTab.key, job: id })} />}
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <strong className="flex-[1_1_100%] text-[15px] leading-snug font-bold wrap-anywhere sm:flex-[1_1_200px] lg:flex-auto lg:truncate">{office.jobTitle ?? s.noJob}</strong>
          {running && !live && <Button aria-pressed={fast} onClick={() => setFast(!fast)}>{fast ? s.normalSpeed : s.faster}</Button>}
          {office.jobTitle && !live && <Button onClick={() => start(lastJob)}>{s.restart}</Button>}
          {liveJob && live && (
            <>
              <Button aria-pressed={view === 'versions'} onClick={() => { setSelected(null); setView(view === 'versions' ? 'office' : 'versions'); showPanel(); }}>{s.versions}</Button>
              <CloseJob key={liveJob.info.id} job={liveJob} onClose={() => { choose({ channel: channelTab.key, job: null }); void closeJob(liveJob.info.id).catch(() => {}); }} />
            </>
          )}
        </div>
        <WorkBar office={office} progress={live ? liveJob?.info.progress : undefined} chatClosed={live && liveJob?.info.connected === false} />
        {!simple && <StageStrip office={office} />}
      </section>

      <main className={cn('relative order-2 overflow-hidden lg:order-none lg:h-auto lg:[grid-area:2/1] [&_canvas]:touch-pan-y! lg:[&_canvas]:touch-none!', !simple && 'h-[clamp(270px,82vw,480px)] sm:h-[clamp(380px,60vw,560px)]')}>
        {simple
          ? <SimpleOffice office={office} onSelect={openAgent} />
          : (
            <Suspense fallback={<p className="absolute inset-0 grid place-content-center text-muted-foreground">{s.opening}</p>}>
              <OfficeScene office={office} time={time} calm={calm} still={narrow} focus={focus} selected={selected} onFocus={setFocus} onSelect={openAgent} onOpenApproval={openApproval} />
            </Suspense>
          )}
      </main>

      <aside className="order-3 flex-[1_0_auto] scroll-mt-32 rounded-t-2xl border-t bg-panel max-lg:group-data-[waiting=true]/app:order-1 max-lg:group-data-[waiting=true]/app:mx-3 max-lg:group-data-[waiting=true]/app:flex-none max-lg:group-data-[waiting=true]/app:overflow-hidden max-lg:group-data-[waiting=true]/app:rounded-2xl max-lg:group-data-[waiting=true]/app:border lg:order-none lg:mr-4 lg:mb-4 lg:overflow-y-auto lg:rounded-2xl lg:border lg:backdrop-blur-xl lg:[grid-area:2/2/4/3] lg:[scrollbar-width:thin]" ref={panel} aria-label={s.panel}>
        {view === 'prompts' && !selected ? (
          <PromptPanel key={live ? 'live' : 'sample'} store={promptStore} live={live} onChange={setPrompts} onClose={() => setView('office')} />
        ) : view === 'versions' && live && !selected ? (
          <VersionsPanel key={liveJob?.info.id ?? lobbyId} jobId={liveJob?.info.id ?? null} busy={Object.values(office.agents).some((agent) => agent.status === 'working')} refreshKey={office.log.length} onClose={() => setView('office')} />
        ) : (
        <>
        {!selected && approvalCard}
        {!selected && live && showUpdate && liveAll.news.newVersion && (
          <Panel>
            <Title>{s.newVersion(liveAll.news.newVersion)}</Title>
            <Hint>{s.updateHelp}</Hint>
            <pre className="mt-2.5 overflow-x-auto rounded-md bg-muted px-3 py-2 text-[13px]"><code>npm run update</code></pre>
            <Hint>{s.updateKeeps}</Hint>
            <Actions>
              <a className={buttonVariants()} href={`https://github.com/celikkalper/framecrew/releases/tag/v${liveAll.news.newVersion}`} target="_blank" rel="noreferrer">{s.whatsNew}</a>
              <Button onClick={() => setShowUpdate(false)}>{s.closeNotice}</Button>
            </Actions>
          </Panel>
        )}
        {!selected && live && liveAll.news.notesToCompare.length > 0 && (
          <Panel>
            <Title>{s.notesCompare}</Title>
            <Hint>{s.notesCompareHelp}</Hint>
            <ul className="mt-2 list-disc pl-4.5 text-[13px] wrap-anywhere">{liveAll.news.notesToCompare.slice(0, 5).map((note) => <li key={note}>{note}</li>)}</ul>
          </Panel>
        )}
        {!selected && !office.approval && live && liveJob?.info.unheard && <Panel className="border-t-4 border-t-primary" role="status"><Title>{s.decisionKept}</Title><Hint>{s.decisionKeptHelp}</Hint></Panel>}
        {(live || quiet) && !office.jobTitle && !selected && channelTab.channel && <ChannelSummary channel={channelTab.channel} />}
        {(!office.jobTitle || office.jobFinished) && !selected && !quiet && (live
          ? <LiveWelcome finished={office.jobFinished} prompts={prompts} onOpenPrompts={openPrompts} />
          : <NewJob finished={office.jobFinished} prompts={prompts} onStart={start} onOpenPrompts={openPrompts} />)}

        {selected ? (
          <AgentDetail id={selected} state={office.agents[selected]} live={live} officePlatform={liveAll.platform} onClose={() => setSelected(null)} />
        ) : (
          <Panel>
            <Tabbed label={s.panel} value={tab} onChange={setTab} options={[['departments', s.departments], ['feed', s.feed]] as const}>
              <TabsContent value="departments"><DepartmentList office={office} focus={focus} onFocus={setFocus} onSelect={openAgent} /></TabsContent>
              <TabsContent value="feed"><Feed office={office} /></TabsContent>
            </Tabbed>
          </Panel>
        )}
        </>
        )}
      </aside>
      </>
      )}
    </div>
  );
}
