import { t } from '../i18n/strings';
import type { ApprovalDecision } from '../domain/types';
import type { LiveMessage } from './liveJobs';

export type LiveStatus = 'off' | 'connecting' | 'live' | 'offline';

export const serverUrl = `http://127.0.0.1:${__OFFICE_PORT__}`;

/** The office server is only contacted from a page opened on this computer, never from a shared page. */
export const canUseLive = () => ['127.0.0.1', 'localhost'].includes(location.hostname);

interface Handlers {
  onStatus: (status: LiveStatus) => void;
  onMessage: (message: LiveMessage) => void;
}

/** Connects to the server and retries every few seconds when the connection drops. Returns a close function. */
export function connectLive({ onStatus, onMessage }: Handlers): () => void {
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  let delay = 1000;

  const open = () => {
    if (closed) return;
    onStatus('connecting');
    socket = new WebSocket(`${serverUrl.replace('http', 'ws')}/live`);
    socket.onopen = () => { delay = 1000; onStatus('live'); };
    socket.onmessage = (message) => {
      try {
        onMessage(JSON.parse(String(message.data)) as LiveMessage);
      } catch { /* skip unknown message */ }
    };
    socket.onclose = () => {
      if (closed) return;
      onStatus('offline');
      retry = setTimeout(open, delay);
      delay = Math.min(delay * 2, 10_000);
    };
  };

  open();
  return () => {
    closed = true;
    if (retry) clearTimeout(retry);
    socket?.close();
  };
}

export const mediaUrl = (file: string) => `${serverUrl}/media/${file.split('/').map(encodeURIComponent).join('/')}`;

export async function sendDecision(approvalId: string, decision: ApprovalDecision) {
  const response = await fetch(`${serverUrl}/approvals/${approvalId}/decision`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(decision),
  });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? t().sendFailed);
}

/** Takes a job off the screen; its files stay. */
export async function closeJob(jobId: string) {
  await fetch(`${serverUrl}/jobs/${jobId}`, { method: 'DELETE' });
}

export interface OfficeConfig { language?: 'tr' | 'en'; providers?: Record<string, string> }

export async function loadConfig(): Promise<OfficeConfig> {
  const response = await fetch(`${serverUrl}/config`);
  if (!response.ok) throw new Error(`config ${response.status}`);
  return response.json();
}

export type VideoKind = 'long' | 'shorts' | 'instagram' | 'tiktok';
export type CalendarStatus = 'idea' | 'production' | 'ready' | 'uploaded' | 'scheduled' | 'unconfirmed' | 'published' | 'unlisted' | 'notPublic' | 'missing' | 'notPosted';
export interface CalendarItem { id: string; channel: string; video: string | null; title: string; status: CalendarStatus; at: string | null; tentative?: boolean; short: boolean; kind?: VideoKind; /** What an Instagram post is. */ format?: 'carousel' | 'image' | 'story' | 'reel'; url: string | null; studio: string | null; cover: string | null; views: number | null; checkedAt: string | null; /** YouTube itself answered. */ seen?: boolean; /** The office posts it to Instagram by itself; `reason` says why it could not. */ auto?: boolean; reason?: string; marked?: VideoMark | null }
export type VideoMark = 'scheduled' | 'published';
export interface CalendarChannel { slug: string; name: string; logo: string | null; connected: boolean; schedule: { days: string[]; time: string; timezone: string } | null }
export interface CalendarNotice { kind: 'missing' | 'notPublic' | 'notPosted' | 'overdue' | 'soon' | 'clash' | 'noDate' | 'unconfirmed' | 'emptySlot' | 'noRhythm'; channel: string; id?: string; title?: string; at?: string; other?: string; count?: number; connected?: boolean; status?: CalendarStatus; reason?: string }
export type PhoneProblem = 'off' | 'offline' | 'busy' | 'failed';
export type PhoneStatus = { on: false } | { on: true; reminders: number[]; approvals: boolean; problem: PhoneProblem | null };
export type PhoneDetails = PhoneStatus & { code: string | null };
export interface PhoneChange { on?: boolean; reminders?: number[]; approvals?: boolean }
export interface CalendarData { channels: CalendarChannel[]; items: CalendarItem[]; slots: { channel: string; at: string }[]; attention: CalendarNotice[]; phone?: PhoneStatus }
export interface RefreshResult { channel: string; checked?: number; error?: string }

