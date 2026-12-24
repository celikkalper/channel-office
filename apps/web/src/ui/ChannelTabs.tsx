import { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import { calendarTab, generalTab, type Channel, type ChannelTab, type LiveJob } from '../live/liveJobs';
import { mediaUrl, type Platform } from '../live/liveConnection';
import { t } from '../i18n/strings';
import { channelColours } from './channelColours';
import { Hint, Panel, Title } from './kit';

export const platformNames: Record<Platform, string> = { claude: 'Claude', gemini: 'Gemini CLI', antigravity: 'Antigravity', codex: 'Codex (ChatGPT)' };

const platformColours: Record<Platform, string> = { claude: 'bg-[#a34c2c]', gemini: 'bg-[#6a45c4]', antigravity: 'bg-[#2559b8]', codex: 'bg-[#0f6b57]' };

/** The AI tool this office folder is set up for. Changing it changes the model names in the agent settings. */
export function ToolPicker({ platform, connected, onChange }: { platform: Platform; connected: boolean; onChange: (platform: Platform) => void }) {
  const s = t();
  return (
    <label className={cn('flex min-h-9 items-center gap-1.5 rounded-md pr-1 pl-2.5 font-semibold text-white lg:min-h-8', platformColours[platform])} title={connected ? s.toolConnected : s.toolNotConnected}>
      <i aria-hidden="true" className={cn('size-2 flex-none rounded-full border-2', connected ? 'border-[#7dffb8] bg-[#7dffb8]' : 'border-white')} />
      <span className="sr-only">{s.toolLabel} ({connected ? s.toolConnected : s.toolNotConnected})</span>
      <select className="field-sizing-content min-h-8 max-w-[min(150px,34vw)] text-[13px] text-ellipsis" value={platform} onChange={(event) => onChange(event.target.value as Platform)}>
        {(Object.keys(platformNames) as Platform[]).map((id) => <option key={id} value={id}>{platformNames[id]}</option>)}
      </select>
    </label>
  );
}

const initial = 'grid size-7 flex-none place-content-center rounded bg-muted text-[13px] font-bold group-aria-[current]:bg-[rgba(127,150,155,.35)]';
const tabClass = 'group flex min-h-10 max-w-52 flex-none items-center gap-2 rounded-lg border bg-card py-1 pr-3 pl-1.5 text-left text-[13px] leading-tight hover:bg-accent aria-[current]:border-foreground aria-[current]:bg-foreground aria-[current]:text-background';

function Logo({ channel, name }: { channel: Channel | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (channel?.logo && !broken) return <img className="size-7 flex-none rounded border-2 border-channel object-cover" src={mediaUrl(channel.logo)} alt="" onError={() => setBroken(true)} />;
  return <span className={cn(initial, channel && 'bg-channel text-white group-aria-[current]:bg-channel')} aria-hidden="true">{channel ? name.slice(0, 1).toLocaleUpperCase() : '+'}</span>;
}

/** One tab per channel folder, with what is going on in it. */
export function ChannelTabs({ tabs, selected, onSelect }: { tabs: ChannelTab[]; selected: string; onSelect: (key: string) => void }) {
  const s = t();
  const current = useRef<HTMLButtonElement>(null);
  const colour = channelColours(tabs.flatMap((tab) => tab.channel ?? []));
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [selected]);
  return (
    <nav className="-mx-3 flex gap-1.5 overflow-x-auto p-0.5 px-3 [scrollbar-width:none] lg:mx-0 lg:px-0.5 lg:[scrollbar-width:thin]" aria-label={s.channels}>
      <button ref={selected === calendarTab ? current : undefined} type="button" className={tabClass} aria-current={selected === calendarTab ? 'page' : undefined} onClick={() => onSelect(calendarTab)}>
        <span className={initial} aria-hidden="true"><CalendarDays className="size-4" /></span>
        <span><strong className="block truncate font-semibold">{s.calendar.title}</strong><small className="block text-xs whitespace-nowrap">{s.calendar.allChannels}</small></span>
      </button>
      {tabs.map((tab) => {
        const name = tab.channel?.name ?? s.generalTab;
        const state = tab.waiting ? s.waitingForYou : tab.running ? s.jobStateRunning : tab.key === generalTab ? '' : s.videoCount(tab.channel?.videoCount ?? 0);
        const active = tab.key === selected;
        return (
          <button key={tab.key} ref={active ? current : undefined} type="button" className={tabClass} style={colour[tab.key]} aria-current={active ? 'page' : undefined}
            onClick={() => onSelect(tab.key)}>
            <Logo channel={tab.channel} name={name} />
            <span>
              <strong className="block truncate font-semibold">{name}</strong>
              {state && <small className={cn('block w-fit text-xs whitespace-nowrap', tab.waiting > 0 && 'rounded bg-primary px-1.5 font-semibold text-primary-foreground')}>{!tab.waiting && tab.running && <i aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-running" />}{state}</small>}
            </span>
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
    <label className="mb-2 flex items-center gap-2 text-[13px] text-muted-foreground *:data-[slot=native-select-wrapper]:flex-1">{s.jobs}
      <NativeSelect size="sm" className="text-foreground" value={selected ?? ''} onChange={(event) => onSelect(event.target.value)}>
        {[...jobs].reverse().map((job) => (
          <NativeSelectOption key={job.info.id} value={job.info.id}>
            {job.office.jobTitle ?? s.noJob} ({job.office.approval ? s.waitingForYou : job.office.jobFinished ? s.jobStateDone : job.info.connected ? s.jobStateRunning : s.jobStateOff})
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

/** Takes the job off the screen; asks first while its chat is still working on it. */
export function CloseJob({ job, onClose }: { job: LiveJob; onClose: () => void }) {
  const s = t();
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button onClick={() => (job.office.jobFinished || !job.info.connected ? onClose() : setAsking(true))}>{s.closeJob}</Button>;
  return (
    <span className="flex flex-wrap items-center gap-2 text-[13px]" role="alertdialog" aria-label={s.closeJobAsk}>
      <span>{s.closeJobAsk}</span>
      <Button autoFocus onClick={onClose}>{s.closeJobYes}</Button>
      <Button onClick={() => setAsking(false)}>{s.cancel}</Button>
    </span>
  );
}

/** What a channel has so far, while no job runs in it. */
export function ChannelSummary({ channel }: { channel: Channel }) {
  const s = t();
  return (
    <Panel>
      <Title>{channel.name}</Title>
      <Hint>{s.videoCount(channel.videoCount)}. {channel.connected ? s.youtubeOn : s.youtubeOff}</Hint>
      {channel.videos.length > 0 && (
        <ul className="mt-2.5 text-sm">
          {channel.videos.map((video) => <li key={video.slug} className="flex items-baseline justify-between gap-3 border-t py-2"><span className="wrap-anywhere">{video.title}</span><em className={cn('flex-none text-xs not-italic', video.status === 'uploaded' ? 'font-semibold text-pass' : video.status === 'production' ? 'font-semibold text-work' : 'text-muted-foreground')}>{s.videoStatus[video.status]}</em></li>)}
        </ul>
      )}
    </Panel>
  );
}
