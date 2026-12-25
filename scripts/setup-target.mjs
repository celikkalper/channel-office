// Sets the office up for Google's agent tools, next to the Claude Code setup (which stays as it is).
//   npm run setup:gemini        Gemini CLI: GEMINI.md, .gemini/agents/*.md, .gemini/settings.json (MCP + hooks)
//   npm run setup:antigravity   Antigravity (app, IDE, CLI): GEMINI.md, .agents/agents/*.md, .agents/mcp_config.json, .agents/hooks.json
//   npm run setup:codex         Codex (ChatGPT app, CLI, IDE): AGENTS.md, .codex/agents/*.toml, .codex/config.toml (MCP + hooks). Not tested yet.
// Files that already exist are merged: other MCP servers, hooks and text you added are kept.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';
import { agentIdByName } from '../apps/server/src/agentNames.js';
import { readAgentSettings } from '../apps/server/src/agentSettings.js';
import { updateConfig } from '../apps/server/src/officeConfig.js';
import { codexModelDefaults, geminiModelNames } from '../apps/server/src/platforms.js';

const root = process.env.SETUP_TARGET_ROOT ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'setup', 'claude', 'agents');
const node = 'node';
const script = (name) => path.join(root, 'scripts', name).split(path.sep).join('/');
const bridge = path.join(root, 'apps', 'server', 'src', 'bridge.js').split(path.sep).join('/');
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } };
const writeJson = (file, data) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`); };

const GEMINI_TOOLS = {
  Read: ['read_file', 'list_directory'], Write: ['write_file'], Edit: ['replace'], Glob: ['glob'], Grep: ['grep_search'],
  Bash: ['run_shell_command'], WebSearch: ['google_web_search'], WebFetch: ['web_fetch'], Skill: ['activate_skill'],
};

/** Splits an agent file into its frontmatter fields and body. */
export function parseAgent(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return null;
  const fields = Object.fromEntries(match[1].split('\n').map((line) => line.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()]));
  return { fields, body: match[2] };
}

const quote = (value) => JSON.stringify(value);

/** One agent file for the target tool. */
const tomlText = (value) => (value.includes("'''") ? JSON.stringify(value) : `'''\n${value}'''`);

export function convertAgent(text, target, chosenModel = 'inherit', codexModels = {}) {
  const agent = parseAgent(text);
  if (!agent) return null;
  const { name, description, tools } = agent.fields;
  if (target === 'codex') {
    const model = { ...codexModelDefaults, ...codexModels }[chosenModel];
    const note = '> Running in Codex: use your own file, shell and web tools where this text names Read, Write, Edit, Bash, WebSearch or WebFetch. Claude skills named below (yt-...) may not exist here; do the same work yourself. Your final message is your report to the agent that started you.\n\n';
    return [`name = ${quote(name.replace(/-/g, '_'))}`, `description = ${quote(description)}`, ...(model ? [`model = ${quote(model)}`] : []),
      `developer_instructions = ${tomlText(`${note}${agent.body}`)}`, ''].join('\n');
  }
  const lines = ['---', `name: ${name}`, `description: ${quote(description)}`];
  if (target === 'gemini') {
    // Listed tools are kept to the same set; agents without a list inherit everything (provider MCP tools included).
    if (tools) {
      const mapped = [...new Set(tools.split(',').map((tool) => tool.trim()).flatMap((tool) => GEMINI_TOOLS[tool] ?? []))];
      lines.push('tools:', ...mapped.map((tool) => `  - ${tool}`));
    }
    if (geminiModelNames[chosenModel]) lines.push(`model: ${geminiModelNames[chosenModel]}`);
    lines.push('max_turns: 60', 'timeout_mins: 30');
  } else {
    // Antigravity: default tools; the model tier is the one chosen on the office screen (light jobs: flash, the rest: the session's model).
    lines.push(`model: ${chosenModel === 'session' ? 'inherit' : chosenModel}`);
    if (/Bash/.test(tools ?? 'Bash')) lines.push('commandExecutionPolicy: auto');
  }
  lines.push('---', '');
  const note = target === 'gemini'
    ? '> Running in Gemini CLI: Read = read_file, Write = write_file, Edit = replace, Bash = run_shell_command, WebSearch = google_web_search, WebFetch = web_fetch. Claude skills named below (yt-...) may not exist here; do the same work yourself.\n\n'
    : '> Running in Antigravity: use your own file, command and web tools where this text names Read, Write, Edit, Bash, WebSearch or WebFetch. Claude skills named below (yt-...) may not exist here; do the same work yourself. When you finish, send your final report to the agent that started you.\n\n';
  return `${lines.join('\n')}${note}${agent.body}`;
}

const MARK_START = '<!-- channel-office:start -->';
const MARK_END = '<!-- channel-office:end -->';

/** GEMINI.md is read by both Gemini CLI and Antigravity, so it explains both. */
function instructions() {
  return [
    MARK_START,
    '# Framecrew (Gemini CLI and Antigravity)',
    '',
    'This folder is Framecrew, an agent office that sets up and runs YouTube channels. Its full instructions are in **CLAUDE.md** (written for Claude Code). At the start of every session, read CLAUDE.md completely and follow it, with these differences:',
    '',
    '- **Agents in Gemini CLI:** installed as `.gemini/agents/*.md`. Where CLAUDE.md says "the Agent tool", call the tool with the agent\'s name (for example `scriptwriter`) and give it the whole brief. The office screen sees agents start and finish by itself.',
    '- **Agents in Antigravity:** installed as `.agents/agents/*.md`. Where CLAUDE.md says "the Agent tool", use `invoke_subagent` with the agent\'s name and the whole brief. Subagents run in the background: wait for each report before the next stage. When a report comes back, call `office_agent_status` (state `finished`, with the report) so the office screen shows it; call it with state `started` too if the screen does not show the agent working.',
    '- **Models:** ignore Haiku / Sonnet / Opus in CLAUDE.md and never pass a `model` when you start an agent. Each agent uses the model in its own file (a Flash or Pro tier, or the session\'s model); the "Agent settings" model choice on the office screen is written into those files by the office and shows this tool\'s model names. In Antigravity the named models (Gemini Neon, Carbon, Helium, Hydrogen) can only be picked by the user in the chat\'s model selector, never written into an agent file.',
    '- **Office tools:** the `office` MCP server is the same: `office_start_job`, `office_enter_stage`, approvals, versions and the rest work exactly as CLAUDE.md says.',
    '- **Approvals:** `office_wait_approval` comes back with WAITING every 45 seconds; call it again as often as needed. If your turn ends first, tell the user to decide on the screen and then write "continue" / "devam" here, and call `office_wait_approval` first when they do.',
    '- **Providers:** ai33, Flow, Canva, ElevenLabs, Higgsfield, Topview, vidIQ and NexLev are used only if their MCP servers are added to this tool too. If one is missing, say which and how to add it, and offer the "manual" option.',
    '- **Commands** (`npm run ...`) and every rule in CLAUDE.md are the same, rule 1 (approval before credits, uploads and publishing) and rule 2 (no secrets in files) above all.',
    '- **Skills:** Claude skills such as yt-seo or yt-script may not exist here; do the same work by following the agent\'s own instructions.',
    MARK_END,
    '',
  ].join('\n');
}

function writeInstructions() {
  const file = path.join(root, 'GEMINI.md');
  const block = instructions();
  const current = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const next = current.includes(MARK_START)
    ? current.replace(new RegExp(`${MARK_START}[\\s\\S]*?${MARK_END}\\n?`), block)
    : `${block}${current ? `\n${current}` : ''}`;
  writeFileSync(file, next);
  return file;
}

function writeAgents(target) {
  const dir = path.join(root, target === 'gemini' ? '.gemini' : target === 'codex' ? '.codex' : '.agents', 'agents');
  mkdirSync(dir, { recursive: true });
  const settings = readAgentSettings(path.join(root, 'workspace', 'agent-settings.json'), target);
  const written = [];
  for (const file of readdirSync(source).filter((name) => name.endsWith('.md'))) {
    const name = file.replace(/\.md$/, '');
    const id = agentIdByName[name];
    const saved = id ? settings[id] : null;
    const converted = convertAgent(readFileSync(path.join(source, file), 'utf8'), target, saved ? (saved.model === 'inherit' ? saved.defaultModel : saved.model) : 'inherit', readJson(path.join(root, 'workspace', 'office.config.json')).codexModels);
    if (!converted) continue;
    writeFileSync(path.join(dir, target === 'codex' ? `${name.replace(/-/g, '_')}.toml` : file), converted);
    written.push(file.replace(/\.md$/, ''));
  }
  return { dir, written };
}

export function setupGemini() {
  const instructionsFile = writeInstructions();
  const agents = writeAgents('gemini');
  const settingsFile = path.join(root, '.gemini', 'settings.json');
  const settings = readJson(settingsFile);
  settings.mcpServers = { ...(settings.mcpServers ?? {}), office: { command: node, args: [bridge], env: { OFFICE_PLATFORM: 'gemini' }, cwd: root.split(path.sep).join('/') } };
  const ours = (command) => (entry) => !JSON.stringify(entry).includes(command);
  const forward = `${node} "${script('hook-forward.mjs')}"`;
  const hook = (command, name, matcher) => ({ ...(matcher ? { matcher } : {}), hooks: [{ name, type: 'command', command, timeout: 5000 }] });
  const agentsPattern = `^(${agents.written.join('|')})$`;
  settings.hooks = settings.hooks ?? {};
  settings.hooks.SessionStart = [...(settings.hooks.SessionStart ?? []).filter(ours('hook-forward.mjs')), hook(`${forward} --session`, 'channel-office-open', null)];
  settings.hooks.SessionStart[settings.hooks.SessionStart.length - 1].hooks[0].timeout = 300000;
  settings.hooks.BeforeTool = [...(settings.hooks.BeforeTool ?? []).filter(ours('hook-forward.mjs')), hook(forward, 'channel-office-agent-start', agentsPattern)];
  settings.hooks.AfterTool = [...(settings.hooks.AfterTool ?? []).filter(ours('hook-forward.mjs')), hook(forward, 'channel-office-agent-end', agentsPattern)];
  writeJson(settingsFile, settings);
  updateConfig({ platform: 'gemini' }, path.join(root, 'workspace', 'office.config.json'));
  return { instructionsFile, agents, settingsFile };
}

export function setupAntigravity() {
  const instructionsFile = writeInstructions();
  const agents = writeAgents('antigravity');
  const mcpFile = path.join(root, '.agents', 'mcp_config.json');
  const mcp = readJson(mcpFile);
  mcp.mcpServers = { ...(mcp.mcpServers ?? {}), office: { command: node, args: [bridge], env: { OFFICE_PLATFORM: 'antigravity' } } };
  writeJson(mcpFile, mcp);
  const hooksFile = path.join(root, '.agents', 'hooks.json');
  const hooks = readJson(hooksFile);
  const forward = `${node} "${script('hook-forward.mjs')}"`;
  hooks['channel-office'] = {
    SessionStart: [{ type: 'command', command: `${forward} --session`, timeout: 300 }],
    PreToolUse: [{ matcher: 'invoke_subagent', hooks: [{ type: 'command', command: forward, timeout: 5 }] }],
  };
  writeJson(hooksFile, hooks);
  updateConfig({ platform: 'antigravity' }, path.join(root, 'workspace', 'office.config.json'));
  return { instructionsFile, agents, mcpFile, hooksFile };
}

const CODEX_START = '<!-- channel-office:start -->';
const CODEX_END = '<!-- channel-office:end -->';
const TOML_START = '# channel-office:start';
const TOML_END = '# channel-office:end';

/** Replaces the block between the markers in a file, or adds it at the top (Markdown) or the end (TOML). Everything else in the file is kept. */
function writeBlock(file, block, start, end, atEnd) {
  const current = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const pattern = new RegExp(`${start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${end.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n?`);
  const next = pattern.test(current) ? current.replace(pattern, () => block) : atEnd ? `${current}${current && !current.endsWith('\n') ? '\n' : ''}${current ? '\n' : ''}${block}` : `${block}${current ? `\n${current}` : ''}`;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, next);
}

