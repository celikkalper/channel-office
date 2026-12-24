import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { TabsContent } from '@/components/ui/tabs';
import type { JobKind } from '../domain/types';
import { t } from '../i18n/strings';
import { Hint, Panel, Tabbed, Title } from './kit';
import { localPromptStore, type PromptState } from '../prompts/promptStore';

export interface StartRequest { kind: JobKind; prompt: { name: string; text: string } | null }

/** Shows which master prompt will be used, with a button that opens the prompt panel. */
export function PromptSummary({ state, onOpen }: { state: PromptState; onOpen: () => void }) {
  const s = t();
  const active = state.items.find((item) => item.id === state.activeId);
  return (
    <div className="my-3 flex items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2">
      <span className="grid">
        <small className="text-xs text-muted-foreground">{s.masterPrompt}</small>
        <strong className="text-sm font-semibold wrap-anywhere">{active?.name ?? s.noPromptChosen}</strong>
      </span>
      <Button className="flex-none" onClick={onOpen}>{active ? s.change : s.addPrompt}</Button>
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
    <Panel>
      <Title className="mb-3">{finished ? s.jobDone : s.sampleReady}</Title>
      <Tabbed label={s.jobKind} value={kind} onChange={setKind} options={[['video', s.newVideo], ['channelAnalysis', s.channelAnalysis]] as const}>
        <TabsContent value="video">
          <Hint>{s.sampleVideoHelp}</Hint>
          <Button variant="default" className="mt-3 max-lg:w-full" onClick={() => onStart({ kind: 'video', prompt: null })}>{s.startSampleVideo}</Button>
        </TabsContent>
        <TabsContent value="channelAnalysis">
          <PromptSummary state={prompts} onOpen={onOpenPrompts} />
          <Button variant="default" className="mt-3 max-lg:w-full" onClick={() => void startAnalysis()}>{s.startAnalysis}</Button>
        </TabsContent>
      </Tabbed>
    </Panel>
  );
}
