import type { AgentId } from './types';

/**
 * Antigravity's agent files take only a tier (inherit / flash / pro), never a model name; the names below can only be picked for the main session.
 * This is the office's advice which one suits an agent, for the moment its work matters most. "Default" (inherit) then passes it on.
 */
const demanding: AgentId[] = ['nicheResearcher', 'researcher', 'scriptwriter', 'factChecker', 'visualDirector', 'qualityChecker'];
const light: AgentId[] = ['voiceArtist', 'soundDesigner', 'editor', 'publishPlanner', 'commentAssistant'];

export function suggestedAntigravityModel(id: AgentId): string {
  if (demanding.includes(id)) return 'Gemini Neon (High)';
  return light.includes(id) ? 'Gemini Helium (Medium)' : 'Gemini Helium (High)';
}
