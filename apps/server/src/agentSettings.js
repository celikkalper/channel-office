import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';
import { agentIdByName, agentIds } from './agentNames.js';

export const agentSettingsFile = path.join(projectRoot, 'workspace', 'agent-settings.json');
export const agentModels = ['inherit', 'haiku', 'sonnet', 'opus'];

/**
 * The model each agent uses when the user leaves it on "default" (the `model:` line of its file in setup/claude/agents).
 * Simple tool-calling jobs run on Haiku to save the user's quota; research, writing and checking run on Sonnet.
 */
export const defaultModels = {
  'niche-researcher': 'sonnet', 'trend-analyst': 'sonnet', planner: 'sonnet', researcher: 'sonnet',
  scriptwriter: 'sonnet', 'fact-checker': 'sonnet', 'visual-director': 'sonnet', 'cover-designer': 'sonnet',
  'seo-specialist': 'sonnet', 'quality-checker': 'sonnet', 'stats-analyst': 'sonnet',
  'voice-artist': 'haiku', 'sound-designer': 'haiku', editor: 'haiku', 'publish-planner': 'haiku', 'comment-assistant': 'haiku',
};
const defaultById = Object.fromEntries(Object.entries(defaultModels).map(([name, model]) => [agentIdByName[name], model]));

const clean = (value) => ({
  enabled: value?.enabled !== false,
  model: agentModels.includes(value?.model) ? value.model : 'inherit',
  notes: typeof value?.notes === 'string' ? value.notes.slice(0, 2000) : '',
});

/** Per-agent settings the user makes on the office screen: on/off, model, standing notes. */
export function readAgentSettings(file = agentSettingsFile) {
  let stored = {};
  try { stored = JSON.parse(readFileSync(file, 'utf8'))?.agents ?? {}; } catch { /* no settings yet */ }
  return Object.fromEntries([...agentIds].map((id) => [id, { ...clean(stored[id]), defaultModel: defaultById[id] ?? 'sonnet' }]));
}

export function updateAgentSettings(id, patch, file = agentSettingsFile) {
  if (!agentIds.has(id)) return null;
  const all = readAgentSettings(file);
  const valid = {};
  if (typeof patch?.enabled === 'boolean') valid.enabled = patch.enabled;
  if (agentModels.includes(patch?.model)) valid.model = patch.model;
  if (typeof patch?.notes === 'string') valid.notes = patch.notes;
  all[id] = { ...clean({ ...all[id], ...valid }), defaultModel: all[id].defaultModel };
  const stored = Object.fromEntries(Object.entries(all).map(([key, value]) => [key, clean(value)]));
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ agents: stored }, null, 2)}\n`);
  return all[id];
}
