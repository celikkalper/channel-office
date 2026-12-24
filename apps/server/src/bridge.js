#!/usr/bin/env node
/**
 * MCP server (stdio) Claude Code uses to talk to the office. It reaches the office server over HTTP.
 * Long waits are sliced: if no decision arrives in 45 seconds the tool returns WAITING and Claude asks again.
 */
import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { agentIdByName, agentIds } from './agentNames.js';
import { serverUrl } from './config.js';
import { platformIds, platformNames } from './platforms.js';

const waitSlice = Number(process.env.OFFICE_WAIT_MS ?? 45_000);
/** This process serves one chat (or one tool window); the office keeps its jobs apart by this id. */
const clientId = randomUUID();
/** Which tool started this bridge: the setup names it, otherwise it is read from the MCP introduction. */
function identity() {
  const name = server.server.getClientVersion()?.name ?? '';
  const platform = platformIds.includes(process.env.OFFICE_PLATFORM) ? process.env.OFFICE_PLATFORM : ['antigravity', 'gemini', 'codex', 'claude'].find((id) => name.toLowerCase().includes(id)) ?? '';
  return { id: clientId, platform, name: name.replace(/[^\x20-\x7e]/g, '').slice(0, 60) };
}
const hello = (leaving = false) => fetch(`${serverUrl()}/clients`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...identity(), leaving }), signal: AbortSignal.timeout(1500),
}).catch(() => {});

const offline = 'The office server is not running. Ask the user to open the office (start-office.cmd on Windows, npm run office elsewhere); if it does not open, ask for the approval in the chat and carry on.';

