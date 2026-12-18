import { useRef, useState } from 'react';
import type { JobKind } from '../domain/types';
import { describePrompt, loadPrompts, nameFromFile, storePrompts, type SavedPrompt } from '../prompts/promptLibrary';
import { t } from '../i18n/strings';
import { acceptedPromptFiles, readPromptFile } from '../prompts/readPromptFile';

export interface StartRequest { kind: JobKind; prompt: { name: string; text: string } | null }

type Draft = { id: string | null; name: string; text: string };

export function NewJob({ finished, onStart }: { finished: boolean; onStart: (request: StartRequest) => void }) {
  const [kind, setKind] = useState<JobKind>('video');
  const [prompts, setPrompts] = useState<SavedPrompt[]>(loadPrompts);
  const [selectedId, setSelectedId] = useState<string>(() => prompts[0]?.id ?? '');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const s = t();
  const selected = prompts.find((prompt) => prompt.id === selectedId) ?? null;

  const save = (next: SavedPrompt[], id: string, note: string) => {
    setPrompts(next);
    setSelectedId(id);
    const stored = storePrompts(next);
    setMessage(stored ? { text: note } : { text: t().storeFailed, error: true });
  };

  const addFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await readPromptFile(file);
      if (!text) throw new Error(s.fileEmpty);
      const prompt: SavedPrompt = { id: crypto.randomUUID(), name: nameFromFile(file.name), text, source: 'file', updatedAt: Date.now() };
      save([prompt, ...prompts], prompt.id, s.added(prompt.name));
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : s.fileUnreadable, error: true });
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const saveDraft = () => {
    if (!draft?.text.trim()) return;
    const name = draft.name.trim() || s.masterPrompt;
    if (draft.id) {
      save(prompts.map((prompt) => (prompt.id === draft.id ? { ...prompt, name, text: draft.text.trim(), updatedAt: Date.now() } : prompt)), draft.id, s.changesSaved);
    } else {
      const prompt: SavedPrompt = { id: crypto.randomUUID(), name, text: draft.text.trim(), source: 'typed', updatedAt: Date.now() };
      save([prompt, ...prompts], prompt.id, s.saved(name));
    }
    setDraft(null);
  };

  const remove = (id: string) => {
    const next = prompts.filter((prompt) => prompt.id !== id);
    save(next, next[0]?.id ?? '', s.promptRemoved);
  };

  return (
    <section className="new-job">
      <h2>{finished ? s.jobDone : s.sampleReady}</h2>
      <div className="tabs" role="tablist" aria-label={s.jobKind}>
        <button type="button" role="tab" aria-selected={kind === 'video'} onClick={() => setKind('video')}>{s.newVideo}</button>
        <button type="button" role="tab" aria-selected={kind === 'channelAnalysis'} onClick={() => setKind('channelAnalysis')}>{s.channelAnalysis}</button>
      </div>

      {kind === 'video' && (
        <>
          <p>{s.sampleVideoHelp}</p>
          <button type="button" className="primary start" onClick={() => onStart({ kind: 'video', prompt: null })}>{s.startSampleVideo}</button>
        </>
      )}

      {kind === 'channelAnalysis' && !draft && (
        <>
          <h3 id="prompt-heading">{s.masterPrompt}</h3>
          <p className="hint">{s.promptHelp}</p>
          <ul className="prompt-list" role="radiogroup" aria-labelledby="prompt-heading">
            {prompts.map((prompt) => (
              <li key={prompt.id}>
                <label className="option">
                  <input type="radio" name="prompt" checked={selectedId === prompt.id} onChange={() => setSelectedId(prompt.id)} />
                  <span><strong>{prompt.name}</strong>{describePrompt(prompt)}</span>
                </label>
              </li>
            ))}
            <li>
              <label className="option">
                <input type="radio" name="prompt" checked={selectedId === ''} onChange={() => setSelectedId('')} />
                <span><strong>{s.noPrompt}</strong>{s.noPromptHelp}</span>
              </label>
            </li>
          </ul>
          <div className="actions">
            <button type="button" onClick={() => fileInput.current?.click()}>{s.addFromFile}</button>
            <button type="button" onClick={() => setDraft({ id: null, name: '', text: '' })}>{s.write}</button>
            {selected && <button type="button" onClick={() => setDraft({ id: selected.id, name: selected.name, text: selected.text })}>{s.edit}</button>}
            {selected && <button type="button" onClick={() => remove(selected.id)}>{s.remove}</button>}
            <input ref={fileInput} type="file" accept={acceptedPromptFiles} hidden onChange={(event) => void addFile(event.target.files?.[0])} />
          </div>
          {message && <p className={message.error ? 'notice is-error' : 'notice'} role="status">{message.text}</p>}
          {selected && <pre className="prompt-preview" tabIndex={0} aria-label={s.promptPreview}>{selected.text.slice(0, 1200)}{selected.text.length > 1200 ? '\n…' : ''}</pre>}
          <button type="button" className="primary start" onClick={() => onStart({ kind: 'channelAnalysis', prompt: selected && { name: selected.name, text: selected.text } })}>
            {s.startAnalysis}
          </button>
        </>
      )}

      {kind === 'channelAnalysis' && draft && (
        <form onSubmit={(event) => { event.preventDefault(); saveDraft(); }}>
          <label htmlFor="prompt-name">{s.name}</label>
          <input id="prompt-name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder={s.promptNameExample} />
          <label htmlFor="master-prompt">{s.masterPrompt}</label>
          <textarea id="master-prompt" rows={10} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })}
            placeholder={s.promptTextExample} />
          <div className="actions">
            <button type="submit" className="primary" disabled={!draft.text.trim()}>{s.save}</button>
            <button type="button" onClick={() => setDraft(null)}>{s.cancel}</button>
          </div>
        </form>
      )}
    </section>
  );
}
