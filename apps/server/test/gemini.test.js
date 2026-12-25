import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, cpSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeHook, translateHook } from '../src/hookTranslator.js';

const events = (payload) => normalizeHook(payload).flatMap((item) => translateHook(item, 'en'));

test('Gemini CLI: a subagent tool call starts and finishes the agent on screen', () => {
  assert.deepEqual(events({ hook_event_name: 'BeforeTool', tool_name: 'fact-checker', tool_input: { prompt: 'Check the script' } }),
    [{ type: 'agent.started', agentId: 'factChecker', task: 'Check the script' }]);
  const finished = events({ hook_event_name: 'AfterTool', tool_name: 'fact-checker', tool_response: { llmContent: 'FIX\n- the 1999 figure has no source' } });
  assert.equal(finished[0].type, 'agent.finished');
  assert.equal(finished[0].verdict, 'fix');
  assert.deepEqual(events({ hook_event_name: 'BeforeTool', tool_name: 'read_file', tool_input: {} }), []);
});

test('Antigravity: invoke_subagent with an office agent starts it; other calls are ignored', () => {
  assert.deepEqual(events({ hookEventName: 'PreToolUse', toolCall: { name: 'invoke_subagent', args: { agent: 'voice-artist', prompt: 'Record the narration' } } }),
    [{ type: 'agent.started', agentId: 'voiceArtist', task: 'Record the narration' }]);
  assert.deepEqual(events({ hookEventName: 'PreToolUse', toolCall: { name: 'invoke_subagent', args: { agent: 'research' } } }), []);
  assert.deepEqual(events({ hookEventName: 'PreToolUse', toolCall: { name: 'run_command', args: {} } }), []);
});

test('Claude Code payloads pass through unchanged', () => {
  assert.equal(events({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'editor', description: 'Render' } })[0].agentId, 'editor');
});

test('setup writes agents, MCP and hooks for both tools and keeps the user\'s own GEMINI.md text', async () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repo = path.resolve(here, '..', '..', '..');
  const root = mkdtempSync(path.join(os.tmpdir(), 'setup-target-'));
  cpSync(path.join(repo, 'setup'), path.join(root, 'setup'), { recursive: true });
  writeFileSync(path.join(root, 'GEMINI.md'), 'my notes\n');
  mkdirSync(path.join(root, '.gemini'), { recursive: true });
  writeFileSync(path.join(root, '.gemini', 'settings.json'), JSON.stringify({ mcpServers: { other: { command: 'x' } } }));
  process.env.SETUP_TARGET_ROOT = root;
  const { setupGemini, setupAntigravity } = await import(`../../../scripts/setup-target.mjs?${Date.now()}`);
  setupGemini();
  setupAntigravity();
  setupGemini();
  const settings = JSON.parse(readFileSync(path.join(root, '.gemini', 'settings.json'), 'utf8'));
  assert.ok(settings.mcpServers.other && settings.mcpServers.office);
  assert.equal(settings.hooks.BeforeTool.length, 1);
  assert.match(settings.hooks.BeforeTool[0].matcher, /fact-checker/);
  const checker = readFileSync(path.join(root, '.gemini', 'agents', 'fact-checker.md'), 'utf8');
  const frontmatter = checker.split('---')[1];
  assert.match(frontmatter, /- read_file/);
  assert.doesNotMatch(frontmatter, /write_file|replace/);
  const editor = readFileSync(path.join(root, '.agents', 'agents', 'editor.md'), 'utf8');
  assert.match(editor, /model: flash/);
  assert.match(editor, /commandExecutionPolicy: auto/);
  const gemini = readFileSync(path.join(root, 'GEMINI.md'), 'utf8');
  assert.equal(gemini.split('channel-office:start').length, 2);
  assert.match(gemini, /my notes/);
  assert.ok(JSON.parse(readFileSync(path.join(root, '.agents', 'mcp_config.json'), 'utf8')).mcpServers.office);
});

test('Codex: a subagent start shows the agent on screen and its stop finishes it', () => {
  assert.deepEqual(events({ hook_event_name: 'SubagentStart', agent_type: 'fact_checker', prompt: 'Check the script' }),
    [{ type: 'agent.started', agentId: 'factChecker', task: 'Check the script' }]);
  const finished = events({ hook_event_name: 'SubagentStop', agent_type: 'fact_checker', last_assistant_message: 'PASS' });
  assert.equal(finished[0].type, 'agent.finished');
  assert.equal(finished[0].agentId, 'factChecker');
});

test('Antigravity agent files never get a model name of the office', async () => {
  const { convertAgent } = await import('../../../scripts/setup-target.mjs');
  const text = '---\nname: editor\ndescription: x\nmodel: haiku\n---\nBody\n';
  assert.match(convertAgent(text, 'antigravity', 'session'), /^model: inherit$/m);
  assert.match(convertAgent(text, 'antigravity', 'flash'), /^model: flash$/m);
});
