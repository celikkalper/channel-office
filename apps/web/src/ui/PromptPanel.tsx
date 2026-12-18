import { useEffect, useRef, useState } from 'react';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { nameFromFile } from '../prompts/promptLibrary';
import type { PromptState, PromptStore } from '../prompts/promptStore';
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
    <section className="prompt-panel">
      <button type="button" className="back" onClick={onClose}>{s.backToOffice}</button>
      <h2>{s.masterPrompt}</h2>
      <p>{live ? s.promptPanelLive : s.promptPanelSample}</p>

      {!draft && (
        <>
          <ul className="prompt-list" role="radiogroup" aria-label={s.masterPrompt}>
            {state.items.map((item) => (
              <li key={item.id}>
                <label className="option">
                  <input type="radio" name="prompt" disabled={busy} checked={state.activeId === item.id} onChange={() => void run(() => store.activate(item.id))} />
                  <span><strong>{item.name}</strong>{`${s.words(item.words.toLocaleString(locale()))} · ${item.source === 'file' ? s.fromFile : s.typed}`}</span>
                </label>
              </li>
            ))}
            <li>
              <label className="option">
                <input type="radio" name="prompt" disabled={busy} checked={state.activeId === null} onChange={() => void run(() => store.activate(null))} />
                <span><strong>{s.noPrompt}</strong>{s.noPromptHelp}</span>
              </label>
            </li>
          </ul>
          <div className="actions">
            <button type="button" className="primary" disabled={busy} onClick={() => fileInput.current?.click()}>{s.addFromFile}</button>
            <button type="button" disabled={busy} onClick={() => setDraft({ id: null, name: '', text: '' })}>{s.write}</button>
            {active && <button type="button" disabled={busy} onClick={() => void edit()}>{s.edit}</button>}
            {active && <button type="button" disabled={busy} onClick={() => void run(async () => { await store.remove(active.id); return s.promptRemoved; })}>{s.remove}</button>}
            <input ref={fileInput} type="file" accept={acceptedPromptFiles} hidden onChange={(event) => void addFile(event.target.files?.[0])} />
          </div>
          <p className="hint">{s.promptFiles}</p>
          {message && <p className={message.error ? 'notice is-error' : 'notice'} role="status">{message.text}</p>}
          {active && (
            <>
              {live && <p className="hint">{s.promptSavedAt(`workspace/prompts/${active.id}.md`)}</p>}
              <pre className="prompt-preview" tabIndex={0} aria-label={s.promptPreview}>{active.preview}{active.words > 200 ? '\n…' : ''}</pre>
            </>
          )}
        </>
      )}

      {draft && (
        <form onSubmit={(event) => { event.preventDefault(); void saveDraft(); }}>
          <label htmlFor="prompt-name">{s.name}</label>
          <input id="prompt-name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder={s.promptNameExample} />
          <label htmlFor="master-prompt">{s.masterPrompt}</label>
          <textarea id="master-prompt" rows={14} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} placeholder={s.promptTextExample} />
          <div className="actions">
            <button type="submit" className="primary" disabled={busy || !draft.text.trim()}>{s.save}</button>
            <button type="button" onClick={() => setDraft(null)}>{s.cancel}</button>
          </div>
        </form>
      )}
    </section>
  );
}
