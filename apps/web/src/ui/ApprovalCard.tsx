import { useState, type ReactNode } from 'react';
import type { Approval, ApprovalDecision } from '../domain/types';
import { t } from '../i18n/strings';
import { mediaUrl } from '../live/liveConnection';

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
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (/^`.+`$/.test(part)) return <code key={index}>{part.slice(1, -1)}</code>;
    if (/^#{1,6} /.test(part)) return <strong key={index}>{part.replace(/^#+ /, '').replaceAll('**', '')}</strong>;
    return part;
  });
}

export function ApprovalCard({ approval, jobTitle, silent, onDecide }: ApprovalCardProps) {
  const [optionId, setOptionId] = useState(approval.options?.[0]?.id);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState('');
  const s = t();

  return (
    <section className="approval" aria-labelledby="approval-title">
      <h2 id="approval-title">{approval.title}</h2>
      {silent && <p className="notice silent" role="status">{s.chatSilent}</p>}
      {approval.kind === 'script' || approval.kind === 'report' || approval.kind === 'plan'
        ? <pre className="script" tabIndex={0}>{approval.kind === 'script' ? approval.body : formatted(approval.body)}</pre>
        : <p className="body">{formatted(approval.body)}</p>}

      {approval.options && (
        <fieldset>
          <legend className="visually-hidden">{s.ideas}</legend>
          {approval.options.map((option) => (
            <label key={option.id} className="option">
              <input type="radio" name="idea" checked={optionId === option.id} onChange={() => setOptionId(option.id)} />
              <span><strong>{option.title}</strong>{option.reason}</span>
            </label>
          ))}
        </fieldset>
      )}

      {approval.media?.length
        ? <MediaList files={approval.media} />
        : approval.kind === 'video' && <CoverPreview title={jobTitle} />}

      {returning ? (
        <form ref={(form) => form?.scrollIntoView({ block: 'nearest' })} onSubmit={(event) => { event.preventDefault(); onDecide({ approved: false, note }); }}>
          <label htmlFor="return-note">{s.whatChange}</label>
          <textarea id="return-note" rows={3} autoFocus value={note} onChange={(event) => setNote(event.target.value)} placeholder={s.changeExample} />
          <div className="actions">
            <button type="submit" className="primary">{s.sendWithNote}</button>
            <button type="button" onClick={() => setReturning(false)}>{s.cancel}</button>
          </div>
        </form>
      ) : (
        <div className="actions">
          <button type="button" className="primary" onClick={() => onDecide({ approved: true, optionId })}>{approval.kind === 'upload' && approval.options?.length ? s.approveChoice : (s.approveText[approval.kind] ?? s.approve)}</button>
          {approval.kind !== 'upload' && <button type="button" onClick={() => setReturning(true)}>{s.sendBack}</button>}
        </div>
      )}
    </section>
  );
}

function MediaList({ files }: { files: string[] }) {
  return (
    <div className="media">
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
    <figure className="cover">
      <svg viewBox="0 0 320 180" role="img" aria-label={`${t().coverDraft}: ${title}`}>
        <rect width="320" height="180" fill="#f0ab2e" />
        <circle cx="258" cy="96" r="92" fill="#ffd27a" />
        <g transform="translate(14 30)"><path d="M196 132c-14-2-20-22-12-36 10-20 40-34 72-34s58 14 64 32v42z" fill="#a9642f" />
        <path d="M204 126c-8-4-10-16-4-26 10-16 34-26 58-26s48 10 56 24v28z" fill="#d9924e" />
        {[222, 248, 274].map((x) => <path key={x} d={`M${x} 82q12 10 6 28`} fill="none" stroke="#f7d9a8" strokeWidth="6" strokeLinecap="round" />)}</g>
        <text x="18" y="66" fontSize="29" fontWeight="800" fill="#10282f">{words.slice(0, half).join(' ')}</text>
        <text x="18" y="100" fontSize="29" fontWeight="800" fill="#10282f">{words.slice(half).join(' ')}</text>
      </svg>
      <figcaption>{t().sampleCover}</figcaption>
    </figure>
  );
}
