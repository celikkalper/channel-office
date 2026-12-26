import { agents } from './catalog';
import type { AgentId, AgentStatus, Approval, JobKind, RenderPhase, StageInfo, TimedEvent } from './types';

export interface AgentRun {
  task: string;
  startedAt: number;
  notes: string[];
  output?: string;
  verdict?: 'pass' | 'fix';
}

export interface AgentState {
  status: AgentStatus;
  runs: AgentRun[];
}

export interface RenderState {
  phase: RenderPhase;
  /** When this was reported; the time left counts down from here. */
  at: number;
  message?: string;
  percent: number;
  draft: boolean;
  video: string;
  etaSeconds?: number;
  elapsedSeconds?: number;
}

export interface OfficeState {
  render: RenderState | null;
  jobKind: JobKind | string | null;
  jobTitle: string | null;
  masterPrompt: string | null;
  promptName: string | null;
  stages: StageInfo[];
  jobFinished: boolean;
  stageId: string | null;
  /** When the stage was entered and when the open card was asked. */
  stageAt: number;
  approvalAt: number;
  completedStageIds: string[];
  agents: Record<AgentId, AgentState>;
  approval: Approval | null;
  log: TimedEvent[];
}

export function createOfficeState(): OfficeState {
  return {
    render: null,
    jobKind: null,
    jobTitle: null,
    masterPrompt: null,
    promptName: null,
    stages: [],
    jobFinished: false,
    stageId: null,
    stageAt: 0,
    approvalAt: 0,
    completedStageIds: [],
    agents: Object.fromEntries(agents.map((agent) => [agent.id, { status: 'idle', runs: [] }])) as unknown as Record<AgentId, AgentState>,
    approval: null,
    log: [],
  };
}

function updateAgent(state: OfficeState, id: AgentId, change: (agent: AgentState) => AgentState): OfficeState {
  return { ...state, agents: { ...state.agents, [id]: change(state.agents[id]) } };
}

function updateLastRun(agent: AgentState, change: (run: AgentRun) => AgentRun): AgentState {
  return { ...agent, runs: agent.runs.map((run, index) => (index === agent.runs.length - 1 ? change(run) : run)) };
}

export function applyEvent(state: OfficeState, event: TimedEvent): OfficeState {
  // Progress ticks update the bar only; they don't belong in the activity log.
  const next: OfficeState = event.type === 'render.progress' || event.type === 'approval.heard' ? state : { ...state, log: [...state.log, event].slice(-200) };
  const stageOrder = state.stages.map((stage) => stage.id);

  switch (event.type) {
    case 'job.started':
      return { ...createOfficeState(), jobKind: event.kind, jobTitle: event.title, masterPrompt: event.masterPrompt?.trim() || null, promptName: event.promptName ?? null, stages: event.stages, log: next.log };
    case 'job.renamed':
      return { ...next, jobTitle: event.title };
    case 'job.finished':
      return { ...next, jobFinished: true, stageId: null, completedStageIds: [...stageOrder] };
    case 'stage.entered':
      // The job goes on, so a failed render is behind it.
      return { ...next, render: state.render && ['failed', 'stopped'].includes(state.render.phase) ? null : state.render, stageId: event.stageId, stageAt: state.stageId === event.stageId ? state.stageAt : event.at, completedStageIds: stageOrder.slice(0, stageOrder.indexOf(event.stageId)) };
    case 'agent.started':
      return updateAgent(next, event.agentId, (agent) => ({
        status: 'working',
        runs: [...agent.runs, { task: event.task, startedAt: event.at, notes: [] }],
      }));
    case 'agent.progressed':
      // Any progress means the agent is at work, even after an earlier error or limit.
      return updateAgent(next, event.agentId, (agent) => ({ ...updateLastRun(agent, (run) => ({ ...run, notes: [...run.notes, event.text] })), status: 'working' }));
    case 'agent.finished':
      return updateAgent(next, event.agentId, (agent) => ({
        ...updateLastRun(agent, (run) => ({ ...run, output: event.output, verdict: event.verdict })),
        status: 'idle',
      }));
    case 'agent.failed':
      return updateAgent(next, event.agentId, (agent) => ({
        ...updateLastRun(agent, (run) => ({ ...run, notes: [...run.notes, event.text] })),
        status: event.reason,
      }));
    case 'approval.requested':
      return { ...next, approval: event.approval, approvalAt: event.at };
    case 'version.restored':
      return next;
    case 'render.progress': {
      const { type: _type, ...render } = event;
      return { ...state, render };
    }
    case 'approval.decided':
    case 'approval.closed':
      return state.approval?.id === event.approvalId ? { ...next, approval: null } : next;
    default: return next;
  }
}
