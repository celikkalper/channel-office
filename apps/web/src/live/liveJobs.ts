import { applyEvent, createOfficeState, type OfficeState } from '../domain/officeState';
import type { TimedEvent } from '../domain/types';
import type { Platform } from './liveConnection';

export const lobbyId = 'lobby';
/** The tab for work that belongs to no channel yet, e.g. finding a niche for a new one. */
export const generalTab = '-';
/** The calendar of all channels; a channel folder cannot have this name. */
export const calendarTab = '~calendar';

/** What the server knows about running work, by agent id or `stage:<id>`. */
export interface WorkProgress { endsAt?: number; unit?: 'visuals' | 'recordings'; done?: number; total?: number }

export interface JobInfo { id: string; platform: Platform | null; clientName: string | null; folder: string | null; channel: string | null; startedAt: number; connected: boolean;
  /** Nobody in the chat waits for the open card. */ silent?: boolean;
  /** A decision the chat still has to pick up. */ unheard?: boolean;
  progress?: Record<string, WorkProgress> }
export interface LiveClient { id: string; platform: Platform | null; name: string }
export interface LiveJob { info: JobInfo; office: OfficeState }
export interface ChannelVideo { slug: string; title: string; status: 'idea' | 'production' | 'ready' | 'uploaded' }
export interface Channel { slug: string; name: string; logo: string | null; connected: boolean; videoCount: number; videos: ChannelVideo[] }
/** Everything the office server knows: this folder's channels and tool, and each job with its own desks, feed and approvals. */
export interface LiveOffice { platform: Platform; channels: Channel[]; jobs: LiveJob[]; lobby: OfficeState; clients: LiveClient[]; news: News }
/** A newer version on GitHub, and Obsidian notes that were changed on both sides. */
export interface News { newVersion: string | null; notesToCompare: string[] }
const newsOf = (message: Partial<News>): News => ({ newVersion: message.newVersion ?? null, notesToCompare: message.notesToCompare ?? [] });

export type LiveMessage =
  | { type: 'snapshot'; platform: Platform; channels: Channel[]; jobs: (JobInfo & { events: TimedEvent[] })[]; lobby: TimedEvent[]; clients: LiveClient[] } & Partial<News>
  | { type: 'office'; platform: Platform; channels: Channel[] } & Partial<News>
  | { type: 'event'; jobId: string; event: TimedEvent }
  | { type: 'job'; job: JobInfo }
  | { type: 'closed'; jobId: string }
  | { type: 'clients'; clients: LiveClient[] };

export const createLiveOffice = (): LiveOffice => ({ platform: 'claude', channels: [], jobs: [], lobby: createOfficeState(), clients: [], news: newsOf({}) });
const replay = (events: TimedEvent[]) => events.reduce(applyEvent, createOfficeState());

export function applyLive(state: LiveOffice, message: LiveMessage): LiveOffice {
  switch (message.type) {
    case 'snapshot':
      return { platform: message.platform, channels: message.channels, jobs: message.jobs.map(({ events, ...info }) => ({ info, office: replay(events) })), lobby: replay(message.lobby), clients: message.clients, news: newsOf(message) };
    case 'office': return { ...state, platform: message.platform, channels: message.channels, news: newsOf(message) };
    case 'event':
      if (message.jobId === lobbyId) return { ...state, lobby: applyEvent(state.lobby, message.event) };
      return { ...state, jobs: state.jobs.map((job) => (job.info.id === message.jobId ? { ...job, office: applyEvent(job.office, message.event) } : job)) };
    case 'job': {
      const known = state.jobs.some((job) => job.info.id === message.job.id);
      return { ...state, jobs: known
        ? state.jobs.map((job) => (job.info.id === message.job.id ? { ...job, info: message.job } : job))
        : [...state.jobs, { info: message.job, office: createOfficeState() }] };
    }
    case 'closed': return { ...state, jobs: state.jobs.filter((job) => job.info.id !== message.jobId) };
    case 'clients': return { ...state, clients: message.clients };
    default: return state;
  }
}

export interface ChannelTab { key: string; channel: Channel | null; jobs: LiveJob[]; waiting: number; running: boolean }

/** One tab per channel of the folder; the general tab only when there is something in it or no channel yet. */
export function channelTabs(state: LiveOffice): ChannelTab[] {
  const tab = (key: string, channel: Channel | null, jobs: LiveJob[], extra = 0): ChannelTab => ({
    key, channel, jobs, waiting: jobs.filter((job) => job.office.approval).length + extra, running: jobs.some((job) => !job.office.jobFinished),
  });
  const known = new Set(state.channels.map((channel) => channel.slug));
  const loose = state.jobs.filter((job) => !job.info.channel || !known.has(job.info.channel));
  const tabs = state.channels.map((channel) => tab(channel.slug, channel, state.jobs.filter((job) => job.info.channel === channel.slug)));
  if (loose.length || state.lobby.approval || !tabs.length) tabs.push(tab(generalTab, null, loose, state.lobby.approval ? 1 : 0));
  return tabs;
}

/** Most in need of a look first: waiting for the user, running, newest. */
const pickJob = (jobs: LiveJob[]) => {
  const newest = [...jobs].reverse();
  return newest.find((job) => job.office.approval) ?? newest.find((job) => !job.office.jobFinished) ?? newest[0] ?? null;
};

export interface Choice { channel: string | null; job: string | null }

/** What is on screen for the user's choice. A chosen job is followed when it gets its channel folder. */
export function onScreen(state: LiveOffice, choice: Choice): { tabs: ChannelTab[]; tab: ChannelTab; job: LiveJob | null; office: OfficeState } {
  const tabs = channelTabs(state);
  const chosen = state.jobs.find((job) => job.info.id === choice.job) ?? null;
  const tabOf = (job: LiveJob | null) => (job ? tabs.find((item) => item.jobs.includes(job)) : undefined);
  const tab = tabOf(chosen) ?? tabs.find((item) => item.key === choice.channel)
    ?? (state.lobby.approval ? tabs.find((item) => item.key === generalTab) : undefined) ?? tabOf(pickJob(state.jobs)) ?? tabs[0]!;
  const moreUrgent = chosen?.office.jobFinished && tab.jobs.some((job) => !job.office.jobFinished);
  const job = tab.key === generalTab && state.lobby.approval && !chosen ? null : chosen && !moreUrgent ? chosen : pickJob(tab.jobs);
  return { tabs, tab, job, office: job?.office ?? (tab.key === generalTab ? state.lobby : createOfficeState()) };
}
