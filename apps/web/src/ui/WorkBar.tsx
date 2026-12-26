import { useEffect, useState } from 'react';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { agents, getAgent } from '../domain/catalog';
import type { OfficeState } from '../domain/officeState';
import type { WorkProgress } from '../live/liveJobs';
import { t } from '../i18n/strings';
import { duration, RenderBar } from './RenderBar';

const shown = 3;
const rendering = ['waiting', 'bundle', 'frames', 'finishing'];

export interface WorkRow { key: string; title: string; detail: string; startedAt: number; kind: 'agent' | 'stage' | 'approval'; progress?: WorkProgress; still?: string; chatClosed?: boolean }

/** What is going on right now, most important first: a card that waits for the user, the agents at work, else the stage the main chat is in. */
export function workRows(office: OfficeState, progress: Record<string, WorkProgress> = {}, chatClosed = false): { rows: WorkRow[]; render: boolean } {
  const s = t();
  const rows: WorkRow[] = [];
  const inRender = office.render !== null && rendering.includes(office.render.phase);
  if (office.approval) rows.push({ key: 'approval', kind: 'approval', title: s.waitingForYou, detail: office.approval.title, startedAt: office.approvalAt });
  for (const { id } of agents) {
    const agent = office.agents[id];
    const run = agent.runs.at(-1);
    // The editor's work is the render, which has its own bar.
    if (agent.status !== 'working' || !run || (inRender && id === 'editor')) continue;
    rows.push({ key: id, kind: 'agent', title: getAgent(id).name, detail: [run.task, run.notes.at(-1)].filter(Boolean).join(' · '), startedAt: run.startedAt, progress: progress[id], chatClosed });
  }
  const stage = office.stages.find((item) => item.id === office.stageId);
  // A finished or failed render is news only until the job goes on.
  const render = office.render !== null && (inRender || (!rows.length && !office.jobFinished && office.render.at >= office.stageAt) || (office.render.phase === 'failed' && !office.jobFinished));
  if (!rows.length && !render && stage && !office.jobFinished) {
    rows.push({ key: `stage:${stage.id}`, kind: 'stage', title: stage.label, startedAt: office.stageAt, progress: progress[`stage:${stage.id}`],
      detail: stage.kind === 'approval' ? s.work.approvalStage : chatClosed ? '' : s.work.mainChat,
      ...(chatClosed ? { still: s.work.chatClosed } : stage.kind === 'approval' ? { still: '' } : {}) });
  }
  return { rows, render };
}

/** The words on the right and how full the bar is (null: not known). */
export function rowTime(row: WorkRow, now: number): { text: string; percent: number | null } {
  const s = t().work;
  const passed = Math.max(0, now - row.startedAt);
  // Whole minutes after the first: a second hand on a rough time would only flicker.
  const since = passed < 60_000 ? duration(passed / 1000) : duration(Math.floor(passed / 60_000) * 60).replace(/ 0 \S+$/, '');
  if (row.still !== undefined) return { text: row.still, percent: null };
  if (row.kind === 'approval') return { text: s.waited(since), percent: null };
  if (!row.progress) return { text: s.busy, percent: null };
  const { endsAt, unit, done = 0, total = 0 } = row.progress;
  const counted = unit && total ? s.count[unit](done, total) : '';
  const join = (text: string) => [counted, text].filter(Boolean).join(', ');
  if (counted && done >= total) return { text: join(s.checking), percent: 100 };
  const byFiles = counted ? (done / total) * 100 : null;
  if (endsAt === undefined) return { text: join(s.running(since)), percent: byFiles };
  const left = endsAt - now;
  const percent = byFiles ?? Math.min(95, (passed / Math.max(1, endsAt - row.startedAt)) * 100);
  return { text: join(left <= 0 ? (row.chatClosed ? s.maybeStopped : s.late) : left < 60_000 ? s.underMinute : s.minutesLeft(Math.ceil(left / 60_000))), percent };
}

function Row({ row, now }: { row: WorkRow; now: number }) {
  const { text, percent } = rowTime(row, now);
  const asks = row.kind === 'approval';
  return (
    <div className={cn('min-w-0 rounded-lg border px-2.5 py-2 text-xs', asks && 'border-primary')} data-work={row.key}>
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <strong className={cn('font-semibold', asks && 'text-primary')}>{row.title}</strong>
        <em className="ml-auto text-muted-foreground not-italic">{text}</em>
      </div>
      {!asks && row.still === undefined && (
        <Progress className="mt-1.5" value={percent ?? 100} aria-label={row.title} aria-valuetext={text} indicatorClassName={cn('bg-running', percent === null && 'animate-pulse')} />
      )}
      {row.detail && <small className="mt-1 block truncate text-xs text-muted-foreground" title={row.detail}>{row.detail}</small>}
    </div>
  );
}

/** Always says what the office is doing and about how long it still takes. */
export function WorkBar({ office, progress, chatClosed = false }: { office: OfficeState; progress?: Record<string, WorkProgress>; chatClosed?: boolean }) {
  const [now, setNow] = useState(Date.now);
  const { rows, render } = workRows(office, progress, chatClosed);
  const busy = rows.length > 0;
  useEffect(() => {
    if (!busy) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [busy, rows[0]?.key, rows[0]?.startedAt]);
  if (!busy && !render) return null;
  return (
    <div className="mt-2.5 grid gap-1.5" role="group" aria-label={t().work.label}>
      {render && <RenderBar render={office.render} />}
      {/* Side by side on wide screens: three rows above each other would leave no room for the office. */}
      {busy && <div className="grid gap-1.5 lg:auto-cols-fr lg:grid-flow-col">{rows.slice(0, shown).map((row) => <Row key={row.key} row={row} now={now} />)}</div>}
      {rows.length > shown && <small className="px-1 text-xs text-muted-foreground">{t().work.more(rows.length - shown)}</small>}
    </div>
  );
}