function codexInstructions() {
  return [
    CODEX_START,
    '# Framecrew (Codex)',
    '',
    'EXPERIMENTAL: the Codex setup has not been tested yet.',
    '',
    'This folder is Framecrew, an agent office that sets up and runs YouTube channels. Its full instructions are in **CLAUDE.md** (written for Claude Code). At the start of every session, read CLAUDE.md completely and follow it, with these differences:',
    '',
    '- **Agents:** the custom agents are in `.codex/agents/*.toml`, named with underscores (`scriptwriter`, `fact_checker`, `visual_director`...). Where CLAUDE.md says "the Agent tool", spawn the custom agent of that name and give it the whole brief. Codex starts subagents only when you ask for them explicitly, so always do. Wait for each agent\'s report before the next stage. The office screen sees agents start and finish through hooks; if it does not show an agent, call `office_agent_status` (state `started` or `finished`).',
    '- **Models:** ignore Haiku / Sonnet / Opus in CLAUDE.md and never pass a model when you spawn an agent. Each agent uses the model in its own file or the session\'s model; the "Agent settings" model choice on the office screen is written into those files by the office.',
    '- **Office tools:** the `office` MCP server is the same: `office_start_job`, `office_enter_stage`, approvals, versions and the rest work exactly as CLAUDE.md says.',
    '- **Approvals:** `office_wait_approval` comes back with WAITING every 45 seconds; call it again as often as needed. If your turn ends first, tell the user to decide on the screen and then write "continue" / "devam" here, and call `office_wait_approval` first when they do.',
    '- **Providers:** ai33, Flow, Canva, ElevenLabs, Higgsfield, Topview, vidIQ and NexLev are used only if their MCP servers are added to Codex too. If one is missing, say which and how to add it, and offer the "manual" option.',
    '- **Commands** (`npm run ...`) and every rule in CLAUDE.md are the same, rule 1 (approval before credits, uploads and publishing) and rule 2 (no secrets in files) above all.',
    '- **Skills:** Claude skills such as yt-seo or yt-script may not exist here; do the same work by following the agent\'s own instructions.',
    CODEX_END,
    '',
  ].join('\n');
}

