/** Agent names in Claude Code (file names) and the agent ids on screen. */
export const agentIdByName = {
  'niche-researcher': 'nicheResearcher',
  'trend-analyst': 'trendAnalyst',
  planner: 'planner',
  researcher: 'researcher',
  scriptwriter: 'scriptwriter',
  'fact-checker': 'factChecker',
  'visual-director': 'visualDirector',
  'voice-artist': 'voiceArtist',
  'sound-designer': 'soundDesigner',
  editor: 'editor',
  'cover-designer': 'coverDesigner',
  'instagram-strategist': 'instagramStrategist',
  'post-designer': 'postDesigner',
  copywriter: 'copywriter',
  'seo-specialist': 'seoSpecialist',
  'publish-planner': 'publishPlanner',
  'comment-assistant': 'commentAssistant',
  'stats-analyst': 'statsAnalyst',
  'quality-checker': 'qualityChecker',
};

export const agentIds = new Set(Object.values(agentIdByName));

/** Finds the screen id from names like "fact-checker", "factChecker" or "channel-office:fact-checker". */
export function toAgentId(name) {
  if (typeof name !== 'string' || !name) return null;
  const bare = name.split(':').pop().trim().replace(/_/g, '-');
  if (agentIds.has(bare)) return bare;
  return agentIdByName[bare.toLowerCase()] ?? null;
}
