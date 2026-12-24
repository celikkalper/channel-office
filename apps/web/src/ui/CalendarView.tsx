import { useEffect, useMemo, useRef, useState } from 'react';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { loadCalendar, mediaUrl, refreshCalendar, type CalendarData, type CalendarItem, type CalendarNotice, type CalendarStatus } from '../live/liveConnection';
import type { Channel, LiveJob } from '../live/liveJobs';
import { dayKey, entriesByDay, monthDays, type DayEntry } from './calendarDays';

const icons: Record<CalendarStatus | 'free', string> = {
  idea: 'M9 18h6M10 21h4M8.5 14.5a6 6 0 1 1 7 0c-.6.5-.9 1.1-.9 1.8H9.4c0-.7-.3-1.3-.9-1.8z',
  production: 'M14.5 6.5a4 4 0 0 0-5.3 5L4 16.7 7.3 20l5.2-5.2a4 4 0 0 0 5-5.3l-2.5 2.5-2.5-.5-.5-2.5z',
  ready: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  uploaded: 'M12 16V5M7.5 9.5 12 5l4.5 4.5M5 19.5h14',
  scheduled: 'M12 7.5V12l3 2M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z',
  unconfirmed: 'M9.2 9a2.9 2.9 0 1 1 4.3 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.1M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z',
  published: 'M5 12.5l4.5 4.5L19 7.5',
  notPublic: 'M12 8v5M12 16.5v.1M12 3.5 2.8 19.5h18.4z',
  missing: 'M6 6l12 12M18 6 6 18',
  free: 'M12 5v14M5 12h14',
};
const Icon = ({ name }: { name: keyof typeof icons }) => <svg className="status-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={icons[name]} /></svg>;

