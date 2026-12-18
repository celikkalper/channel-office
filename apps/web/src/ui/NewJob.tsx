import { useEffect, useState } from 'react';
import type { JobKind } from '../domain/types';
import { t } from '../i18n/strings';
import { localPromptStore, type PromptState } from '../prompts/promptStore';

export interface StartRequest { kind: JobKind; prompt: { name: string; text: string } | null }

/** Shows which master prompt will be used, with a button that opens the prompt panel. */
export function PromptSummary({ state, onOpen }: { state: PromptState; onOpen: () => void }) {
  const s = t();
  const active = state.items.find((item) => item.id === state.activeId);
  return (
    <div className="prompt-summary">
      <span>
        <small>{s.masterPrompt}</small>
        <strong>{active?.name ?? s.noPromptChosen}</strong>
      </span>
      <button type="button" onClick={onOpen}>{active ? s.change : s.addPrompt}</button>
    </div>
  );
}

export function NewJob({ finished, prompts, onStart, onOpenPrompts }: {
  finished: boolean; prompts: PromptState; onStart: (request: StartRequest) => void; onOpenPrompts: () => void;
}) {
  const [kind, setKind] = useState<JobKind>('video');
  const s = t();
  const active = prompts.items.find((item) => item.id === prompts.activeId) ?? null;
  useEffect(() => { if (prompts.activeId) setKind('channelAnalysis'); }, [prompts.activeId]);

  const startAnalysis = async () => {
    const text = active ? await localPromptStore.read(active.id) : '';
    onStart({ kind: 'channelAnalysis', prompt: active && text ? { name: active.name, text } : null });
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

      {kind === 'channelAnalysis' && (
        <>
          <PromptSummary state={prompts} onOpen={onOpenPrompts} />
          <button type="button" className="primary start" onClick={() => void startAnalysis()}>{s.startAnalysis}</button>
        </>
      )}
    </section>
  );
}
