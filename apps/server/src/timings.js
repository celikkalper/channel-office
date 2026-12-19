// How long each stage and agent of a job took, worked out from the office event log.
// Approval stages are shown separately: time spent waiting for the user is not work time.

const seconds = (ms) => Math.max(0, Math.round(ms / 1000));

/** events: the job's events (each with `at`, ms). Returns { total, work, waiting, stages: [...], agents: [...] }. */
export function jobTimings(events, now = Date.now()) {
  const started = events.findLastIndex((event) => event.type === 'job.started');
  const job = started >= 0 ? events.slice(started) : events;
  if (!job.length) return null;
  const meta = job[0].type === 'job.started' ? job[0] : {};
  const labels = new Map((meta.stages ?? []).map((stage) => [stage.id, stage]));
  const end = job.find((event) => event.type === 'job.finished')?.at ?? now;

  const stages = [];
  const entered = job.filter((event) => event.type === 'stage.entered');
  entered.forEach((event, index) => {
    const until = entered[index + 1]?.at ?? end;
    const info = labels.get(event.stageId) ?? {};
    stages.push({ id: event.stageId, label: info.label ?? event.stageId, kind: info.kind ?? 'work', seconds: seconds(until - event.at) });
  });

  const open = new Map();
  const agents = new Map();
  for (const event of job) {
    if (event.type === 'agent.started') open.set(event.agentId, event.at);
    if ((event.type === 'agent.finished' || event.type === 'agent.failed') && open.has(event.agentId)) {
      const entry = agents.get(event.agentId) ?? { id: event.agentId, runs: 0, seconds: 0 };
      entry.runs += 1;
      entry.seconds += seconds(event.at - open.get(event.agentId));
      agents.set(event.agentId, entry);
      open.delete(event.agentId);
    }
  }
  const waiting = stages.filter((stage) => stage.kind === 'approval').reduce((sum, stage) => sum + stage.seconds, 0);
  const total = seconds(end - job[0].at);
  return {
    title: meta.title ?? null, total, waiting, work: Math.max(0, total - waiting),
    stages, agents: [...agents.values()].sort((a, b) => b.seconds - a.seconds),
  };
}

const clock = (value) => (value >= 3600 ? `${Math.floor(value / 3600)}h ${Math.floor((value % 3600) / 60)}m` : value >= 60 ? `${Math.floor(value / 60)}m ${value % 60}s` : `${value}s`);

/** A short text report, slowest work stages and agents first. */
export function timingsText(report) {
  if (!report) return '';
  const work = report.stages.filter((stage) => stage.kind !== 'approval').sort((a, b) => b.seconds - a.seconds);
  const lines = [`Total ${clock(report.total)} (work ${clock(report.work)}, waiting for approvals ${clock(report.waiting)})`];
  if (work.length) lines.push(`Slowest stages: ${work.slice(0, 4).map((stage) => `${stage.label} ${clock(stage.seconds)}`).join(', ')}`);
  if (report.agents.length) lines.push(`Agents: ${report.agents.slice(0, 5).map((agent) => `${agent.id} ${clock(agent.seconds)}${agent.runs > 1 ? ` (${agent.runs} runs)` : ''}`).join(', ')}`);
  return lines.join('\n');
}
