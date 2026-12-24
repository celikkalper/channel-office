import { useState } from 'react';
import { Bell } from 'lucide-react';
import { renderSVG } from 'uqr';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { t } from '../i18n/strings';
import { changePhone, loadPhone, testPhone, type PhoneChange, type PhoneDetails, type PhoneStatus } from '../live/liveConnection';
import { Actions, Hint, Notice } from './kit';

const choices = [2880, 1440, 180, 60, 15];
export const phoneSource = { load: loadPhone, change: changePhone, test: testPhone };

/** Notifications on the user's phone: how they stand, and the few steps that turn them on. */
export function PhonePanel({ status, source = phoneSource, onChange }: { status: PhoneStatus; source?: typeof phoneSource; onChange: () => void }) {
  const s = t().phone;
  const [details, setDetails] = useState<PhoneDetails | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const run = (work: Promise<unknown>) => { setBusy(true); setNote(null); work.catch(() => setNote({ text: s.failed, error: true })).finally(() => setBusy(false)); };
  const change = (patch: PhoneChange) => run(source.change(patch).then((next) => { setDetails(next.on ? next : null); onChange(); }));
  const pick = (chosen: number[], minutes: number, on: boolean) => { const next = choices.filter((item) => (item === minutes ? on : chosen.includes(item))); if (next.length && next.length <= 4) change({ reminders: next }); };

  return (
    <div className="mt-3 border-t pt-3 text-[13px] leading-snug">
      <strong className="flex items-center gap-1.5 font-bold"><Bell className="size-3.5 flex-none" aria-hidden="true" />{s.title}</strong>
      <p className="mt-1 text-muted-foreground">{status.on ? s.on(status.reminders.map(s.early).join(', ')) : s.off}</p>
      {status.on && status.problem && <Notice error role="alert">{s.problem[status.problem]}</Notice>}
      <Button className="mt-2" disabled={busy} onClick={() => (status.on ? run(source.load().then(setDetails)) : change({ on: true }))}>{status.on ? s.settings : s.turnOn}</Button>
      {!details && note && <Notice error={note.error} role="alert">{note.text}</Notice>}

      {details?.on && (
        <Dialog open onOpenChange={(on) => { if (!on) { setDetails(null); setNote(null); } }}>
          <DialogContent showCloseButton={false} aria-describedby={undefined} className="max-h-[90dvh] gap-3 overflow-y-auto border-border bg-cell p-4 text-sm sm:max-w-md">
            <DialogTitle className="text-lg leading-tight font-bold">{s.title}</DialogTitle>
            <ol className="grid list-decimal gap-3 pl-5 marker:font-bold">
              <li>{s.install}</li>
              <li>
                {s.subscribe}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="rounded-md border bg-muted px-2 py-1.5 text-[15px] font-bold tracking-wide select-all">{details.code}</code>
                  <Button onClick={() => { void navigator.clipboard?.writeText(details.code ?? '').then(() => setNote({ text: s.copied })); }}>{s.copy}</Button>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="size-28 flex-none overflow-hidden rounded-md bg-white" role="img" aria-label={s.qr} dangerouslySetInnerHTML={{ __html: renderSVG(`ntfy://ntfy.sh/${details.code}?display=Framecrew`, { border: 2 }) }} />
                  <Hint className="mt-0">{s.qr}</Hint>
                </div>
              </li>
              <li>
                {s.try}
                <div className="mt-2"><Button disabled={busy} onClick={() => run(source.test().then(({ problem }) => setNote(problem ? { text: s.problem[problem], error: true } : { text: s.sent })))}>{s.test}</Button></div>
                <Hint>{s.nothing} <a className="font-semibold text-foreground underline" href={`https://ntfy.sh/${details.code}`} target="_blank" rel="noreferrer">{s.look}</a> {s.compare}</Hint>
              </li>
            </ol>
            <p className="min-h-5 text-[13px]" role="status">{note && <span className={note.error ? 'text-primary' : 'text-pass'}>{note.text}</span>}</p>
            <fieldset className="grid gap-2 border-t pt-3" disabled={busy}>
              <legend className="float-left mb-1 font-bold">{s.when}</legend>
              <div className="clear-both flex flex-wrap gap-x-4 gap-y-2">
                {choices.map((minutes) => <label key={minutes} className="flex items-center gap-2"><Checkbox checked={details.reminders.includes(minutes)} onCheckedChange={(on) => pick(details.reminders, minutes, on === true)} />{s.early(minutes)}</label>)}
              </div>
              <label className="flex items-center gap-2"><Checkbox checked={details.approvals} onCheckedChange={(on) => change({ approvals: on === true })} />{s.approvals}</label>
            </fieldset>
            <Hint className="mt-0">{s.privacy}</Hint>
            <Actions className="mt-0"><Button onClick={() => { setDetails(null); setNote(null); }}>{s.close}</Button><Button disabled={busy} onClick={() => change({ on: false })}>{s.turnOff}</Button></Actions>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