function codexConfig() {
  const forward = `${node} "${script('hook-forward.mjs')}"`;
  const hook = (event, command, timeout) => [`[[hooks.${event}]]`, `[[hooks.${event}.hooks]]`, 'type = "command"', `command = '${command}'`, `timeout = ${timeout}`, ''];
  return [
    TOML_START,
    '# Framecrew for Codex (experimental, not tested yet). Rewritten by `npm run setup:codex`; keep your own settings outside these markers.',
    '[mcp_servers.office]',
    `command = ${JSON.stringify(node)}`,
    `args = [${JSON.stringify(bridge)}]`,
    'env = { OFFICE_PLATFORM = "codex" }',
    '',
    ...hook('SessionStart', `${forward} --session`, 300),
    ...hook('SubagentStart', `${forward} --platform codex`, 5),
    ...hook('SubagentStop', `${forward} --platform codex`, 5),
    TOML_END,
    '',
  ].join('\n');
}

export function setupCodex() {
  const instructionsFile = path.join(root, 'AGENTS.md');
  writeBlock(instructionsFile, codexInstructions(), CODEX_START, CODEX_END, false);
  const agents = writeAgents('codex');
  const configFile = path.join(root, '.codex', 'config.toml');
  writeBlock(configFile, codexConfig(), TOML_START, TOML_END, true);
  updateConfig({ platform: 'codex' }, path.join(root, 'workspace', 'office.config.json'));
  return { instructionsFile, agents, configFile };
}

