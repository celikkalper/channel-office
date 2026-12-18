import { getAgent, getDepartment } from '../domain/catalog';
import type { AgentState } from '../domain/officeState';
import type { AgentId } from '../domain/types';
import { t } from '../i18n/strings';
import { clock, statusText } from './text';

export function AgentDetail({ id, state, onClose }: { id: AgentId; state: AgentState; onClose: () => void }) {
  const agent = getAgent(id);
  const department = getDepartment(agent.departmentId);
  const s = t();
  return (
    <section className="agent" style={{ '--dept': department.color } as React.CSSProperties}>
      <button type="button" className="back" onClick={onClose}>{s.backToOffice}</button>
      <h2>{agent.name}</h2>
      <p className="agent-meta"><i aria-hidden="true" />{department.name} <span className={`status is-${state.status}`}>{statusText(state.status)}</span></p>
      <dl>
        <dt>{s.delivers}</dt><dd>{agent.delivers}</dd>
        <dt>{s.tool}</dt><dd>{agent.tools.join(', ')}</dd>
      </dl>
      <h3>{s.runs}</h3>
      {state.runs.length === 0 && (
        <p className="empty">{id === 'nicheResearcher' ? s.nicheIdle : s.notYet}</p>
      )}
      <ol className="runs">
        {[...state.runs].reverse().map((run) => (
          <li key={run.startedAt}>
            <strong>{run.task}</strong> <time>{clock(run.startedAt)}</time>
            {run.notes.length > 0 && <ul>{run.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>}
            {run.output && <p className={run.verdict ? `output is-${run.verdict}` : 'output'}>{run.output}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
