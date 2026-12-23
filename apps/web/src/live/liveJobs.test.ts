import { describe, expect, it } from 'vitest';
import { applyLive, channelTabs, createLiveOffice, generalTab, onScreen, type Channel, type JobInfo, type LiveMessage } from './liveJobs';

const info = (id: string, channel: string | null): JobInfo => ({ id, platform: 'claude', clientName: null, folder: null, channel, startedAt: 1, connected: true });
const channel = (slug: string): Channel => ({ slug, name: slug.toUpperCase(), logo: null, connected: false, videoCount: 0, videos: [] });
const event = (jobId: string, value: object): LiveMessage => ({ type: 'event', jobId, event: { at: 1, ...value } } as LiveMessage);
const started = (id: string) => event(id, { type: 'job.started', kind: 'video', title: id, stages: [] });
const asked = (id: string) => event(id, { type: 'approval.requested', approval: { id: `ask-${id}`, stageId: 's', kind: 'plan', title: id, body: '' } });
const run = (...messages: LiveMessage[]) => messages.reduce(applyLive, createLiveOffice());
const place: LiveMessage = { type: 'office', platform: 'antigravity', channels: [channel('bread'), channel('trains')] };
const nothing = { channel: null, job: null };

describe('channel tabs', () => {
  it('shows every channel of the folder, also without a job', () => {
    expect(channelTabs(run(place)).map((tab) => tab.key)).toEqual(['bread', 'trains']);
    expect(channelTabs(run()).map((tab) => tab.key)).toEqual([generalTab]);
    const { tab, job, office } = onScreen(run(place), { channel: 'trains', job: null });
    expect([tab.key, job, office.jobTitle]).toEqual(['trains', null, null]);
  });

  it('keeps the jobs of two channels apart and opens the one that waits', () => {
    const state = run(place, { type: 'job', job: info('a', 'bread') }, started('a'), asked('a'), { type: 'job', job: info('b', 'trains') }, started('b'));
    expect(channelTabs(state).map((tab) => [tab.key, tab.waiting, tab.running])).toEqual([['bread', 1, true], ['trains', 0, true]]);
    expect(onScreen(state, nothing).job?.info.id).toBe('a');
    expect(onScreen(state, { channel: 'trains', job: null }).office.jobTitle).toBe('b');
  });

  it('follows a new channel job from the general tab to its channel', () => {
    const before = run(place, { type: 'job', job: info('n', null) }, started('n'));
    expect(onScreen(before, nothing).tab.key).toBe(generalTab);
    expect(onScreen(applyLive(before, { type: 'job', job: info('n', 'trains') }), { channel: generalTab, job: 'n' }).tab.key).toBe('trains');
  });

  it('moves on from a finished job to a running one of the same channel, and shows a question outside any job', () => {
    const state = run(place, { type: 'job', job: info('a', 'bread') }, started('a'), event('a', { type: 'job.finished' }), { type: 'job', job: info('b', 'bread') }, started('b'));
    expect(onScreen(state, { channel: 'bread', job: 'a' }).job?.info.id).toBe('b');
    const lobby = applyLive(state, asked('lobby'));
    expect(onScreen(lobby, nothing).office.approval?.id).toBe('ask-lobby');
  });
});