const format = (value: string | Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(), options).format(new Date(value));
const clock = (at: string) => format(at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const moment = (at: string) => format(at, { day: 'numeric', month: 'long', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const narrowQuery = '(max-width: 759px)';

function noticeText(notice: CalendarNotice): string {
  const s = t().calendar;
  const [title, when] = [notice.title ?? '', notice.at ? moment(notice.at) : ''];
  switch (notice.kind) {
    case 'missing': return s.notice.missing(title);
    case 'notPublic': return s.notice.notPublic(title);
    case 'overdue': return s.notice.overdue(title, when);
    case 'soon': return s.notice.soon(title, when, s.status[notice.status ?? 'idea']);
    case 'clash': return s.notice.clash(title, when, notice.other ?? '');
    case 'noDate': return s.notice.noDate(title);
    case 'unconfirmed': return s.notice.unconfirmed(notice.count ?? 1, notice.connected ?? true);
    case 'emptySlot': return s.notice.emptySlot(when);
    case 'noRhythm': return s.notice.noRhythm;
  }
}

/** Every channel's publish dates in one place. It only shows: dates are set by the agents, YouTube is only read. */
export function CalendarView({ version, jobs, onOpen }: { version: Channel[]; jobs: LiveJob[]; onOpen: (channel: string, job: string | null) => void }) {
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
  const [shorts, setShorts] = useState(true);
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
    const read = () => { setNow(new Date()); loadCalendar().then((next) => { if (!gone) { setData(next); setError(false); } }).catch(() => { if (!gone) setError(true); }); };
    read();
    const timer = setInterval(read, 60_000);
    return () => { gone = true; clearInterval(timer); };
  }, [version]);

  const days = useMemo(() => (data ? entriesByDay(data, hidden, shorts) : new Map<string, DayEntry[]>()), [data, hidden, shorts]);
  if (!data) return <main className="calendar">{error ? <p className="notice is-error" role="alert">{s.loadFailed}</p> : <p className="empty">…</p>}</main>;

  const colour = Object.fromEntries(data.channels.map((channel, index) => [channel.slug, index % 8]));
  const nameOf = (slug: string) => data.channels.find((channel) => channel.slug === slug)?.name ?? slug;
  const lastCheck = data.items.map((item) => item.checkedAt).filter((value): value is string => Boolean(value)).sort().at(-1);
  const refresh = () => {
    setAsking(true);
    setMessage([]);
    refreshCalendar().then(({ results, calendar }) => {
      setData(calendar);
      const problems = results.filter((item) => item.error).map((item) => `${nameOf(item.channel)}: ${item.error === 'notConnected' ? s.notConnected : item.error === 'otherChannel' ? s.otherChannel : item.error}`);
      setMessage([s.checked(results.reduce((sum, item) => sum + (item.checked ?? 0), 0)), ...problems]);
    }).catch(() => setMessage([s.loadFailed])).finally(() => setAsking(false));
  };
  const move = (step: number) => { const next = new Date(shown.year, shown.month + step, 1); setShown({ year: next.getFullYear(), month: next.getMonth() }); };
  const asList = narrow || view === 'list';
  const cells = monthDays(shown.year, shown.month);
  const inMonth = cells.filter((day) => day.getMonth() === shown.month);
  const busy = inMonth.filter((day) => days.has(dayKey(day)));
  const undated = data.items.filter((item) => !item.at && !hidden.has(item.channel) && (shorts || !item.short));
  const notices = data.attention.filter((notice) => !hidden.has(notice.channel));
  const toggle = (slug: string) => setHidden((before) => { const next = new Set(before); if (!next.delete(slug)) next.add(slug); return next; });

  const entry = ({ at, channel, item }: DayEntry, full: boolean) => (item ? (
    <button key={item.id} type="button" className="entry" data-colour={colour[channel]} data-status={item.status} data-tentative={item.tentative ?? false} data-short={item.short} title={`${nameOf(channel)} · ${item.title}`} onClick={() => setOpen(item)}>
      <span className="when"><Icon name={item.status} />{clock(at)}{full && <em>{nameOf(channel)}</em>}</span>
      <span className="what">{item.title}</span>
      <span className="visually-hidden">{nameOf(channel)}, {s.status[item.status]}</span>
    </button>
  ) : (
    <div key={`${channel}-${at}`} className="entry is-free" data-colour={colour[channel]} title={`${nameOf(channel)} · ${s.freeDay}`}>
      <span className="when"><Icon name="free" />{clock(at)}{full && <em>{nameOf(channel)}</em>}</span>
      <span className="what">{s.freeDay}</span>
    </div>
  ));

  return (
    <main className="calendar">
      <div className="calendar-main">
        <div className="calendar-head">
          <h2>{format(new Date(shown.year, shown.month, 1), { month: 'long', year: 'numeric' })}</h2>
          <div className="actions-row">
            <button type="button" aria-label={s.previous} onClick={() => move(-1)}>‹</button>
            <button type="button" onClick={() => setShown({ year: now.getFullYear(), month: now.getMonth() })}>{s.today}</button>
            <button type="button" aria-label={s.next} onClick={() => move(1)}>›</button>
          </div>
          {!narrow && (
            <div className="lang" role="group" aria-label={s.title}>
              {(['month', 'list'] as const).map((id) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{s[id]}</button>)}
            </div>
          )}
        </div>
        <div className="calendar-filters" role="group" aria-label={t().channels}>
          {data.channels.map((channel) => (
            <button key={channel.slug} type="button" className="filter" data-colour={colour[channel.slug]} aria-pressed={!hidden.has(channel.slug)} onClick={() => toggle(channel.slug)}><i aria-hidden="true" />{channel.name}</button>
          ))}
          {data.items.some((item) => item.short) && <button type="button" className="filter" aria-pressed={shorts} onClick={() => setShorts(!shorts)}><i aria-hidden="true" />{s.shorts}</button>}
        </div>
        {!data.channels.length && <p className="empty">{s.noChannels}</p>}
        {data.channels.length > 0 && (asList ? (
          <ol className="agenda">
            {!busy.length && <li className="empty">{s.nothing}</li>}
            {busy.map((day) => (
              <li key={dayKey(day)} data-today={dayKey(day) === dayKey(now)}>
                <h3>{format(day, { day: 'numeric', month: 'long', weekday: 'long' })}</h3>
                {days.get(dayKey(day))!.map((item) => entry(item, true))}
              </li>
            ))}
          </ol>
        ) : (
          <div className="month">
            {cells.slice(0, 7).map((day) => <b key={day.getDay()}>{format(day, { weekday: 'short' })}</b>)}
            {cells.map((day) => {
              const all = days.get(dayKey(day)) ?? [];
              const fits = all.length > 4 ? all.slice(0, 3) : all;
              return (
                <div key={dayKey(day)} className="day" data-other={day.getMonth() !== shown.month} data-today={dayKey(day) === dayKey(now)}>
                  <time dateTime={dayKey(day)}>{day.getDate()}</time>
                  {fits.map((item) => entry(item, false))}
                  {fits.length < all.length && <button type="button" className="more" onClick={() => setView('list')}>{s.more(all.length - fits.length)}</button>}
                </div>
              );
            })}
          </div>
        ))}
        <ul className="legend">
          {(['published', 'scheduled', 'ready', 'production', 'idea'] as const).map((id) => <li key={id}><Icon name={id} />{s.status[id]}</li>)}
          <li><Icon name="free" />{s.freeDay}</li>
          <li>{s.zone(Intl.DateTimeFormat().resolvedOptions().timeZone)}</li>
        </ul>
      </div>

      <div className="calendar-side">
        <section>
          <button type="button" className="refresh" disabled={asking} title={s.refreshHint} onClick={refresh}>{asking ? s.refreshing : s.refresh}</button>
          <p className="hint" role="status">{message.length ? message.map((line) => <span key={line}>{line}</span>) : lastCheck ? s.lastCheck(format(lastCheck, { dateStyle: 'medium', timeStyle: 'short' })) : s.neverChecked}</p>
          {error && <p className="notice is-error" role="alert">{s.loadFailed}</p>}
        </section>
        <section>
          <h2>{s.attention}</h2>
          {!notices.length && <p className="hint">{s.allGood}</p>}
          <ul className="notices">
            {notices.map((notice) => {
              const item = data.items.find((candidate) => candidate.id === notice.id);
              const inside = <><i aria-hidden="true" /><span><strong>{nameOf(notice.channel)}</strong>{noticeText(notice)}</span></>;
              return (
                <li key={`${notice.kind}-${notice.channel}-${notice.id ?? ''}`} data-colour={colour[notice.channel]}>
                  {item ? <button type="button" onClick={() => setOpen(item)}>{inside}</button> : <div>{inside}</div>}
                </li>
              );
            })}
          </ul>
        </section>
        {undated.length > 0 && (
          <section>
            <h2>{s.noDate}</h2>
            <div className="undated">
              {undated.map((item) => (
                <button key={item.id} type="button" className="entry" data-colour={colour[item.channel]} data-status={item.status} onClick={() => setOpen(item)}>
                  <span className="when"><Icon name={item.status} />{s.status[item.status]}<em>{nameOf(item.channel)}</em></span>
                  <span className="what">{item.title}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        {data.channels.length > 0 && !data.items.some((item) => !item.video) && <section><p className="hint">{s.fillHelp}</p></section>}
      </div>
      {open && <Detail item={open} name={nameOf(open.channel)} job={jobs.find((job) => !job.office.jobFinished && open.video && job.info.folder?.endsWith(`${open.channel}/videos/${open.video}`))?.info.id ?? null} onOpen={onOpen} onClose={() => setOpen(null)} />}
    </main>
  );
}

function Detail({ item, name, job, onOpen, onClose }: { item: CalendarItem; name: string; job: string | null; onOpen: (channel: string, job: string | null) => void; onClose: () => void }) {
  const s = t().calendar;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="calendar-detail" aria-labelledby="calendar-detail-title" onClose={onClose} onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
      <div>
        {item.cover && <img src={mediaUrl(item.cover)} alt="" />}
        <p className="hint">{name}{item.short ? ` · ${s.short}` : ''}</p>
        <h2 id="calendar-detail-title">{item.title}</h2>
        <p><Icon name={item.status} /> {s.status[item.status]}{item.views !== null ? ` · ${s.views(item.views.toLocaleString(locale()))}` : ''}</p>
        <p>{item.at ? moment(item.at) : s.noTime}</p>
        {item.tentative && <p className="hint">{s.tentative}</p>}
        <div className="actions">
          {item.url && <a href={item.url} target="_blank" rel="noreferrer">{s.openYouTube}</a>}
          {item.studio && <a href={item.studio} target="_blank" rel="noreferrer">{s.openStudio}</a>}
          <button type="button" onClick={() => onOpen(item.channel, job)}>{job ? s.openJob : s.openChannel}</button>
          <button type="button" onClick={() => dialog.current?.close()}>{s.close}</button>
        </div>
      </div>
    </dialog>
  );
}