export async function loadCalendar(): Promise<CalendarData> {
  const response = await fetch(`${serverUrl}/calendar`);
  if (!response.ok) throw new Error(`calendar ${response.status}`);
  return response.json();
}

async function askPhone<Answer>(place: string, body?: object): Promise<Answer> {
  const response = await fetch(`${serverUrl}${place}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  if (!response.ok) throw new Error(`phone ${response.status}`);
  return response.json();
}
export const loadPhone = () => askPhone<PhoneDetails>('/phone');
export const changePhone = (change: PhoneChange) => askPhone<PhoneDetails>('/phone', change);
export const testPhone = () => askPhone<{ problem: PhoneProblem | null }>('/phone/test', {});

/** The user says how a video stands that was uploaded outside the office. */
export async function markVideo(id: string, status: VideoMark | null, url: string): Promise<CalendarData> {
  const response = await fetch(`${serverUrl}/calendar/mark`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, status, url }) });
  if (!response.ok) throw new Error(`calendar ${response.status}`);
  return response.json();
}

/** Asks YouTube how the uploaded videos stand; only reads. */
export async function refreshCalendar(): Promise<{ results: RefreshResult[]; calendar: CalendarData }> {
  const response = await fetch(`${serverUrl}/calendar/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  if (!response.ok) throw new Error(`calendar ${response.status}`);
  return response.json();
}

export async function saveLanguage(language: 'tr' | 'en') {
  const response = await fetch(`${serverUrl}/config`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ language }),
  });
  if (!response.ok) throw new Error(`config ${response.status}`);
}

export interface RestorePoint { id: string; at: number; label: string; stageId: string | null; jobTitle: string | null; reason: 'stage' | 'manual' | 'beforeRestore'; fileCount: number; folder: string }

export async function loadVersions(jobId: string | null): Promise<{ folder: string | null; items: RestorePoint[] }> {
  const response = await fetch(`${serverUrl}/versions${jobId ? `?jobId=${jobId}` : ''}`);
  if (!response.ok) throw new Error(`versions ${response.status}`);
  return response.json();
}

export async function restoreVersion(id: string): Promise<void> {
  const response = await fetch(`${serverUrl}/versions/${id}/restore`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(response.status === 409 ? 'busy' : (body as { error?: string }).error ?? `HTTP ${response.status}`);
}

export type AgentModel = 'inherit' | 'session' | 'haiku' | 'sonnet' | 'opus' | 'flash' | 'pro' | 'fast' | 'strong';
export type Platform = 'claude' | 'gemini' | 'antigravity' | 'codex';
/** `models` and `platform` come from the server: the model names are those of the tool the office runs in. */
export interface AgentSettings { enabled: boolean; model: AgentModel; notes: string; defaultModel?: AgentModel; models?: AgentModel[]; platform?: Platform }

export async function loadAgentSettings(id: string, platform: Platform | null): Promise<AgentSettings> {
  const response = await fetch(`${serverUrl}/agents/settings${platform ? `?platform=${platform}` : ''}`);
  if (!response.ok) throw new Error(`agent settings ${response.status}`);
  return ((await response.json()) as Record<string, AgentSettings>)[id];
}

export async function saveAgentSettings(id: string, settings: AgentSettings): Promise<void> {
  const response = await fetch(`${serverUrl}/agents/${id}/settings${settings.platform ? `?platform=${settings.platform}` : ''}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(settings) });
  if (!response.ok) throw new Error(`agent settings ${response.status}`);
}
