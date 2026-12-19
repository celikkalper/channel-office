import test from 'node:test';
import assert from 'node:assert/strict';
import { jobTimings, timingsText } from '../src/timings.js';

const events = [
  { type: 'job.started', at: 0, title: 'Video', stages: [{ id: 'script', label: 'Script', kind: 'work' }, { id: 'scriptApproval', label: 'Script approval', kind: 'approval' }, { id: 'edit', label: 'Edit', kind: 'work' }] },
  { type: 'stage.entered', stageId: 'script', at: 1000 },
  { type: 'agent.started', agentId: 'scriptwriter', at: 2000 },
  { type: 'agent.finished', agentId: 'scriptwriter', at: 122000 },
  { type: 'stage.entered', stageId: 'scriptApproval', at: 125000 },
  { type: 'stage.entered', stageId: 'edit', at: 725000 },
  { type: 'agent.started', agentId: 'editor', at: 726000 },
  { type: 'agent.finished', agentId: 'editor', at: 906000 },
  { type: 'job.finished', at: 910000 },
];

test('stage and agent times come from the event log, approvals counted as waiting', () => {
  const report = jobTimings(events);
  assert.equal(report.total, 910);
  assert.equal(report.waiting, 600);
  assert.equal(report.work, 310);
  assert.deepEqual(report.stages.map((stage) => [stage.id, stage.seconds]), [['script', 124], ['scriptApproval', 600], ['edit', 185]]);
  assert.deepEqual(report.agents[0], { id: 'editor', runs: 1, seconds: 180 });
  assert.match(timingsText(report), /Slowest stages: Edit 3m 5s, Script 2m 4s/);
});

test('only the last job is measured', () => {
  const report = jobTimings([{ type: 'job.started', at: 0, stages: [] }, { type: 'job.finished', at: 5000 }, ...events.map((event) => ({ ...event, at: event.at + 10000 }))]);
  assert.equal(report.total, 910);
});
