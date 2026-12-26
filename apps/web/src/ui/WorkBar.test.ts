import { beforeEach, describe, expect, it } from 'vitest';
import { setLang } from '../i18n/lang';
import { applyEvent, createOfficeState } from '../domain/officeState';
import type { TimedEvent } from '../domain/types';
import { rowTime, workRows } from './WorkBar';

const minute = 60_000;
const stages = [{ id: 'visuals', label: 'Görsel', kind: 'work' }, { id: 'edit', label: 'Kurgu', kind: 'work' }, { id: 'videoApproval', label: 'Video onayı', kind: 'approval' }];
const run = (...events: object[]) => ([{ type: 'job.started', kind: 'video', title: 'V', stages, at: 0 }, ...events] as TimedEvent[]).reduce(applyEvent, createOfficeState());
const visuals = { type: 'stage.entered', stageId: 'visuals', at: 1000 };
const director = { type: 'agent.started', agentId: 'visualDirector', task: 'Sahneleri çiz', at: 1000 };
const done = { type: 'render.progress', phase: 'done', percent: 100, draft: false, video: 'v', elapsedSeconds: 60, at: 5000 };
const card = { type: 'approval.requested', approval: { id: 'x', stageId: 'videoApproval', kind: 'video', title: 'Video hazır', body: '' }, at: 10_000 };

describe('work in hand', () => {
  beforeEach(() => setLang('tr'));

  it('names the agent at work and counts its files', () => {
    const { rows } = workRows(run(visuals, director), { visualDirector: { unit: 'visuals', done: 12, total: 40, endsAt: 1000 + 14 * minute } });
    expect(rows.map((row) => row.title)).toEqual(['Görsel yönetmen']);
    expect(rowTime(rows[0]!, 1000)).toEqual({ text: '12/40 görsel, yaklaşık 14 dk kaldı', percent: 30 });
    expect(rowTime(rows[0]!, 1000 + 20 * minute).text).toBe('12/40 görsel, beklenenden uzun sürüyor');
    const closed = workRows(run(visuals, director), { visualDirector: { endsAt: 5000 } }, true).rows[0]!;
    expect(rowTime(closed, 4000).text).toBe('1 dakikadan az kaldı');
    expect(rowTime(closed, 6000).text).toBe('sohbet kapalı, iş durmuş olabilir');
  });

  it('makes no guess without data', () => {
    const { rows } = workRows(run(visuals, director), { visualDirector: {} });
    expect(rowTime(rows[0]!, 1000 + 3 * minute)).toEqual({ text: '3 dk oldu, tahmin için veri yok', percent: null });
  });

  it('shows the stage when the main chat works alone, and says when the chat is closed', () => {
    expect(workRows(run(visuals), { 'stage:visuals': { endsAt: 5 * minute } }).rows[0]).toMatchObject({ title: 'Görsel', detail: 'Ana sohbet bu aşamayı yürütüyor' });
    expect(rowTime(workRows(run(visuals), {}, true).rows[0]!, 2000).text).toBe('Sohbet kapalı, iş bekliyor');
  });

  it('replaces a finished render with the card that waits', () => {
    const edit = { type: 'stage.entered', stageId: 'edit', at: 2000 };
    expect(workRows(run(edit, done))).toEqual({ rows: [], render: true });
    const waiting = workRows(run(edit, done, { type: 'stage.entered', stageId: 'videoApproval', at: 9000 }, card));
    expect(waiting.render).toBe(false);
    expect(waiting.rows[0]).toMatchObject({ title: 'Onayını bekliyor', detail: 'Video hazır' });
    expect(rowTime(waiting.rows[0]!, 10_000 + 5 * minute).text).toBe('5 dk önce soruldu');
  });

  it('shows the render once, not the editor beside it', () => {
    const { rows, render } = workRows(run({ type: 'agent.started', agentId: 'editor', task: 'Render', at: 1 }, { ...done, phase: 'frames', percent: 10 }));
    expect([rows.length, render]).toEqual([0, true]);
  });

  it('shows nothing once the job is finished', () => {
    expect(workRows(run(visuals, done, { type: 'job.finished', at: 9000 }))).toEqual({ rows: [], render: false });
  });
});
