export type DepartmentId = 'strategy' | 'content' | 'production' | 'design' | 'social' | 'publishing' | 'analysis';

export type AgentId =
  | 'nicheResearcher' | 'trendAnalyst' | 'planner'
  | 'researcher' | 'scriptwriter' | 'factChecker'
  | 'visualDirector' | 'voiceArtist' | 'soundDesigner' | 'editor'
  | 'coverDesigner'
  | 'instagramStrategist' | 'postDesigner' | 'copywriter'
  | 'seoSpecialist' | 'publishPlanner' | 'commentAssistant'
  | 'statsAnalyst' | 'qualityChecker';

export type AgentStatus = 'idle' | 'working' | 'waiting' | 'error' | 'limit';
export type Verdict = 'pass' | 'fix';

export interface Department {
  id: DepartmentId;
  name: string;
  purpose: string;
  color: string;
}

export interface Agent {
  id: AgentId;
  departmentId: DepartmentId;
  name: string;
  delivers: string;
  tools: string[];
}

export type ApprovalKind = 'idea' | 'script' | 'video' | 'upload' | 'report' | 'plan';

export type JobKind = 'video' | 'channelAnalysis';

export interface StageInfo {
  id: string;
  label: string;
  kind: 'work' | 'approval';
}

export interface ApprovalOption {
  id: string;
  title: string;
  reason: string;
}

export interface Approval {
  id: string;
  stageId: string;
  kind: ApprovalKind;
  title: string;
  body: string;
  options?: ApprovalOption[];
  /** Media paths relative to the channels folder: finished video, thumbnails. */
  media?: string[];
}

export interface ApprovalDecision {
  approved: boolean;
  optionId?: string;
  note?: string;
}

export type RenderPhase = 'waiting' | 'bundle' | 'frames' | 'finishing' | 'done' | 'failed' | 'stopped';

/** The office screen changes only through these events; in live mode they come from Claude Code hooks. */
export type OfficeEvent =
  | { type: 'job.started'; kind: JobKind | string; title: string; stages: StageInfo[]; masterPrompt?: string; promptName?: string }
  | { type: 'job.renamed'; title: string; folder?: string }
  | { type: 'job.finished' }
  | { type: 'stage.entered'; stageId: string; folder?: string }
  | { type: 'version.restored'; label: string; pointAt: number }
  | { type: 'agent.started'; agentId: AgentId; task: string }
  | { type: 'agent.progressed'; agentId: AgentId; text: string }
  | { type: 'agent.finished'; agentId: AgentId; output: string; verdict?: Verdict }
  | { type: 'agent.failed'; agentId: AgentId; reason: 'error' | 'limit'; text: string }
  | { type: 'approval.requested'; approval: Approval }
  | { type: 'approval.decided'; approvalId: string; decision: ApprovalDecision; heard?: boolean }
  | { type: 'approval.heard' | 'approval.closed'; approvalId: string }
  | { type: 'render.progress'; phase: RenderPhase; message?: string; percent: number; draft: boolean; video: string; etaSeconds?: number; elapsedSeconds?: number };

export type TimedEvent = OfficeEvent & { at: number };
