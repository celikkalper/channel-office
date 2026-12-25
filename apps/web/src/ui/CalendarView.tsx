import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight, CircleHelp, Clock, Lightbulb, Link, Lock, Package, Plus, Smartphone, TriangleAlert, Wrench, X, type LucideIcon } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { loadCalendar, markVideo, mediaUrl, refreshCalendar, type CalendarChannel, type CalendarData, type CalendarItem, type CalendarNotice, type CalendarStatus, type VideoKind, type VideoMark } from '../live/liveConnection';
import type { Channel, LiveJob } from '../live/liveJobs';
import { Actions, Empty, Hint, Notice, Segmented, Title } from './kit';
import { PhonePanel, phoneSource } from './PhonePanel';
import { channelColours } from './channelColours';
import { dayKey, entriesByDay, groupNotices, kindOf, monthDays, type DayEntry } from './calendarDays';

/** Every state has its colour and its sign; the channel is told by the round badge, a video that is not a long one by its tag. */
const states: Record<CalendarStatus | 'free', { icon: LucideIcon; colour: string }> = {
  published: { icon: Check, colour: '#1c8a53' }, unlisted: { icon: Link, colour: '#0c858c' }, scheduled: { icon: Clock, colour: '#2468d0' }, uploaded: { icon: Lock, colour: '#46596a' },
  ready: { icon: Package, colour: '#a86a00' }, production: { icon: Wrench, colour: '#8248cc' }, idea: { icon: Lightbulb, colour: '#6d8086' },
  unconfirmed: { icon: CircleHelp, colour: '#c2541a' }, notPublic: { icon: TriangleAlert, colour: '#c9301f' }, notPosted: { icon: TriangleAlert, colour: '#c9301f' }, missing: { icon: X, colour: '#c9301f' }, free: { icon: Plus, colour: '#6d8086' },
};
const stateColour = (name: keyof typeof states) => ({ '--state': states[name].colour }) as CSSProperties;

function StateIcon({ name }: { name: keyof typeof states }) {
  const Shape = states[name].icon;
  return <i aria-hidden="true" style={stateColour(name)} className={cn('grid size-4 flex-none place-content-center rounded-[4px]', name === 'free' ? 'border border-dashed border-state' : 'bg-state text-white')}><Shape className="size-3" strokeWidth={2.5} /></i>;
}

function ChannelBadge({ channel, style }: { channel: CalendarChannel | undefined; style: CSSProperties | undefined }) {
  const [failed, setFailed] = useState(false);
  return channel?.logo && !failed
    ? <img src={mediaUrl(channel.logo)} alt="" onError={() => setFailed(true)} style={style} className="size-4 flex-none rounded-full border border-channel object-cover" />
    : <i aria-hidden="true" style={style} className="grid size-4 flex-none place-content-center rounded-full bg-channel text-[10px] leading-none font-bold text-white not-italic">{(channel?.name ?? '?').slice(0, 1).toLocaleUpperCase()}</i>;
}

/** What is not a long video: each place has its own colour. */
const kinds: VideoKind[] = ['long', 'shorts', 'instagram', 'tiktok'];
const kindColour: Record<VideoKind, string> = { long: 'bg-foreground text-background hover:bg-foreground hover:text-background', shorts: 'bg-shorts hover:bg-shorts', instagram: 'bg-instagram hover:bg-instagram', tiktok: 'bg-tiktok hover:bg-tiktok dark:border-white/40 dark:aria-pressed:border-white/40' };

/** `tight` leaves out the word where a day of the month is too narrow for it. */
function KindTag({ kind, tight = false }: { kind: VideoKind; tight?: boolean }) {
  if (kind === 'long') return null;
  return <span className={cn('inline-flex h-4 flex-none items-center gap-0.5 rounded-[4px] border border-transparent px-1 text-[10px] leading-none font-bold text-white', kindColour[kind])}><Smartphone className={cn('size-2.5 flex-none', tight && 'xl:hidden')} aria-hidden="true" /><span className={cn(tight && 'sr-only xl:not-sr-only')}>{t().calendar.tag[kind]}</span></span>;
}

