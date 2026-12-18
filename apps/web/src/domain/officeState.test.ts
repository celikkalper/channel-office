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
