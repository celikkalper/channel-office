import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { agents, agentsOf, departments, getAgent } from '../domain/catalog';
import type { OfficeState } from '../domain/officeState';
import type { AgentId, DepartmentId } from '../domain/types';
import { t } from '../i18n/strings';
import { Empty, Status } from './kit';
import { clock, describe } from './text';

export function DepartmentList({ office, focus, onFocus, onSelect }: {
  office: OfficeState; focus: DepartmentId | null; onFocus: (id: DepartmentId | null) => void; onSelect: (id: AgentId) => void;
}) {
  return (
    <ul>
      {departments.map((department) => {
        const team = agentsOf(department.id);
        const busy = team.filter((agent) => office.agents[agent.id].status === 'working').length;
        const open = focus === department.id;
        return (
          <li key={department.id} style={{ '--dept': department.color } as React.CSSProperties}>
            <button type="button" aria-expanded={open} onClick={() => onFocus(open ? null : department.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-accent">
              <i aria-hidden="true" className="h-8 w-2.5 flex-none rounded bg-dept" />
              <span className="flex-1 text-[13px] leading-snug text-muted-foreground"><strong className="block text-[15px] font-semibold text-foreground">{department.name}</strong>{department.purpose}</span>
              <em className={cn('text-xs not-italic', busy > 0 ? 'rounded-md bg-work-bg px-2 py-0.5 font-semibold text-work' : 'text-muted-foreground')}>{busy > 0 ? t().working(busy) : t().agentCount(team.length)}</em>
            </button>
            {open && <AgentRows office={office} departmentId={department.id} onSelect={onSelect} className="pb-2 pl-6" />}
          </li>
        );
      })}
    </ul>
  );
}

function AgentRows({ office, departmentId, onSelect, className }: { office: OfficeState; departmentId: DepartmentId; onSelect: (id: AgentId) => void; className?: string }) {
  return (
    <ul className={className}>
      {agentsOf(departmentId).map((agent) => (
        <li key={agent.id}>
          <button type="button" onClick={() => onSelect(agent.id)} className="flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm font-medium hover:bg-accent lg:min-h-8">
            {agent.name}{office.agents[agent.id].status !== 'idle' && <Status status={office.agents[agent.id].status} />}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The same information for computers that can't run 3D: the teams, and below them how far the job is and what came out of it. */
export function SimpleOffice({ office, onSelect }: { office: OfficeState; onSelect: (id: AgentId) => void }) {
  return (
    <div className="flex flex-col gap-3 px-3 lg:h-full lg:overflow-y-auto lg:px-4 lg:pt-1 lg:pb-4 lg:[scrollbar-width:thin]">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-3">
        {departments.map((department) => (
          <section key={department.id} style={{ '--dept': department.color } as React.CSSProperties} className="rounded-xl border-t-6 border-dept bg-card p-3">
            <h2 className="mb-1 pl-2 text-base font-bold">{department.name}</h2>
            <AgentRows office={office} departmentId={department.id} onSelect={onSelect} />
          </section>
        ))}
      </div>
      <div className={cn('grid flex-auto gap-3', office.stages.length > 0 && 'sm:grid-cols-2')}>
        {office.stages.length > 0 && <Card className={jobCard}><h2 className="text-base font-bold">{t().stages}</h2><StageList office={office} /></Card>}
        <Card className={jobCard}><h2 className="text-base font-bold">{t().latest}</h2><Latest office={office} onSelect={onSelect} /></Card>
      </div>
    </div>
  );
}

const jobCard = 'block gap-0 px-5 py-3 shadow-none';

function StageList({ office }: { office: OfficeState }) {
  return (
    <ol className="mt-2 columns-2 gap-4 text-sm">
      {office.stages.map((stage) => {
        const done = office.completedStageIds.includes(stage.id);
        const active = office.stageId === stage.id;
        const asks = stage.kind === 'approval';
        return (
          <li key={stage.id} aria-current={active ? 'step' : undefined} className={cn('flex break-inside-avoid items-center gap-2 pb-1.5', active ? cn('font-bold', asks && 'text-primary') : !done && 'text-muted-foreground')}>
            <i aria-hidden="true" className={cn('grid size-4 flex-none place-content-center rounded-full border', done && 'border-foreground bg-foreground text-background', active && (asks ? 'border-primary bg-primary' : 'border-running bg-running'))}>{done && <Check className="size-3" strokeWidth={3} />}</i>
            {stage.label}
          </li>
        );
      })}
    </ol>
  );
}

/** Who works on what now, then the newest finished work. */
function Latest({ office, onSelect }: { office: OfficeState; onSelect: (id: AgentId) => void }) {
  const now = agents.filter((agent) => office.agents[agent.id].status === 'working').map((agent) => {
    const run = office.agents[agent.id].runs.at(-1);
    return { id: agent.id, at: run?.startedAt ?? 0, text: run?.notes.at(-1) ?? run?.task ?? '', working: true, verdict: undefined };
  });
  const done = office.log.flatMap((event) => (event.type === 'agent.finished' ? [{ id: event.agentId, at: event.at, text: event.output, working: false, verdict: event.verdict }] : [])).reverse().slice(0, 5);
  if (!now.length && !done.length) return <Empty>{t().feedEmpty}</Empty>;
  return (
    <ul className="mt-1 text-sm">
      {[...now, ...done].map((item) => (
        <li key={`${item.id}-${item.at}-${item.working}`} className="border-t first:border-0">
          <button type="button" className="group w-full py-2 text-left leading-snug" onClick={() => onSelect(item.id)}>
            <span className="flex items-center gap-2"><strong className="font-semibold group-hover:underline">{getAgent(item.id).name}</strong>{item.working ? <Status status="working" /> : <time className="text-xs text-muted-foreground">{clock(item.at)}</time>}</span>
            <span className={cn('line-clamp-2 wrap-anywhere', item.verdict === 'fix' ? 'text-primary' : item.verdict === 'pass' ? 'text-pass' : 'text-muted-foreground')}>{item.text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const tones = { you: 'max-w-[85%] justify-self-end rounded-xl rounded-br-sm bg-muted px-3 py-2 [&_p]:text-muted-foreground', fix: '[&_p]:font-semibold [&_p]:text-primary', pass: '[&_p]:font-semibold [&_p]:text-pass' };

export function Feed({ office }: { office: OfficeState }) {
  const items = office.log.flatMap((event, index) => {
    const item = describe(event);
    return item ? [{ ...item, at: event.at, key: `${event.at}-${index}` }] : [];
  });
  if (items.length === 0) return <Empty>{t().feedEmpty}</Empty>;
  return (
    <ol className="grid gap-3" aria-live="polite">
      {items.reverse().map((item) => (
        <li key={item.key} className={item.tone ? tones[item.tone] : '[&_p]:text-muted-foreground'}>
          <strong className="text-sm font-semibold">{item.who}</strong> <time className="text-xs text-muted-foreground">{clock(item.at)}</time>
          <p className="text-sm leading-snug">{item.text}</p>
        </li>
      ))}
    </ol>
  );
}

export function StageStrip({ office }: { office: OfficeState }) {
  const current = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const item = current.current;
    item?.parentElement?.scrollTo({ left: item.offsetLeft - item.parentElement.clientWidth / 2 + item.clientWidth / 2, behavior: 'smooth' });
  }, [office.stageId]);
  return (
    <ol className="relative mt-2.5 flex overflow-x-auto [scrollbar-width:none]" aria-label={t().stages} tabIndex={0}>
      {office.stages.map((stage) => {
        const done = office.completedStageIds.includes(stage.id);
        const active = office.stageId === stage.id;
        const asks = stage.kind === 'approval';
        return (
          <li key={stage.id} ref={active ? current : undefined} aria-current={active ? 'step' : undefined}
            className={cn('flex-[1_0_auto] pr-3 text-xs whitespace-nowrap', active ? cn('font-bold', asks ? 'text-primary' : 'text-foreground') : cn(asks && 'font-semibold', done ? 'text-foreground' : 'text-muted-foreground'))}>
            <i aria-hidden="true" className={cn('mb-1.5 -mr-2 block h-1.5 rounded-sm', active ? (asks ? 'bg-primary' : 'bg-running') : done ? 'bg-foreground' : 'bg-border')} />{stage.label}
          </li>
        );
      })}
    </ol>
  );
}