/** On: filled, with a tick. Off: an empty dashed outline. */
function FilterButton({ on, className, style, onClick, children }: { on: boolean; className: string; style?: CSSProperties; onClick: () => void; children: ReactNode }) {
  return (
    <Button aria-pressed={on} style={style} onClick={onClick} className={cn(on ? cn('border-transparent text-white hover:text-white hover:opacity-90 aria-pressed:border-transparent', className) : 'border-dashed border-muted-foreground bg-transparent text-muted-foreground line-through decoration-1')}>
      {on && <Check aria-hidden="true" strokeWidth={3} />}{children}
    </Button>
  );
}

const box = 'block gap-0 p-3.5 shadow-none';
const frame = 'mx-3 mb-3 grid content-start gap-3 lg:mx-0 lg:mb-0 lg:grid-cols-[minmax(0,1fr)_clamp(290px,25vw,380px)] lg:overflow-y-auto lg:px-4 lg:pb-4 lg:[grid-area:2/1/4/3] lg:[scrollbar-width:thin]';
const swatch = 'size-2.5 flex-none rounded-[3px]';
const entryClass = (full: boolean) => cn('block w-full rounded-md border border-l-4 border-state text-left leading-snug font-medium', full ? 'px-2.5 py-2 text-[13px]' : 'px-1.5 py-1 text-xs');
const filled = 'bg-[color-mix(in_srgb,var(--state)_20%,var(--cell))] hover:bg-[color-mix(in_srgb,var(--state)_32%,var(--cell))]';

const always: CalendarStatus[] = ['published', 'scheduled', 'uploaded', 'ready', 'production', 'idea'];
const legend = Object.keys(states);

