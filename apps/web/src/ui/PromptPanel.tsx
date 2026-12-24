import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { nameFromFile } from '../prompts/promptLibrary';
import type { PromptState, PromptStore } from '../prompts/promptStore';
import { Actions, Hint, Notice, optionClass, Panel, scrollBox, Title } from './kit';
import { acceptedPromptFiles, readPromptFile } from '../prompts/readPromptFile';

type Draft = { id: string | null; name: string; text: string };

/** The user's master prompts: add from a file or by typing, pick the one Claude should follow. */
export function PromptPanel({ store, live, onClose, onChange }: { store: PromptStore; live: boolean; onClose: () => void; onChange?: (state: PromptState) => void }) {
  const [state, setState] = useState<PromptState>({ items: [], activeId: null });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const s = t();
  const active = state.items.find((item) => item.id === state.activeId) ?? null;

  const refresh = async () => {
    const next = await store.load();
    setState(next);
    onChange?.(next);
  };

  useEffect(() => {
    refresh().catch(() => setMessage({ text: s.promptsUnavailable, error: true }));
  }, [store]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (work: () => Promise<string | void>) => {
    setBusy(true);
    try {
      const note = await work();
      await refresh();
      setMessage(note ? { text: note } : null);
    } catch (error) {
      setMessage({ text: error instanceof Error && error.message !== 'storage' ? error.message : s.storeFailed, error: true });
    } finally {
      setBusy(false);
    }
  };

  const addFile = (file: File | undefined) => run(async () => {
    if (!file) return;
    try {
      const text = await readPromptFile(file);
      if (!text) throw new Error(s.fileEmpty);
      const name = nameFromFile(file.name);
      const id = await store.save({ name, text, source: 'file' });
      await store.activate(id);
      return s.added(name);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  });

  const saveDraft = () => run(async () => {
    if (!draft?.text.trim()) return;
    const name = draft.name.trim() || s.masterPrompt;
    const id = await store.save({ id: draft.id, name, text: draft.text.trim(), source: 'typed' });
    if (!draft.id) await store.activate(id);
    setDraft(null);
    return draft.id ? s.changesSaved : s.saved(name);
  });

  const edit = () => run(async () => {
    if (!active) return;
    setDraft({ id: active.id, name: active.name, text: await store.read(active.id) });
  });

  return (
    <Panel>
      <Button className="mb-3" onClick={onClose}>{s.backToOffice}</Button>
      <Title>{s.masterPrompt}</Title>
      <Hint>{live ? s.promptPanelLive : s.promptPanelSample}</Hint>

      {!draft && (
        <>
          <RadioGroup className="mt-3 gap-2 wrap-anywhere" aria-label={s.masterPrompt} disabled={busy} value={state.activeId ?? 'none'} onValueChange={(id) => void run(() => store.activate(id === 'none' ? null : id))}>
            {state.items.map((item) => (
              <label key={item.id} className={optionClass}>
                  <RadioGroupItem value={item.id} />
                  <span><strong>{item.name}</strong>{`${s.words(item.words.toLocaleString(locale()))} · ${item.source === 'file' ? s.fromFile : s.typed}`}</span>
              </label>
            ))}
            <label className={optionClass}>
                <RadioGroupItem value="none" />
                <span><strong>{s.noPrompt}</strong>{s.noPromptHelp}</span>
            </label>
          </RadioGroup>
          <Actions>
            <Button variant="default" disabled={busy} onClick={() => fileInput.current?.click()}>{s.addFromFile}</Button>
            <Button disabled={busy} onClick={() => setDraft({ id: null, name: '', text: '' })}>{s.write}</Button>
            {active && <Button disabled={busy} onClick={() => void edit()}>{s.edit}</Button>}
            {active && <Button disabled={busy} onClick={() => void run(async () => { await store.remove(active.id); return s.promptRemoved; })}>{s.remove}</Button>}
            <input ref={fileInput} type="file" accept={acceptedPromptFiles} hidden onChange={(event) => void addFile(event.target.files?.[0])} />
          </Actions>
          <Hint>{s.promptFiles}</Hint>
          {message && <Notice error={message.error} role="status">{message.text}</Notice>}
          {active && (
            <>
              {live && <Hint>{s.promptSavedAt(`workspace/prompts/${active.id}.md`)}</Hint>}
              <pre className={cn(scrollBox, 'mt-3 max-h-44 text-[13px] text-muted-foreground')} tabIndex={0} aria-label={s.promptPreview}>{active.preview}{active.words > 200 ? '\n…' : ''}</pre>
            </>
          )}
        </>
      )}

      {draft && (
        <form className="mt-3 grid gap-1.5 text-sm [&_label]:font-semibold" onSubmit={(event) => { event.preventDefault(); void saveDraft(); }}>
          <label htmlFor="prompt-name">{s.name}</label>
          <Input id="prompt-name" className="mb-1.5" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder={s.promptNameExample} />
          <label htmlFor="master-prompt">{s.masterPrompt}</label>
          <Textarea id="master-prompt" className="max-h-[60vh]" rows={14} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} placeholder={s.promptTextExample} />
          <Actions>
            <Button type="submit" variant="default" disabled={busy || !draft.text.trim()}>{s.save}</Button>
            <Button onClick={() => setDraft(null)}>{s.cancel}</Button>
          </Actions>
        </form>
      )}
    </Panel>
  );
}
