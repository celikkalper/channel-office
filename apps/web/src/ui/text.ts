import { getAgent } from '../domain/catalog';
import { getJobs } from '../domain/sampleJob';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import type { AgentStatus, TimedEvent } from '../domain/types';

export const statusText = (status: AgentStatus) => t().status[status];

export const clock = (at: number) => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

export interface FeedItem { who: string; text: string; tone?: 'fix' | 'pass' | 'you' }

export function describe(event: TimedEvent): FeedItem | null {
  const s = t();
  switch (event.type) {
    case 'job.started': {
      const request = (getJobs() as Record<string, { request: string }>)[event.kind]?.request ?? s.prepare(event.title);
      return { who: s.you, text: `${request}${event.promptName ? s.promptUsed(event.promptName) : ''}`, tone: 'you' };
    }
    case 'job.finished': return { who: s.office, text: s.jobFinishedFeed, tone: 'pass' };
    case 'agent.started': return { who: getAgent(event.agentId).name, text: event.task };
    case 'agent.finished': return { who: getAgent(event.agentId).name, text: event.output, tone: event.verdict };
    case 'agent.failed': return { who: getAgent(event.agentId).name, text: event.text, tone: 'fix' };
    case 'version.restored': return { who: s.office, text: s.restoredFeed(event.label, clock(event.pointAt)), tone: 'you' };
    case 'approval.requested': return { who: s.founderRoom, text: event.approval.title };
    case 'approval.decided': {
      const { approved, note } = event.decision;
      return { who: s.you, text: approved ? s.approved : s.sentBack(note?.trim() ?? ''), tone: 'you' };
    }
    default: return null;
  }
}
