import { useEffect, useState } from 'react';
import { loadAgentSettings, saveAgentSettings, type AgentModel, type AgentSettings, type Platform } from '../live/liveConnection';
import { getAgent, getDepartment } from '../domain/catalog';
import type { AgentState } from '../domain/officeState';
import type { AgentId } from '../domain/types';
import { t } from '../i18n/strings';
import { platformNames } from './ChannelTabs';
import { clock, statusText } from './text';

function AgentSettingsForm({ id, officePlatform }: { id: AgentId; officePlatform: Platform | null }) {
  const s = t();
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setSettings(null); setFailed(false); setSaved(false);
    loadAgentSettings(id, officePlatform).then(setSettings).catch(() => setFailed(true));
  }, [id, officePlatform]);
  if (failed) return <p className="empty">{s.agentSettingsUnavailable}</p>;
  if (!settings) return null;
  const change = (patch: Partial<AgentSettings>) => { setSaved(false); setSettings({ ...settings, ...patch }); };
  const platform: Platform = settings.platform ?? 'claude';
  const models: AgentModel[] = settings.models ?? ['inherit', 'haiku', 'sonnet', 'opus'];
  const shortName: Record<AgentModel, string> = { inherit: s.agentModelSession, haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus', flash: platform === 'antigravity' ? s.agentTierFast : 'Gemini Flash', pro: platform === 'antigravity' ? s.agentTierStrong : 'Gemini Pro', fast: s.agentCodexFast, strong: s.agentCodexStrong };
  const longName: Record<AgentModel, string> = { inherit: s.agentModelSession, haiku: s.agentModelHaiku, sonnet: s.agentModelSonnet, opus: s.agentModelOpus, flash: platform === 'antigravity' ? s.agentTierFast : s.agentModelFlash, pro: platform === 'antigravity' ? s.agentTierStrong : s.agentModelPro, fast: s.agentCodexFast, strong: s.agentCodexStrong };
  return (
    <form className="agent-settings" onSubmit={(event) => { event.preventDefault(); saveAgentSettings(id, settings).then(() => setSaved(true)).catch(() => setFailed(true)); }}>
      <h3>{s.agentSettings}</h3>
      <p className="hint">{s.agentSettingsHelp(platformNames[platform])}</p>
      {platform === 'antigravity' && <p className="hint">{s.agentTierHint}</p>}
      {platform === 'codex' && <p className="hint">{s.agentCodexHint}</p>}
      <label className="check"><input type="checkbox" checked={settings.enabled} onChange={(event) => change({ enabled: event.target.checked })} /> {s.agentEnabled}</label>
      <label>{s.agentModel}
        <select value={settings.model} onChange={(event) => change({ model: event.target.value as AgentModel })}>
          {models.map((model) => (
            <option key={model} value={model}>
              {model === 'inherit' ? `${s.agentModelInherit}${settings.defaultModel ? ` (${shortName[settings.defaultModel]})` : ''}` : longName[model]}
            </option>
          ))}
        </select>
      </label>
      <label>{s.agentNotes}
        <textarea rows={4} maxLength={2000} value={settings.notes} placeholder={s.agentNotesHint} onChange={(event) => change({ notes: event.target.value })} />
      </label>
      <div className="actions"><button type="submit" className="primary">{s.agentSave}</button>{saved && <span role="status" className="saved">{s.agentSaved}</span>}</div>
    </form>
  );
}

export function AgentDetail({ id, state, live, officePlatform = null, onClose }: { id: AgentId; state: AgentState; live?: boolean; officePlatform?: Platform | null; onClose: () => void }) {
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
      {live && <AgentSettingsForm id={id} officePlatform={officePlatform} />}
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
