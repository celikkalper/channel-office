import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { agentsOf, departments } from '../domain/catalog';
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
            {agent.name}<Status status={office.agents[agent.id].status} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The same information for computers that can't run 3D. */
export function SimpleOffice({ office, onSelect }: { office: OfficeState; onSelect: (id: AgentId) => void }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] content-start gap-3 px-3 lg:h-full lg:overflow-y-auto lg:px-4 lg:pt-1 lg:pb-4">
      {departments.map((department) => (
        <section key={department.id} style={{ '--dept': department.color } as React.CSSProperties} className="rounded-xl border-t-6 border-dept bg-card p-3">
          <h2 className="mb-1 pl-2 text-base font-bold">{department.name}</h2>
          <AgentRows office={office} departmentId={department.id} onSelect={onSelect} />
        </section>
      ))}
    </div>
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
