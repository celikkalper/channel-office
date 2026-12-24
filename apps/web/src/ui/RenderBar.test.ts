import { describe, expect, it } from 'vitest';
import { setLang } from '../i18n/lang';
import { applyEvent, createOfficeState } from '../domain/officeState';
import { duration, renderLabel } from './RenderBar';

const frames = { phase: 'frames', percent: 60, draft: false, video: 'a', etaSeconds: 808, at: 1_000_000 } as const;

describe('render bar', () => {
  it('counts down between two reports', () => {
    setLang('tr');
    expect(renderLabel(frames, 1_000_000)).toBe('yaklaşık 13 dk 28 sn kaldı');
    expect(renderLabel(frames, 1_005_000)).toBe('yaklaşık 13 dk 23 sn kaldı');
    expect(renderLabel(frames, 9_000_000)).toBe('birazdan bitiyor…');
    expect(duration(8405)).toBe('2 sa 20 dk 5 sn');
  });

  it('keeps the time of the report and drops a failed render when the job goes on', () => {
    let state = applyEvent(createOfficeState(), { type: 'render.progress', ...frames });
    expect(state.render?.at).toBe(1_000_000);
    state = applyEvent(state, { type: 'stage.entered', stageId: 'quality', at: 2 });
    expect(state.render?.phase).toBe('frames');
    state = applyEvent(state, { type: 'render.progress', phase: 'failed', percent: 100, draft: false, video: 'a', message: 'EBUSY', at: 3 });
    expect(applyEvent(state, { type: 'stage.entered', stageId: 'package', at: 4 }).render).toBeNull();
  });

  it('takes a closed card off the screen', () => {
    const asked = applyEvent(createOfficeState(), { type: 'approval.requested', approval: { id: 'x', stageId: 's', kind: 'video', title: 'T', body: '' }, at: 1 });
    expect(applyEvent(asked, { type: 'approval.heard', approvalId: 'x', at: 2 }).approval).not.toBeNull();
    expect(applyEvent(asked, { type: 'approval.closed', approvalId: 'x', at: 2 }).approval).toBeNull();
  });
});
