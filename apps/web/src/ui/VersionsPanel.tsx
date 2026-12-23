import { useEffect, useState } from 'react';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { loadVersions, restoreVersion, type RestorePoint } from '../live/liveConnection';

const time = (at: number) => new Date(at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Restore points saved at every stage of the live job, with a way back to any of them. */
export function VersionsPanel({ jobId, busy, refreshKey, onClose }: { jobId: string | null; busy: boolean; refreshKey: number; onClose: () => void }) {
  const [state, setState] = useState<{ folder: string | null; items: RestorePoint[] } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const s = t();

  const refresh = () => loadVersions(jobId).then(setState).catch(() => setMessage({ text: s.versionsUnavailable, error: true }));
  useEffect(() => { void refresh(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const restore = async (point: RestorePoint) => {
    setConfirm(null);
    try {
      await restoreVersion(point.id);
      setMessage({ text: s.restored(describe(point)) });
      await refresh();
    } catch (error) {
      setMessage({ text: error instanceof Error && error.message === 'busy' ? s.restoreBusy : s.restoreFailed, error: true });
    }
  };

  const describe = (point: RestorePoint) =>
    point.reason === 'beforeRestore' ? s.pointBeforeRestore : point.reason === 'manual' ? (point.label || s.pointManual) : s.pointBefore(point.label || point.stageId || '');

  return (
    <section className="versions-panel">
      <button type="button" className="back" onClick={onClose}>{s.backToOffice}</button>
      <h2>{s.versions}</h2>
      <p>{s.versionsHelp}</p>
      {state?.folder && <p className="hint">{s.versionsFolder(state.folder)}</p>}
      {busy && <p className="notice">{s.restoreBusy}</p>}
      {message && <p className={message.error ? 'notice is-error' : 'notice'} role="status">{message.text}</p>}
      {state && !state.items.length && <p className="empty">{state.folder ? s.noVersions : s.noJobFolder}</p>}
      <ol className="versions">
        {state?.items.map((point) => (
          <li key={point.id}>
            <div>
              <strong>{describe(point)}</strong>
              <span>{time(point.at)} · {s.fileCount(point.fileCount)}</span>
            </div>
            {confirm === point.id ? (
              <div className="confirm">
                <p>{s.restoreConfirm}</p>
                <div className="actions">
                  <button type="button" className="primary" onClick={() => void restore(point)}>{s.restoreYes}</button>
                  <button type="button" onClick={() => setConfirm(null)}>{s.cancel}</button>
                </div>
              </div>
            ) : (
              <button type="button" disabled={busy} onClick={() => setConfirm(point.id)}>{s.restore}</button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