async function call(path, body, method = 'POST', signal) {
  const { platform, name } = identity();
  const response = await fetch(`${serverUrl()}${path}`, {
    method, headers: { 'content-type': 'application/json', 'x-office-client': clientId, 'x-office-platform': platform, 'x-office-name': name }, ...(body ? { body: JSON.stringify(body) } : {}), signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `Office server returned ${response.status}`);
  return data;
}

const reply = (text) => ({ content: [{ type: 'text', text }] });

/** What the user decided on the screen while this chat was not asking goes along with the next answer, whatever tool that is. */
async function decidedMeanwhile(job) {
  const { items = [] } = await call(`/approvals/unheard${query({ jobId: job })}`, null, 'GET').catch(() => ({}));
  return items.map((item) => `\n\nDECIDED ON THE OFFICE SCREEN MEANWHILE ("${item.approval.title}"):\n${describeDecision(item)}`).join('');
}

async function guarded(action, job) {
  try {
    const text = await action();
    return reply(text + await decidedMeanwhile(job));
  } catch (error) {
    const unreachable = error?.cause?.code === 'ECONNREFUSED' || /fetch failed/i.test(error?.message ?? '');
    return { ...reply(unreachable ? offline : `Office error: ${error.message}`), isError: true };
  }
}

function describeDecision(result) {
  if (result.status === 'unknown') return 'This approval was not found. Ask again with office_request_approval.';
  if (result.status === 'closed') return 'The user took this job off the office screen. Stop, and ask in the chat whether to go on with it.';
  if (result.status === 'movedOn') return 'This card was closed because the job went on without it. If the user decided in the chat, use that decision; otherwise ask again with office_request_approval.';
  if (result.status === 'waiting') {
    return `WAITING: the user has not decided yet (approval id: ${result.approval.id}). Do no work; ask again with office_wait_approval, as often as needed. `
      + 'If you have to end your turn before the decision, first tell the user: decide on the office screen, then write "continue" here. When they do, call office_wait_approval before anything else.';
  }
  const { approved, optionId, note } = result.decision;
  const option = result.approval.options?.find((item) => item.id === optionId);
  return [
    approved ? 'DECISION: APPROVED.' : 'DECISION: SENT BACK.',
    option ? `Chosen option: ${option.title} (${option.id})` : null,
    note ? `User's note: ${note}` : approved ? null : 'No note was written; ask the user in the chat what should change.',
  ].filter(Boolean).join('\n');
}

const jobId = z.string().optional().describe('The jobId office_start_job returned. Always pass it: several jobs may be running.');
const query = (params) => { const text = new URLSearchParams(Object.entries(params).filter(([, value]) => value)).toString(); return text ? `?${text}` : ''; };

/** Tells the agent about work going on next to its own. */
function neighbours(others) {
  if (!others?.length) return '';
  const lines = others.map((job) => `- "${job.title}" (${platformNames[job.platform] ?? 'another chat'}${job.folder ? `, ${job.folder}` : ''})${job.sameFolder ? ' SAME FOLDER' : job.sameChannel ? ' same channel' : ''}`);
  const same = others.some((job) => job.sameFolder)
    ? 'Another job works in the SAME folder: stop and ask the user which one should go on, or the two will overwrite each other.'
    : others.some((job) => job.sameChannel) ? 'Same channel: before changing plan.md, variety.md, memory.md, lessons.md or schedule.json read the file again and change only your own lines; pick a different idea and publish slot.' : '';
  return `\nOther jobs running now:\n${lines.join('\n')}${same ? `\n${same}` : ''}`;
}

const stageSchema = z.object({
  id: z.string().describe('Short English id, e.g. "research"'),
  label: z.string().describe('Name shown on screen, in the office language (workspace/office.config.json), e.g. "Research"'),
  kind: z.enum(['work', 'approval']),
});

const server = new McpServer({ name: 'office', version: '1.1.0' });

server.registerTool('office_start_job', {
  description: 'Starts a new job on the office screen and shows its stages. Call once at the start of every job.',
  inputSchema: {
    kind: z.string().describe('Job type: script, video, channelAnalysis or another short name'),
    title: z.string().describe('Job title in the office language, e.g. "Script: Why does bread go stale?"'),
    stages: z.array(stageSchema).min(1).max(40),
    promptName: z.string().optional().describe('Name of the master prompt file used, if any'),
    folder: z.string().optional().describe('The job\'s folder under workspace/channels (channel or video folder). Restore points are saved for it at every stage.'),
  },
}, (input) => guarded(async () => {
  const result = await call('/jobs/start', input);
  return `Job started in the office. jobId: ${result.jobId} (pass it to every office tool of this job).${neighbours(result.others)}`;
}));

server.registerTool('office_enter_stage', {
  description: 'Tells the office which stage the job moved to. Call when entering every stage, before the stage\'s work starts: '
    + 'the office saves a restore point of the job folder first.',
  inputSchema: { jobId, stageId: z.string(), folder: z.string().optional().describe('Set or change the job folder, e.g. once the video folder exists') },
}, ({ jobId, stageId, folder }) => guarded(async () => {
  const result = await call('/jobs/stage', { jobId, stageId, folder });
  return `Stage: ${stageId}${result.restorePoint ? ` (restore point ${result.restorePoint})` : ' (no job folder yet, so no restore point)'}${neighbours(result.others)}`;
}, jobId));

server.registerTool('office_rename_job', {
  description: 'Renames the job, e.g. after the topic is chosen.',
  inputSchema: { jobId, title: z.string(), folder: z.string().optional().describe('The job folder, if it was just created') },
}, ({ jobId, title, folder }) => guarded(async () => { const result = await call('/jobs/rename', { jobId, title, folder }); return `Job renamed.${neighbours(result.others)}`; }, jobId));

server.registerTool('office_agent_settings', {
  description: 'The user\'s settings for each agent (set on the office screen): enabled, model and standing notes. Call it once at the start of a job '
    + 'and again if the user says they changed something. Use it when briefing agents (see CLAUDE.md).',
  inputSchema: {},
}, () => guarded(async () => {
  const settings = await call('/agents/settings', null, 'GET');
  const names = Object.fromEntries(Object.entries(agentIdByName).map(([name, id]) => [id, name]));
  return Object.entries(settings).map(([id, value]) => `${names[id] ?? id}: ${value.enabled ? 'on' : 'OFF (do not use; tell the user)'} · model ${value.model}${value.notes ? ` · notes: ${value.notes.replace(/\s+/g, ' ')}` : ''}`).join('\n');
}));

server.registerTool('office_list_versions', {
  description: 'Lists the restore points of the current job folder (or the given one), newest first.',
  inputSchema: { jobId, folder: z.string().optional() },
}, ({ jobId, folder }) => guarded(async () => {
  const { items } = await call(`/versions${query({ folder, jobId })}`, null, 'GET');
  if (!items.length) return 'No restore points yet.';
  return items.map((item) => `${item.id} · ${new Date(item.at).toISOString()} · ${item.reason === 'beforeRestore' ? 'before a restore' : `before ${item.label || item.stageId || 'manual'}`} · ${item.fileCount} files`).join('\n');
}));

server.registerTool('office_restore_version', {
  description: 'Returns the job folder to a restore point. Only when the user asked for it. The current state is saved first, '
    + 'and files that did not exist at that point are moved to workspace/.versions/moved-aside, not deleted.',
  inputSchema: { id: z.string() },
}, ({ id }) => guarded(async () => {
  const result = await call(`/versions/${encodeURIComponent(id)}/restore`, {});
  return `Restored. The previous state was saved as ${result.backup}.`;
}));

server.registerTool('office_note', {
  description: 'Writes a short progress note on an agent\'s desk.',
  inputSchema: { jobId, agentId: z.enum([...agentIds]), text: z.string().max(280) },
}, (input) => guarded(async () => { await call('/notes', input); return 'Note written.'; }, input.jobId));

server.registerTool('office_agent_status', {
  description: 'Shows on the office screen that an agent started or finished. Claude Code and Gemini CLI report this by themselves; '
    + 'in Antigravity (and wherever the screen does not show an agent working) call it when you start an agent and when its report comes back. '
    + 'For a checking agent put its report in `report`, so the PASS/FIX verdict shows.',
  inputSchema: {
    jobId,
    agent: z.string().describe('The agent file name, e.g. scriptwriter or fact-checker'),
    state: z.enum(['started', 'finished']),
    task: z.string().max(400).optional().describe('What it was asked to do (started)'),
    report: z.string().max(4000).optional().describe('Its final report (finished)'),
  },
}, ({ jobId, agent, state, task, report }) => guarded(async () => {
  await call('/hooks', state === 'started'
    ? { jobId, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: agent, description: task ?? '' } }
    : { jobId, hook_event_name: 'SubagentStop', agent_type: agent, last_assistant_message: report ?? '' });
  return 'Shown on the office screen.';
}, jobId));

