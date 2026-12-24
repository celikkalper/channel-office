import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { Actions, Empty, Hint, Notice, Panel, Title } from './kit';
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
    <Panel>
      <Button className="mb-3" onClick={onClose}>{s.backToOffice}</Button>
      <Title>{s.versions}</Title>
      <Hint>{s.versionsHelp}</Hint>
      {state?.folder && <Hint>{s.versionsFolder(state.folder)}</Hint>}
      {busy && <Notice>{s.restoreBusy}</Notice>}
      {message && <Notice error={message.error} role="status">{message.text}</Notice>}
      {state && !state.items.length && <Empty>{state.folder ? s.noVersions : s.noJobFolder}</Empty>}
      <ol className="mt-3 grid gap-2">
        {state?.items.map((point) => (
          <li key={point.id} className="grid gap-2 rounded-lg border bg-card px-3 py-2.5">
            <div className="grid">
              <strong className="text-sm font-semibold">{describe(point)}</strong>
              <span className="text-[13px] text-muted-foreground">{time(point.at)} · {s.fileCount(point.fileCount)}</span>
            </div>
            {confirm === point.id ? (
              <div>
                <p className="text-sm">{s.restoreConfirm}</p>
                <Actions>
                  <Button variant="default" onClick={() => void restore(point)}>{s.restoreYes}</Button>
                  <Button onClick={() => setConfirm(null)}>{s.cancel}</Button>
                </Actions>
              </div>
            ) : (
              <Button className="justify-self-start" disabled={busy} onClick={() => setConfirm(point.id)}>{s.restore}</Button>
            )}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
