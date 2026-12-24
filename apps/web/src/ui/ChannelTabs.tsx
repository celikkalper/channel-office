import { useEffect, useRef, useState } from 'react';
import { calendarTab, generalTab, type Channel, type ChannelTab, type LiveJob } from '../live/liveJobs';
import { mediaUrl, type Platform } from '../live/liveConnection';
import { t } from '../i18n/strings';

export const platformNames: Record<Platform, string> = { claude: 'Claude', gemini: 'Gemini CLI', antigravity: 'Antigravity', codex: 'Codex (ChatGPT)' };

/** The AI tool this office folder is set up for. Changing it changes the model names in the agent settings. */
export function ToolPicker({ platform, connected, onChange }: { platform: Platform; connected: boolean; onChange: (platform: Platform) => void }) {
  const s = t();
  return (
    <label className="tool-picker" data-platform={platform} title={connected ? s.toolConnected : s.toolNotConnected}>
      <i data-on={connected} aria-hidden="true" />
      <span className="visually-hidden">{s.toolLabel} ({connected ? s.toolConnected : s.toolNotConnected})</span>
      <select value={platform} onChange={(event) => onChange(event.target.value as Platform)}>
        {(Object.keys(platformNames) as Platform[]).map((id) => <option key={id} value={id}>{platformNames[id]}</option>)}
      </select>
    </label>
  );
}

function Logo({ channel, name }: { channel: Channel | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (channel?.logo && !broken) return <img src={mediaUrl(channel.logo)} alt="" onError={() => setBroken(true)} />;
  return <span className="initial" aria-hidden="true">{channel ? name.slice(0, 1).toLocaleUpperCase() : '+'}</span>;
}

/** One tab per channel folder, with what is going on in it. */
export function ChannelTabs({ tabs, selected, onSelect }: { tabs: ChannelTab[]; selected: string; onSelect: (key: string) => void }) {
  const s = t();
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [selected]);
  return (
    <nav className="channel-tabs" aria-label={s.channels}>
      <button ref={selected === calendarTab ? current : undefined} type="button" className="channel-tab" data-state="idle" aria-current={selected === calendarTab ? 'page' : undefined} onClick={() => onSelect(calendarTab)}>
        <span className="initial" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" /></svg></span>
        <span><strong>{s.calendar.title}</strong><small>{s.calendar.allChannels}</small></span>
      </button>
      {tabs.map((tab) => {
        const name = tab.channel?.name ?? s.generalTab;
        const state = tab.waiting ? s.waitingForYou : tab.running ? s.jobStateRunning : tab.key === generalTab ? '' : s.videoCount(tab.channel?.videoCount ?? 0);
        const active = tab.key === selected;
        return (
          <button key={tab.key} ref={active ? current : undefined} type="button" className="channel-tab" aria-current={active ? 'page' : undefined}
            data-state={tab.waiting ? 'waiting' : tab.running ? 'running' : 'idle'} onClick={() => onSelect(tab.key)}>
            <Logo channel={tab.channel} name={name} />
            <span><strong>{name}</strong>{state && <small>{state}</small>}</span>
          </button>
        );
      })}
    </nav>
  );
}

/** Only when one channel has more than one job on screen. */
export function JobPicker({ jobs, selected, onSelect }: { jobs: LiveJob[]; selected: string | null; onSelect: (id: string) => void }) {
  if (jobs.length < 2) return null;
  const s = t();
  return (
    <label className="job-picker">{s.jobs}
      <select value={selected ?? ''} onChange={(event) => onSelect(event.target.value)}>
        {[...jobs].reverse().map((job) => (
          <option key={job.info.id} value={job.info.id}>
            {job.office.jobTitle ?? s.noJob} ({job.office.approval ? s.waitingForYou : job.office.jobFinished ? s.jobStateDone : job.info.connected ? s.jobStateRunning : s.jobStateOff})
          </option>
        ))}
      </select>
    </label>
  );
}

/** Takes the job off the screen; asks first while its chat is still working on it. */
export function CloseJob({ job, onClose }: { job: LiveJob; onClose: () => void }) {
  const s = t();
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" onClick={() => (job.office.jobFinished || !job.info.connected ? onClose() : setAsking(true))}>{s.closeJob}</button>;
  return (
    <span className="ask" role="alertdialog" aria-label={s.closeJobAsk}>
      <span>{s.closeJobAsk}</span>
      <button type="button" autoFocus onClick={onClose}>{s.closeJobYes}</button>
      <button type="button" onClick={() => setAsking(false)}>{s.cancel}</button>
    </span>
  );
}

/** What a channel has so far, while no job runs in it. */
export function ChannelSummary({ channel }: { channel: Channel }) {
  const s = t();
  return (
    <section className="channel-summary">
      <h2>{channel.name}</h2>
      <p>{s.videoCount(channel.videoCount)}. {channel.connected ? s.youtubeOn : s.youtubeOff}</p>
      {channel.videos.length > 0 && (
        <ul>
          {channel.videos.map((video) => <li key={video.slug}><span>{video.title}</span><em data-status={video.status}>{s.videoStatus[video.status]}</em></li>)}
        </ul>
      )}
    </section>
  );
}