function main(target) {
  const rel = (file) => path.relative(root, file);
  if (target === 'gemini') {
    const result = setupGemini();
    console.log(msg('Gemini CLI için kuruldu:', 'Set up for Gemini CLI:'));
    console.log(`  ${rel(result.instructionsFile)}\n  ${rel(result.agents.dir)}/ (${result.agents.written.length})\n  ${rel(result.settingsFile)} (office MCP + hooks)`);
    console.log(msg('\nSonra: bu klasörde "gemini" çalıştır, /mcp ile "office" sunucusunu ve /agents ile ajanları kontrol et. ai33, Flow gibi sağlayıcıları Gemini CLI ayarlarına ayrıca eklemen gerekir.',
      '\nNext: run "gemini" in this folder, check the "office" server with /mcp and the agents with /agents. Add providers such as ai33 and Flow to Gemini CLI separately.'));
  } else if (target === 'antigravity') {
    const result = setupAntigravity();
    console.log(msg('Antigravity için kuruldu:', 'Set up for Antigravity:'));
    console.log(`  ${rel(result.instructionsFile)}\n  ${rel(result.agents.dir)}/ (${result.agents.written.length})\n  ${rel(result.mcpFile)}\n  ${rel(result.hooksFile)}`);
    console.log(msg('\nSonra: bu klasörü Antigravity\'de aç, klasöre güven (Trust), Customizations bölümünde "office" MCP sunucusunu ve ajanları kontrol et. ai33, Flow gibi sağlayıcıları Antigravity\'nin MCP ayarlarına ayrıca eklemen gerekir.',
      '\nNext: open this folder in Antigravity, trust it, and check the "office" MCP server and the agents under Customizations. Add providers such as ai33 and Flow to Antigravity\'s MCP settings separately.'));
  } else if (target === 'codex') {
    const result = setupCodex();
    console.log(msg('Codex için kuruldu (DENENMEMİŞTİR):', 'Set up for Codex (NOT TESTED):'));
    console.log(`  ${rel(result.instructionsFile)}\n  ${rel(result.agents.dir)}/ (${result.agents.written.length})\n  ${rel(result.configFile)} (office MCP + hooks)`);
    console.log(msg('\nSonra: bu klasörü Codex\'te (ChatGPT uygulaması ya da CLI) aç ve klasöre güven. Hook\'lar ilk çalışmadan önce Codex\'te /hooks ile gözden geçirilip onaylanmalıdır. ai33, Flow gibi sağlayıcıları Codex\'in MCP ayarlarına ayrıca ekle. Hata görürsen Claude\'a anlat.',
      '\nNext: open this folder in Codex (ChatGPT app or CLI) and trust it. The hooks must be reviewed and trusted in Codex (/hooks) before they run. Add providers such as ai33 and Flow to Codex\'s MCP settings separately. If you hit an error, tell Claude.'));
  } else {
    console.log('Usage: node scripts/setup-target.mjs gemini|antigravity|codex');
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv[2]);
