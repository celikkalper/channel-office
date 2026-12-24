import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { Approval, ApprovalDecision } from '../domain/types';
import { t } from '../i18n/strings';
import { mediaUrl } from '../live/liveConnection';
import { Actions, optionClass, Panel, scrollBox, Title } from './kit';

interface ApprovalCardProps {
  approval: Approval;
  jobTitle: string;
  /** The chat stopped waiting; the decision is kept until the user writes there. */
  silent?: boolean;
  onDecide: (decision: ApprovalDecision) => void;
}

/** The agents write Markdown; bold, code and headings are shown as such, line breaks are kept. */
export function formatted(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|^#{1,6} .+$)/m).map((part, index) => {
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={index} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>;
    if (/^`.+`$/.test(part)) return <code key={index} className="rounded bg-muted px-1 font-sans">{part.slice(1, -1)}</code>;
    if (/^#{1,6} /.test(part)) return <strong key={index} className="font-semibold text-foreground">{part.replace(/^#+ /, '').replaceAll('**', '')}</strong>;
    return part;
  });
}

export function ApprovalCard({ approval, jobTitle, silent, onDecide }: ApprovalCardProps) {
  const [optionId, setOptionId] = useState(approval.options?.[0]?.id);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState('');
  const s = t();

  return (
    <Panel className="border-t-4 border-t-primary bg-card [&+section]:border-t" aria-labelledby="approval-title">
      <Title id="approval-title">{approval.title}</Title>
      {silent && <p className="mt-2.5 rounded-lg bg-muted px-3 py-2 text-[13px]" role="status">{s.chatSilent}</p>}
      {approval.kind === 'script' || approval.kind === 'report' || approval.kind === 'plan'
        ? <pre className={cn(scrollBox, 'mt-3 max-h-[45vh] lg:max-h-85')} tabIndex={0}>{approval.kind === 'script' ? approval.body : formatted(approval.body)}</pre>
        : <p className="mt-2 text-sm wrap-anywhere whitespace-pre-wrap text-muted-foreground">{formatted(approval.body)}</p>}

      {approval.options && (
        <RadioGroup className="mt-3 gap-2" aria-label={s.ideas} value={optionId} onValueChange={setOptionId}>
          {approval.options.map((option) => (
            <label key={option.id} className={optionClass}>
              <RadioGroupItem value={option.id} />
              <span><strong>{option.title}</strong>{option.reason}</span>
            </label>
          ))}
        </RadioGroup>
      )}

      {approval.media?.length
        ? <MediaList files={approval.media} />
        : approval.kind === 'video' && <CoverPreview title={jobTitle} />}

      {returning ? (
        <form className="mt-3" ref={(form) => form?.scrollIntoView({ block: 'nearest' })} onSubmit={(event) => { event.preventDefault(); onDecide({ approved: false, note }); }}>
          <label htmlFor="return-note" className="text-sm font-semibold">{s.whatChange}</label>
          <Textarea id="return-note" className="mt-1.5" rows={3} autoFocus value={note} onChange={(event) => setNote(event.target.value)} placeholder={s.changeExample} />
          <Actions>
            <Button type="submit" variant="default">{s.sendWithNote}</Button>
            <Button onClick={() => setReturning(false)}>{s.cancel}</Button>
          </Actions>
        </form>
      ) : (
        <Actions>
          <Button variant="default" onClick={() => onDecide({ approved: true, optionId })}>{approval.kind === 'upload' && approval.options?.length ? s.approveChoice : (s.approveText[approval.kind] ?? s.approve)}</Button>
          {approval.kind !== 'upload' && <Button onClick={() => setReturning(true)}>{s.sendBack}</Button>}
        </Actions>
      )}
    </Panel>
  );
}

function MediaList({ files }: { files: string[] }) {
  return (
    <div className="mt-3 grid gap-3 [&_audio]:w-full [&_figcaption]:mt-1 [&_figcaption]:text-xs [&_figcaption]:wrap-anywhere [&_figcaption]:text-muted-foreground [&_img]:w-full [&_img]:rounded-lg [&_video]:w-full [&_video]:rounded-lg [&_video]:bg-black">
      {files.map((file) => {
        const name = file.split('/').pop() ?? file;
        const src = mediaUrl(file);
        if (/\.(mp4|webm|mov)$/i.test(file)) return <figure key={file}><video src={src} controls preload="metadata" /><figcaption>{name}</figcaption></figure>;
        if (/\.(mp3|wav|m4a)$/i.test(file)) return <figure key={file}><audio src={src} controls preload="metadata" /><figcaption>{name}</figcaption></figure>;
        return <figure key={file}><a href={src} target="_blank" rel="noreferrer"><img src={src} alt={name} loading="lazy" /></a><figcaption>{name}</figcaption></figure>;
      })}
    </div>
  );
}

function CoverPreview({ title }: { title: string }) {
  const words = title.split(' ');
  const half = Math.ceil(words.length / 2);
  return (
    <figure className="mt-3 max-w-[340px]">
      <svg className="w-full rounded-lg" viewBox="0 0 320 180" role="img" aria-label={`${t().coverDraft}: ${title}`}>
        <rect width="320" height="180" fill="#f0ab2e" />
        <circle cx="258" cy="96" r="92" fill="#ffd27a" />
        <g transform="translate(14 30)"><path d="M196 132c-14-2-20-22-12-36 10-20 40-34 72-34s58 14 64 32v42z" fill="#a9642f" />
        <path d="M204 126c-8-4-10-16-4-26 10-16 34-26 58-26s48 10 56 24v28z" fill="#d9924e" />
        {[222, 248, 274].map((x) => <path key={x} d={`M${x} 82q12 10 6 28`} fill="none" stroke="#f7d9a8" strokeWidth="6" strokeLinecap="round" />)}</g>
        <text x="18" y="66" fontSize="29" fontWeight="800" fill="#10282f">{words.slice(0, half).join(' ')}</text>
        <text x="18" y="100" fontSize="29" fontWeight="800" fill="#10282f">{words.slice(half).join(' ')}</text>
      </svg>
      <figcaption className="mt-1 text-xs text-muted-foreground">{t().sampleCover}</figcaption>
    </figure>
  );
}
