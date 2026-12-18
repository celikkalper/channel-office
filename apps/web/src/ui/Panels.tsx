import { useEffect, useRef } from 'react';
import { agentsOf, departments } from '../domain/catalog';
import type { OfficeState } from '../domain/officeState';
import type { AgentId, DepartmentId } from '../domain/types';
import { t } from '../i18n/strings';
import { clock, describe, statusText } from './text';

export function DepartmentList({ office, focus, onFocus, onSelect }: {
  office: OfficeState; focus: DepartmentId | null; onFocus: (id: DepartmentId | null) => void; onSelect: (id: AgentId) => void;
}) {
  return (
    <ul className="departments">
      {departments.map((department) => {
        const team = agentsOf(department.id);
        const busy = team.filter((agent) => office.agents[agent.id].status === 'working').length;
        const open = focus === department.id;
        return (
          <li key={department.id} style={{ '--dept': department.color } as React.CSSProperties}>
            <button type="button" aria-expanded={open} onClick={() => onFocus(open ? null : department.id)}>
              <i aria-hidden="true" />
              <span><strong>{department.name}</strong>{department.purpose}</span>
              <em data-busy={busy > 0}>{busy > 0 ? t().working(busy) : t().agentCount(team.length)}</em>
            </button>
            {open && <AgentRows office={office} ids={team.map((agent) => agent.id)} departmentId={department.id} onSelect={onSelect} />}
          </li>
        );
      })}
    </ul>
  );
}

function AgentRows({ office, ids, departmentId, onSelect }: { office: OfficeState; ids: AgentId[]; departmentId: DepartmentId; onSelect: (id: AgentId) => void }) {
  return (
    <ul className="agent-rows">
      {agentsOf(departmentId).filter((agent) => ids.includes(agent.id)).map((agent) => {
        const { status } = office.agents[agent.id];
        return (
          <li key={agent.id}>
            <button type="button" onClick={() => onSelect(agent.id)}>
              {agent.name}<span className={`status is-${status}`}>{statusText(status)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The same information for computers that can't run 3D. */
export function SimpleOffice({ office, onSelect }: { office: OfficeState; onSelect: (id: AgentId) => void }) {
  return (
    <div className="simple">
      {departments.map((department) => (
        <section key={department.id} style={{ '--dept': department.color } as React.CSSProperties}>
          <h2>{department.name}</h2>
          <AgentRows office={office} ids={agentsOf(department.id).map((agent) => agent.id)} departmentId={department.id} onSelect={onSelect} />
        </section>
      ))}
    </div>
  );
}

export function Feed({ office }: { office: OfficeState }) {
  const items = office.log.flatMap((event, index) => {
    const item = describe(event);
    return item ? [{ ...item, at: event.at, key: `${event.at}-${index}` }] : [];
  });
  if (items.length === 0) return <p className="empty">{t().feedEmpty}</p>;
  return (
    <ol className="feed" aria-live="polite">
      {items.reverse().map((item) => (
        <li key={item.key} className={item.tone && `is-${item.tone}`}>
          <strong>{item.who}</strong> <time>{clock(item.at)}</time>
          <p>{item.text}</p>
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
    <ol className="stages" aria-label={t().stages} tabIndex={0}>
      {office.stages.map((stage) => {
        const done = office.completedStageIds.includes(stage.id);
        const active = office.stageId === stage.id;
        return (
          <li key={stage.id} ref={active ? current : undefined} data-kind={stage.kind} data-done={done} aria-current={active ? 'step' : undefined}>
            <i aria-hidden="true" />{stage.label}
          </li>
        );
      })}
    </ol>
  );
}