server.registerTool('office_request_approval', {
  description: 'Asks the user for approval in the Founder\'s Room on the office screen and waits for the decision. Do not continue before a decision. '
    + 'If it returns WAITING, ask again with office_wait_approval; if the user decides in the chat instead, use that decision AND close the card with office_resolve_approval.',
  inputSchema: {
    jobId,
    stageId: z.string(),
    kind: z.enum(['idea', 'script', 'video', 'upload', 'report', 'plan']).describe('Card type; script, report and plan show the text in a scrolling box'),
    title: z.string().describe('The question, in the office language, e.g. "Is the script on track?"'),
    body: z.string().describe('Text the user reads: the full script, the report or an explanation'),
    options: z.array(z.object({ id: z.string(), title: z.string(), reason: z.string() })).max(8).optional()
      .describe('For choices, e.g. three video ideas'),
    media: z.array(z.string()).max(12).optional()
      .describe('Files to show on screen (under workspace/channels): finished video, thumbnails. Relative to the project root or absolute.'),
  },
}, (input, { signal }) => guarded(async () => {
  const { id, missingMedia } = await call('/approvals', input);
  const note = missingMedia ? `\nNote: ${missingMedia} file(s) could not be shown (missing or outside the channels folder).` : '';
  return describeDecision(await call(`/approvals/${id}/wait?timeout=${waitSlice}`, null, 'GET', signal)) + note;
}));

server.registerTool('office_resolve_approval', {
  description: 'Closes a pending approval card on the office screen with the decision the user just gave IN THE CHAT. '
    + 'Call it whenever the user approves or sends back something in the chat that has an open approval card, so the card does not keep waiting in the browser. '
    + 'Leave approvalId out to close every pending approval of this job (normally there is one).',
  inputSchema: {
    jobId,
    approvalId: z.string().optional(),
    approved: z.boolean().describe('true = approved, false = sent back'),
    optionId: z.string().optional().describe('The option the user chose, if the approval had options'),
    note: z.string().optional().describe("The user's note, if any"),
  },
}, ({ jobId, approvalId, approved, optionId, note }) => guarded(async () => {
  const ids = approvalId ? [approvalId] : (await call(`/approvals/pending${query({ jobId })}`, null, 'GET')).approvals.map((item) => item.id);
  if (!ids.length) return 'No approval was waiting on the office screen.';
  const closed = [];
  for (const id of ids) {
    const done = await call(`/approvals/${id}/decision`, { approved, ...(optionId ? { optionId } : {}), ...(note ? { note } : {}) }).catch(() => null);
    if (done?.ok) closed.push(id);
  }
  return closed.length ? `Closed ${closed.length} approval card(s) on the office screen.` : 'The approval was already decided or no longer exists.';
}));

server.registerTool('office_wait_approval', {
  description: 'Asks again for the decision on an approval. Also call it first when the user comes back and writes "continue", "devam" or "I approved it": '
    + 'the decision made on the screen is kept until you ask. Without approvalId it is the last approval of the job.',
  inputSchema: { jobId, approvalId: z.string().optional() },
}, ({ jobId, approvalId }, { signal }) => guarded(async () => {
  const id = approvalId ?? (await call(`/approvals/latest${query({ jobId })}`, null, 'GET')).id;
  if (!id) return 'This job has not asked for an approval yet.';
  return describeDecision(await call(`/approvals/${id}/wait?timeout=${waitSlice}`, null, 'GET', signal));
}, jobId));

server.registerTool('office_finish_job', {
  description: 'Tells the office the job is finished. The reply gives how long each stage and agent took (also saved as timings.json in the job folder); tell the user the slowest steps in one line.',
  inputSchema: { jobId },
}, ({ jobId }) => guarded(async () => { const result = await call('/jobs/finish', { jobId }); return `Job marked as finished.${result?.timings ? `\n${result.timings}` : ''}`; }, jobId));

server.server.oninitialized = () => { void hello(); };
setInterval(() => void hello(), 15_000).unref();
const leave = () => { void hello(true).finally(() => process.exit(0)); };
process.stdin.on('end', leave);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, leave);
await server.connect(new StdioServerTransport());
