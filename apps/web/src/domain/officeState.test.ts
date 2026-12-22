import { describe, expect, it } from 'vitest';
import { applyEvent, createOfficeState } from './officeState';

describe('officeState', () => {
  it('an agent that reports progress after an error is working again', () => {
    let state = createOfficeState();
    state = applyEvent(state, { type: 'agent.started', agentId: 'researcher', task: 'Research', at: 1 });
    state = applyEvent(state, { type: 'agent.failed', agentId: 'researcher', reason: 'error', text: 'oops', at: 2 });
    expect(state.agents.researcher.status).toBe('error');
    state = applyEvent(state, { type: 'agent.progressed', agentId: 'researcher', text: 'Reading a page', at: 3 });
    expect(state.agents.researcher.status).toBe('working');
  });
});

describe('render progress', () => {
  it('updates the bar without filling the activity log', () => {
    let state = createOfficeState();
    expect(state.render).toBeNull();
    state = applyEvent(state, { type: 'render.progress', phase: 'frames', percent: 40, draft: false, video: 'a', etaSeconds: 90, at: 1 });
    expect(state.render).toMatchObject({ percent: 40, etaSeconds: 90 });
    expect(state.log).toHaveLength(0);
    state = applyEvent(state, { type: 'render.progress', phase: 'done', percent: 100, draft: false, video: 'a', at: 2 });
    expect(state.render?.phase).toBe('done');
  });
});
