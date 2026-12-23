import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';
import { agentIdByName, agentIds } from './agentNames.js';
import { defaultModelFor, platformModels, toPlatform } from './platforms.js';

export const agentSettingsFile = path.join(projectRoot, 'workspace', 'agent-settings.json');
export const agentModels = [...new Set(Object.values(platformModels).flat())];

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

const readStored = (file) => {
  try { return JSON.parse(readFileSync(file, 'utf8'))?.agents ?? {}; } catch { return {}; }
};

/** Each tool keeps its own model choice, so switching between Claude and Google tools loses nothing. */
const storedModel = (entry, platform) => {
  const model = entry?.models?.[platform] ?? (platform === 'claude' ? entry?.model : undefined);
  return platformModels[platform].includes(model) ? model : 'inherit';
};

/** Per-agent settings the user makes on the office screen: on/off, model, standing notes. The model list follows the tool in use. */
export function readAgentSettings(file = agentSettingsFile, platformId = 'claude') {
  const platform = toPlatform(platformId);
  const stored = readStored(file);
  return Object.fromEntries([...agentIds].map((id) => [id, {
    enabled: stored[id]?.enabled !== false,
    model: storedModel(stored[id], platform),
    notes: typeof stored[id]?.notes === 'string' ? stored[id].notes.slice(0, 2000) : '',
    defaultModel: defaultModelFor(platform, defaultById[id] ?? 'sonnet'),
    models: platformModels[platform],
    platform,
  }]));
}

export function updateAgentSettings(id, patch, file = agentSettingsFile, platformId = 'claude') {
  if (!agentIds.has(id)) return null;
  const platform = toPlatform(platformId);
  const stored = readStored(file);
  const entry = stored[id] ?? {};
  const models = { ...(entry.models ?? {}) };
  if (!models.claude && platformModels.claude.includes(entry.model)) models.claude = entry.model;
  const next = { enabled: entry.enabled !== false, models, notes: typeof entry.notes === 'string' ? entry.notes : '' };
  if (typeof patch?.enabled === 'boolean') next.enabled = patch.enabled;
  if (platformModels[platform].includes(patch?.model)) next.models[platform] = patch.model;
  if (typeof patch?.notes === 'string') next.notes = patch.notes;
  stored[id] = next;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ agents: stored }, null, 2)}\n`);
  return readAgentSettings(file, platform)[id];
}
