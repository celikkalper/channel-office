import { t } from '../i18n/strings';
import type { ApprovalDecision, TimedEvent } from '../domain/types';

export type LiveStatus = 'off' | 'connecting' | 'live' | 'offline';

const serverUrl = 'http://127.0.0.1:5174';

/** The office server is only contacted from a page opened on this computer, never from a shared page. */
export const canUseLive = () => ['127.0.0.1', 'localhost'].includes(location.hostname);

interface Handlers {
  onStatus: (status: LiveStatus) => void;
  onSnapshot: (events: TimedEvent[]) => void;
  onEvent: (event: TimedEvent) => void;
}

/** Connects to the server and retries every few seconds when the connection drops. Returns a close function. */
export function connectLive({ onStatus, onSnapshot, onEvent }: Handlers): () => void {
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
        const data = JSON.parse(String(message.data)) as { type: 'snapshot'; events: TimedEvent[] } | { type: 'event'; event: TimedEvent };
        if (data.type === 'snapshot') onSnapshot(data.events);
        else onEvent(data.event);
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

export interface OfficeConfig { language?: 'tr' | 'en'; providers?: Record<string, string> }

export async function loadConfig(): Promise<OfficeConfig> {
  const response = await fetch(`${serverUrl}/config`);
  if (!response.ok) throw new Error(`config ${response.status}`);
  return response.json();
}

export async function saveLanguage(language: 'tr' | 'en') {
  const response = await fetch(`${serverUrl}/config`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ language }),
  });
  if (!response.ok) throw new Error(`config ${response.status}`);
}
