import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';
import { agentIds } from './agentNames.js';

export const agentSettingsFile = path.join(projectRoot, 'workspace', 'agent-settings.json');
export const agentModels = ['inherit', 'haiku', 'sonnet', 'opus'];

const clean = (value) => ({
  enabled: value?.enabled !== false,
  model: agentModels.includes(value?.model) ? value.model : 'inherit',
  notes: typeof value?.notes === 'string' ? value.notes.slice(0, 2000) : '',
});

/** Per-agent settings the user makes on the office screen: on/off, model, standing notes. */
export function readAgentSettings(file = agentSettingsFile) {
  let stored = {};
  try { stored = JSON.parse(readFileSync(file, 'utf8'))?.agents ?? {}; } catch { /* no settings yet */ }
  return Object.fromEntries([...agentIds].map((id) => [id, clean(stored[id])]));
}

export function updateAgentSettings(id, patch, file = agentSettingsFile) {
  if (!agentIds.has(id)) return null;
  const all = readAgentSettings(file);
  const valid = {};
  if (typeof patch?.enabled === 'boolean') valid.enabled = patch.enabled;
  if (agentModels.includes(patch?.model)) valid.model = patch.model;
  if (typeof patch?.notes === 'string') valid.notes = patch.notes;
  all[id] = clean({ ...all[id], ...valid });
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ agents: all }, null, 2)}\n`);
  return all[id];
}
