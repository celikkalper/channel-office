import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { agentIdByName } from './agentNames.js';

/** The tools the office can run in. The screen shows the model names of the one that is in use. */
export const platformIds = ['claude', 'gemini', 'antigravity', 'codex'];
export const platformNames = { claude: 'Claude', gemini: 'Gemini CLI', antigravity: 'Antigravity', codex: 'Codex (ChatGPT)' };

/**
 * Model choices per tool. Claude Code takes haiku / sonnet / opus; Antigravity subagents take the tiers
 * inherit / flash / pro and no model names ("session" is their inherit, "inherit" is the office's default); Gemini CLI takes a model name, so flash and pro are written as the "latest" names.
 */
export const platformModels = {
  claude: ['inherit', 'haiku', 'sonnet', 'opus'],
  gemini: ['inherit', 'flash', 'pro'],
  antigravity: ['inherit', 'session', 'flash', 'pro'],
  codex: ['inherit', 'fast', 'strong'],
};
/** Codex agents name a model. These are examples from OpenAI's documentation; change them with `codexModels` in workspace/office.config.json. */
export const codexModelDefaults = { fast: 'gpt-5.4-mini', strong: 'gpt-5.5' };
export const geminiModelNames = { flash: 'gemini-flash-latest', pro: 'gemini-pro-latest' };

export const toPlatform = (value) => (platformIds.includes(value) ? value : 'claude');

/**
 * What "Default" means for an agent. Claude: the model line of its file (haiku for simple tool jobs, sonnet for the rest).
 * Antigravity: Flash for the simple jobs, the session's model for the rest. Gemini CLI: always the session's model.
 */
export function defaultModelFor(platform, claudeDefault) {
  if (platform === 'claude') return claudeDefault;
  if (platform === 'antigravity' && claudeDefault === 'haiku') return 'flash';
  return 'inherit';
}

const agentNameById = Object.fromEntries(Object.entries(agentIdByName).map(([name, id]) => [id, name]));

/** The `model:` value to write into an agent file of the tool, or null when the tool takes none (Claude Code). */
export function modelFileValue(platform, model, codexModels = {}) {
  if (platform === 'antigravity') return model === 'session' ? 'inherit' : model;
  if (platform === 'codex') return { ...codexModelDefaults, ...codexModels }[model] ?? 'inherit';
  if (platform === 'gemini') return geminiModelNames[model] ?? 'inherit';
  return null;
}

/** Sets (or adds) the `model:` line in an agent file's frontmatter. Returns false when there is no such file. */
export function applyModelToAgentFile(root, platform, agentId, model, codexModels = {}) {
  const value = modelFileValue(platform, model, codexModels);
  const name = agentNameById[agentId];
  if (value === null || !name) return false;
  if (platform === 'codex') {
    const file = path.join(root, '.codex', 'agents', `${name.replace(/-/g, '_')}.toml`);
    if (!existsSync(file)) return false;
    const lines = readFileSync(file, 'utf8').split('\n').filter((line) => !line.startsWith('model = '));
    const at = lines.findIndex((line) => line.startsWith('developer_instructions'));
    if (value !== 'inherit' && at >= 0) lines.splice(at, 0, `model = ${JSON.stringify(value)}`);
    writeFileSync(file, lines.join('\n'));
    return true;
  }
  const file = path.join(root, platform === 'gemini' ? '.gemini' : '.agents', 'agents', `${name}.md`);
  if (!existsSync(file)) return false;
  const text = readFileSync(file, 'utf8');
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return false;
  const lines = match[1].split('\n').filter((line) => !line.startsWith('model:'));
  if (value !== 'inherit' || platform === 'antigravity') lines.push(`model: ${value}`);
  writeFileSync(file, text.replace(match[0], `---\n${lines.join('\n')}\n---\n`));
  return true;
}