const format = (value: string | Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(), options).format(new Date(value));
const clock = (at: string) => format(at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const moment = (at: string) => format(at, { day: 'numeric', month: 'long', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const narrowQuery = '(max-width: 759px)';

const whyNot = (reason?: string) => { const { why } = t().calendar; return why[reason as keyof typeof why] ?? why.other; };

function noticeText(notice: CalendarNotice): string {
  const s = t().calendar;
  const [title, when] = [notice.title ?? '', notice.at ? moment(notice.at) : ''];
  switch (notice.kind) {
    case 'missing': return s.notice.missing(title);
    case 'notPublic': return s.notice.notPublic(title);
    case 'notPosted': return s.notice.notPosted(title, whyNot(notice.reason));
    case 'overdue': return s.notice.overdue(title, when);
    case 'soon': return s.notice.soon(title, when, s.status[notice.status ?? 'idea']);
    case 'clash': return s.notice.clash(title, when, notice.other ?? '');
    default: return '';
  }
}

const officeSource = { load: loadCalendar, refresh: refreshCalendar, phone: phoneSource, mark: markVideo };

/** Every channel's publish dates in one place. It only shows: dates are set by the agents, YouTube is only read. */
export function CalendarView({ version, jobs, source = officeSource, onOpen }: { version: Channel[]; jobs: LiveJob[]; source?: typeof officeSource; onOpen: (channel: string, job: string | null) => void }) {
  const s = t().calendar;
  const [data, setData] = useState<CalendarData | null>(null);
  const [error, setError] = useState(false);
  const [message, setMessage] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [shown, setShown] = useState(() => ({ year: new Date().getFullYear(), month: new Date().getMonth() }));
  const [view, setView] = useState<'month' | 'list'>('month');
  const [narrow, setNarrow] = useState(() => matchMedia(narrowQuery).matches);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [off, setOff] = useState<ReadonlySet<VideoKind>>(new Set());
  const [open, setOpen] = useState<CalendarItem | null>(null);

  useEffect(() => {
    const list = matchMedia(narrowQuery);
    const change = () => setNarrow(list.matches);
    list.addEventListener('change', change);
    return () => list.removeEventListener('change', change);
  }, []);
  // Read again when a channel's files change, and every minute because time passes too.
  useEffect(() => {
    let gone = false;
    const read = () => { setNow(new Date()); source.load().then((next) => { if (!gone) { setData(next); setError(false); } }).catch(() => { if (!gone) setError(true); }); };
    read();
    const timer = setInterval(read, 60_000);
    return () => { gone = true; clearInterval(timer); };
  }, [version, source]);

  const days = useMemo(() => (data ? entriesByDay(data, hidden, off) : new Map<string, DayEntry[]>()), [data, hidden, off]);
  if (!data) return <main className={frame}>{error ? <Notice error role="alert">{s.loadFailed}</Notice> : <Empty>…</Empty>}</main>;

  const colour = channelColours(data.channels);
  const nameOf = (slug: string) => data.channels.find((channel) => channel.slug === slug)?.name ?? slug;
  const badge = (slug: string) => <ChannelBadge channel={data.channels.find((channel) => channel.slug === slug)} style={colour[slug]} />;
  const lastCheck = data.items.map((item) => item.checkedAt).filter((value): value is string => Boolean(value)).sort().at(-1);
  const refresh = () => {
    setAsking(true);
    setMessage([]);
    source.refresh().then(({ results, calendar }) => {
      setData(calendar);
      const problems = results.filter((item) => item.error).map((item) => `${nameOf(item.channel)}: ${item.error === 'notConnected' ? s.notConnected : item.error === 'otherChannel' ? s.otherChannel : item.error}`);
      setMessage([s.checked(results.reduce((sum, item) => sum + (item.checked ?? 0), 0)), ...problems]);
    }).catch(() => setMessage([s.loadFailed])).finally(() => setAsking(false));
  };
  const move = (step: number) => { const next = new Date(shown.year, shown.month + step, 1); setShown({ year: next.getFullYear(), month: next.getMonth() }); };
  const asList = narrow || view === 'list';
  const cells = monthDays(shown.year, shown.month);
  const today = dayKey(now);
  /** Weeks with nothing in them are drawn thin, so the full ones are in sight. */
  const quiet = (index: number) => { const week = cells.slice(index - (index % 7), index - (index % 7) + 7); return !week.some((day) => days.has(dayKey(day)) || dayKey(day) === today); };
  const inMonth = cells.filter((day) => day.getMonth() === shown.month);
  const busy = inMonth.filter((day) => days.has(dayKey(day)));
  const undated = data.items.filter((item) => !item.at && !hidden.has(item.channel) && !off.has(kindOf(item)));
  const { urgent, groups } = groupNotices(data.attention.filter((notice) => !hidden.has(notice.channel)));
  const itemOf = (notice: CalendarNotice) => data.items.find((item) => item.id === notice.id);
  const present = kinds.filter((kind) => kind === 'long' || data.items.some((item) => kindOf(item) === kind));
  const toggleKind = (kind: VideoKind) => setOff((before) => { const next = new Set(before); if (!next.delete(kind)) next.add(kind); return next; });
  const toggle = (slug: string) => setHidden((before) => { const next = new Set(before); if (!next.delete(slug)) next.add(slug); return next; });

  const entry = ({ at, channel, item }: DayEntry, full: boolean) => (item ? (
    <button key={item.id} type="button" style={stateColour(item.status)} className={cn(entryClass(full), item.tentative ? 'border-dashed hover:bg-accent' : filled)} title={`${nameOf(channel)} · ${s.status[item.status]} · ${item.title}`} onClick={() => setOpen(item)}>
      <span className="flex flex-wrap items-center gap-1 font-semibold">
        <StateIcon name={item.status} />{clock(at)}{full && <span className="text-xs">{s.status[item.status]}</span>}<KindTag kind={kindOf(item)} tight={!full} />
        <span className="ml-auto flex items-center gap-1 text-xs font-medium text-muted-foreground">{badge(channel)}{full && nameOf(channel)}</span>
      </span>
      <span className={cn('wrap-anywhere', full ? 'mt-0.5 line-clamp-2' : item.short ? 'line-clamp-1' : 'line-clamp-2')}>{item.title}</span>
      {!full && <span className="sr-only">{nameOf(channel)}, {s.status[item.status]}</span>}
    </button>
  ) : (
    <div key={`${channel}-${at}`} style={stateColour('free')} className={cn(entryClass(full), 'border-l border-dashed text-muted-foreground')} title={`${nameOf(channel)} · ${s.freeDay}`}>
      <span className="flex flex-wrap items-center gap-1 font-semibold"><StateIcon name="free" />{clock(at)}<span className="ml-auto flex items-center gap-1 text-xs font-medium">{badge(channel)}{full && nameOf(channel)}</span></span>
      <span>{s.freeDay}</span>
    </div>
  ));

  return (
    <main className={frame}>
      <Card className={cn(box, 'self-start')}>
        <div className="flex flex-wrap items-center gap-2">
          <Title className="flex-[1_1_100%] first-letter:uppercase lg:flex-auto">{format(new Date(shown.year, shown.month, 1), { month: 'long', year: 'numeric' })}</Title>
          <div className="flex gap-1.5">
            <Button size="icon-sm" aria-label={s.previous} onClick={() => move(-1)}><ChevronLeft /></Button>
            <Button onClick={() => setShown({ year: now.getFullYear(), month: now.getMonth() })}>{s.today}</Button>
            <Button size="icon-sm" aria-label={s.next} onClick={() => move(1)}><ChevronRight /></Button>
          </div>
          {!narrow && <Segmented label={s.title} value={view} onChange={setView} options={[['month', s.month], ['list', s.list]] as const} />}
        </div>
        <div className="my-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t().channels}>
            {data.channels.map((channel) => <FilterButton key={channel.slug} on={!hidden.has(channel.slug)} className="bg-channel hover:bg-channel" style={colour[channel.slug]} onClick={() => toggle(channel.slug)}>{channel.name}</FilterButton>)}
          </div>
          {present.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={s.kinds}>
              {present.map((kind) => <FilterButton key={kind} on={!off.has(kind)} className={kindColour[kind]} onClick={() => toggleKind(kind)}>{s.kind[kind]}</FilterButton>)}
            </div>
          )}
        </div>
        {!data.channels.length && <Empty>{s.noChannels}</Empty>}
        {data.channels.length > 0 && (asList ? (
          <ol className="grid gap-3.5">
            {!busy.length && <li><Empty>{s.nothing}</Empty></li>}
            {busy.map((day) => (
              <li key={dayKey(day)} className="grid gap-1.5">
                <h3 className={cn('text-sm font-semibold', dayKey(day) === today && 'text-primary')}>{format(day, { day: 'numeric', month: 'long', weekday: 'long' })}</h3>
                {days.get(dayKey(day))!.map((item) => entry(item, true))}
              </li>
            ))}
          </ol>
        ) : (
          <div className="grid grid-cols-7 border-t border-l">
            {cells.slice(0, 7).map((day) => <b key={day.getDay()} className="border-r border-b px-2 py-1 text-xs font-semibold text-muted-foreground">{format(day, { weekday: 'short' })}</b>)}
            {cells.map((day, index) => {
              const all = days.get(dayKey(day)) ?? [];
              const fits = all.length > 4 ? all.slice(0, 3) : all;
              return (
                <div key={dayKey(day)} className={cn('flex flex-col gap-1 border-r border-b p-1', !quiet(index) && 'min-h-24', day.getMonth() !== shown.month && 'bg-muted', dayKey(day) === today && 'ring-2 ring-foreground ring-inset')}>
                  <time className={cn('self-start rounded px-1 text-xs', dayKey(day) === today ? 'bg-foreground px-1.5 font-semibold text-background' : 'text-muted-foreground')} dateTime={dayKey(day)}>{dayKey(day) === today ? `${day.getDate()} ${s.today}` : day.getDate()}</time>
                  {fits.map((item) => entry(item, false))}
                  {fits.length < all.length && <button type="button" className="px-1.5 text-left text-xs underline" onClick={() => setView('list')}>{s.more(all.length - fits.length)}</button>}
                </div>
              );
            })}
          </div>
        ))}
        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground *:flex *:items-center *:gap-1.5">
          {(Object.keys(s.status) as CalendarStatus[]).filter((id) => always.includes(id) || data.items.some((item) => item.status === id)).sort((a, b) => legend.indexOf(a) - legend.indexOf(b)).map((id) => <li key={id}><StateIcon name={id} />{s.status[id]}</li>)}
          <li><StateIcon name="free" />{s.freeDay}</li>
          <li>{s.zone(Intl.DateTimeFormat().resolvedOptions().timeZone)}</li>
        </ul>
      </Card>

      <div className="grid content-start gap-3">
        <Card className={box}>
          <Button disabled={asking} title={s.refreshHint} onClick={refresh}>{asking ? s.refreshing : s.refresh}</Button>
          <Hint className="[&>span]:block [&>span]:wrap-anywhere" role="status">{message.length ? message.map((line) => <span key={line}>{line}</span>) : lastCheck ? s.lastCheck(format(lastCheck, { dateStyle: 'medium', timeStyle: 'short' })) : s.neverChecked}</Hint>
          {error && <Notice error role="alert">{s.loadFailed}</Notice>}
          {data.phone && <PhonePanel status={data.phone} source={source.phone} onChange={() => { source.load().then(setData).catch(() => setError(true)); }} />}
        </Card>
        <Card className={box}>
          <Title>{s.attention}</Title>
          {!urgent.length && !groups.length && <Hint>{s.allGood}</Hint>}
          {urgent.length > 0 && (
            <ul className="mt-2.5 grid gap-1.5 text-[13px] leading-snug">
              {urgent.map((notice) => (
                <li key={`${notice.kind}-${notice.id}`}>
                  <button type="button" className="w-full rounded-md border border-primary px-2.5 py-2 text-left hover:bg-accent" onClick={() => setOpen(itemOf(notice) ?? null)}>
                    <strong className="flex items-center gap-1.5 font-semibold text-primary"><TriangleAlert className="size-3.5 flex-none" aria-hidden="true" />{s.urgent[notice.kind as keyof typeof s.urgent]}<em className="ml-auto font-medium text-muted-foreground not-italic">{nameOf(notice.channel)}</em></strong>
                    {noticeText(notice)}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ul className="mt-1 text-[13px] leading-snug">
            {groups.map(({ kind, notices }) => (
              <li key={kind} className="border-t py-2.5 first:border-0 last:pb-0">
                <strong className="block font-semibold">{s.group[kind as keyof typeof s.group]}</strong>
                <ul className="mt-1 grid gap-1">
                  {notices.map((notice) => {
                    const item = itemOf(notice);
                    const text = kind === 'clash' ? noticeText(notice) : `${nameOf(notice.channel)}${kind === 'unconfirmed' ? `: ${s.videos(notice.count ?? 1)}${notice.connected === false ? ` (${s.notConnected})` : ''}` : kind === 'emptySlot' ? `: ${moment(notice.at!)}` : ''}`;
                    const inside = <><i aria-hidden="true" className={cn(swatch, 'mt-1 bg-channel')} /><span className="wrap-anywhere">{text}</span></>;
                    return <li key={`${notice.channel}-${notice.id ?? notice.at ?? ''}`} style={colour[notice.channel]}>{item ? <button type="button" className="flex gap-2 text-left hover:underline" title={nameOf(notice.channel)} onClick={() => setOpen(item)}>{inside}</button> : <span className="flex gap-2">{inside}</span>}</li>;
                  })}
                </ul>
                {kind === 'noRhythm' && <Hint className="mt-1">{s.rhythmHelp}</Hint>}
                {kind === 'unconfirmed' && notices.some((notice) => notice.connected) && <Hint className="mt-1">{s.confirmHelp}</Hint>}
              </li>
            ))}
          </ul>
        </Card>
        {undated.length > 0 && (
          <Card className={box}>
            <Title>{s.noDate}</Title>
            <div className="mt-2.5 grid gap-1.5">
              {undated.map((item) => (
                <button key={item.id} type="button" style={stateColour(item.status)} className={cn(entryClass(true), filled)} onClick={() => setOpen(item)}>
                  <span className="flex flex-wrap items-center gap-1 font-semibold"><StateIcon name={item.status} />{s.status[item.status]}<KindTag kind={kindOf(item)} /><span className="ml-auto flex items-center gap-1 text-xs font-medium text-muted-foreground">{badge(item.channel)}{nameOf(item.channel)}</span></span>
                  <span className="line-clamp-2 wrap-anywhere">{item.title}</span>
                </button>
              ))}
            </div>
          </Card>
        )}
        {data.channels.length > 0 && !data.items.some((item) => !item.video) && <Card className={box}><Hint className="mt-0">{s.fillHelp}</Hint></Card>}
      </div>
      {open && <Detail item={open} connected={data.channels.find((channel) => channel.slug === open.channel)?.connected ?? false} onMark={(status, url) => source.mark(open.id, status, url).then((next) => { setData(next); setOpen(null); })} name={nameOf(open.channel)} job={jobs.find((job) => !job.office.jobFinished && open.video && job.info.folder?.endsWith(`${open.channel}/${open.video.startsWith('instagram/posts/') ? '' : 'videos/'}${open.video}`))?.info.id ?? null} onOpen={onOpen} onClose={() => setOpen(null)} />}
    </main>
  );
}

/** For a video the office did not upload and YouTube has not answered for: the user says how it stands. */
function Mark({ item, connected, onMark }: { item: CalendarItem; connected: boolean; onMark: (status: VideoMark | null, url: string) => Promise<void> }) {
  const s = t().calendar.mark;
  const [url, setUrl] = useState(item.url ?? '');
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const byHand = ['instagram', 'tiktok'].includes(kindOf(item));
  const mark = (status: VideoMark | null) => { setState('busy'); onMark(status, url).catch(() => setState('failed')); };
  if (!item.marked && item.status === 'published') return null;
  return (
    <div className="mt-1.5 grid gap-2 rounded-lg border p-2.5 text-[13px] leading-snug">
      {item.marked ? <p>{s.by}</p> : <><strong className="font-bold">{byHand ? s.byHand : s.title}</strong>{!byHand && <p className="text-muted-foreground">{connected ? s.connected : s.notConnected}</p>}<Input type="url" inputMode="url" aria-label={byHand ? s.postLink : s.link} placeholder={byHand ? s.postLink : s.link} value={url} onChange={(event) => setUrl(event.target.value)} /></>}
      <div className="flex flex-wrap gap-2">
        {!byHand && item.at && !item.marked && new Date(item.at) > new Date() && <Button disabled={state === 'busy'} onClick={() => mark('scheduled')}><Clock aria-hidden="true" />{s.scheduled}</Button>}
        {item.marked !== 'published' && item.status !== 'published' && <Button disabled={state === 'busy'} onClick={() => mark('published')}><Check aria-hidden="true" />{s.published}</Button>}
        {item.marked && <Button disabled={state === 'busy'} onClick={() => mark(null)}>{s.undo}</Button>}
      </div>
      {state === 'failed' && <Notice error role="alert" className="mt-0">{s.failed}</Notice>}
    </div>
  );
}

function Detail({ item, connected, onMark, name, job, onOpen, onClose }: { item: CalendarItem; connected: boolean; onMark: (status: VideoMark | null, url: string) => Promise<void>; name: string; job: string | null; onOpen: (channel: string, job: string | null) => void; onClose: () => void }) {
  const s = t().calendar;
  return (
    <Dialog open onOpenChange={(on) => { if (!on) onClose(); }}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} tabIndex={-1} onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus(); }} className="max-h-[90dvh] border-border bg-cell gap-1.5 overflow-y-auto p-4 text-sm sm:max-w-md">
        {item.cover && <img className={cn('mb-1.5 rounded-lg object-cover', item.format && item.format !== 'reel' ? 'mx-auto max-h-[46dvh] w-auto' : 'aspect-video w-full')} src={mediaUrl(item.cover)} alt="" />}
        <Hint className="mt-0">{name}</Hint>
        <DialogTitle className="leading-tight font-bold">{item.title}</DialogTitle>
        <p className="flex flex-wrap items-center gap-1.5"><StateIcon name={item.status} />{s.status[item.status]}{item.views !== null ? ` · ${s.views(item.views.toLocaleString(locale()))}` : ''}{item.short ? <><KindTag kind={kindOf(item)} />{item.format && s.format[item.format]}</> : <span className="rounded-[4px] border px-1 text-[10px] leading-4 font-bold">{s.tag.long}</span>}</p>
        <p>{item.at ? moment(item.at) : s.noTime}</p>
        {item.tentative && <Hint className="mt-0">{s.tentative}</Hint>}
        {item.auto && item.status === 'scheduled' && <Hint className="mt-0">{s.autoPost}</Hint>}
        {item.status === 'notPosted' && <p className="text-primary">{whyNot(item.reason)}</p>}
        {!item.seen && !(item.auto && item.status === 'scheduled') && <Mark item={item} connected={connected} onMark={onMark} />}
        <Actions>
          {item.url && <a className={buttonVariants()} href={item.url} target="_blank" rel="noreferrer">{['instagram', 'tiktok'].includes(kindOf(item)) ? s.openPost : s.openYouTube}</a>}
          {item.studio && <a className={buttonVariants()} href={item.studio} target="_blank" rel="noreferrer">{s.openStudio}</a>}
          <Button onClick={() => onOpen(item.channel, job)}>{job ? s.openJob : s.openChannel}</Button>
          <Button onClick={onClose}>{s.close}</Button>
        </Actions>
      </DialogContent>
    </Dialog>
  );
}
