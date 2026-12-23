import { agentIdByName, toAgentId } from './agentNames.js';

const short = (text, limit = 280) => {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > limit ? `${clean.slice(0, limit).trimEnd()}…` : clean;
};

const labels = {
  tr: {
    Read: 'Dosya okuyor', Write: 'Dosya yazıyor', Edit: 'Dosya düzenliyor', Glob: 'Dosya arıyor', Grep: 'Dosyalarda arıyor',
    WebSearch: 'Web\'de arıyor', WebFetch: 'Sayfa okuyor', Bash: 'Komut çalıştırıyor', Skill: 'Beceri kullanıyor',
    tool: 'Araç kullanıyor', retry: 'Olmadı, başka yol deniyor', started: 'İşe başladı', finished: 'İşini bitirdi.', failed: 'Bir hata oluştu.',
  },
  en: {
    Read: 'Reading a file', Write: 'Writing a file', Edit: 'Editing a file', Glob: 'Looking for files', Grep: 'Searching files',
    WebSearch: 'Searching the web', WebFetch: 'Reading a page', Bash: 'Running a command', Skill: 'Using a skill',
    tool: 'Using a tool', retry: 'Didn\'t work, trying another way', started: 'Started work', finished: 'Finished the work.', failed: 'Something went wrong.',
  },
};

function describeTool(name, input, lang) {
  const text = labels[lang];
  if (name === 'Skill' && input?.skill) return `${text.Skill}: ${input.skill}`;
  if (name === 'WebSearch' && input?.query) return `${text.WebSearch}: ${short(input.query, 80)}`;
  if ((name === 'Read' || name === 'Write' || name === 'Edit') && input?.file_path) {
    return `${text[name]}: ${String(input.file_path).split(/[\\/]/).pop()}`;
  }
  if (name?.startsWith('mcp__')) return `${text.tool}: ${name.split('__').slice(1).join(' / ')}`;
  return text[name] ?? `${text.tool}: ${name}`;
}

/** Reads the verdict from check reports starting with PASS/FIX (or GEÇER/DÜZELT). */
function handbackText(input) {
  if (!input || typeof input !== 'object') return '';
  for (const key of ['message', 'summary', 'result', 'report', 'content', 'text', 'output']) {
    if (typeof input[key] === 'string' && input[key].trim()) return input[key];
  }
  const firstText = Object.values(input).find((value) => typeof value === 'string' && value.trim());
  return firstText ?? '';
}

export function readVerdict(text) {
  const first = String(text ?? '').trim().split('\n')[0]?.replace(/[*#`\s]/g, '').toUpperCase() ?? '';
  if (/^(GEÇER|GECER|PASS)/.test(first)) return 'pass';
  if (/^(DÜZELT|DUZELT|FIX)/.test(first)) return 'fix';
  return undefined;
}

/**
 * Turns Claude Code hook input into office events. Unknown agents and events are ignored.
 * An agent's start is read from the Agent tool call, because the short task description is there.
 */
export function translateHook(payload, lang = 'en') {
  const text = labels[lang === 'tr' ? 'tr' : 'en'];
  const event = payload?.hook_event_name;
  if (event === 'PreToolUse' && payload.tool_name === 'Agent') {
    const agentId = toAgentId(payload.tool_input?.subagent_type);
    if (!agentId) return [];
    return [{ type: 'agent.started', agentId, task: short(payload.tool_input?.description || payload.tool_input?.prompt || text.started, 120) }];
  }
  // Agents hand in their final report with this tool; the PASS/FIX verdict is there too.
  if (event === 'PreToolUse' && /handback/i.test(payload.tool_name ?? '')) {
    const agentId = toAgentId(payload.agent_type);
    if (!agentId) return [];
    const message = handbackText(payload.tool_input);
    const verdict = readVerdict(message);
    return [{ type: 'agent.finished', agentId, output: short(message) || text.finished, ...(verdict ? { verdict } : {}) }];
  }
  if (event === 'PreToolUse') {
    const agentId = toAgentId(payload.agent_type);
    if (!agentId) return [];
    return [{ type: 'agent.progressed', agentId, text: describeTool(payload.tool_name, payload.tool_input, lang === 'tr' ? 'tr' : 'en') }];
  }
  if (event === 'SubagentStop') {
    const agentId = toAgentId(payload.agent_type);
    if (!agentId) return [];
    const message = payload.last_assistant_message ?? '';
    const verdict = readVerdict(message);
    // Empty message: the agent already handed in its report; only close it if it still looks busy.
    return [{ type: 'agent.finished', agentId, output: short(message) || text.finished, ...(verdict ? { verdict } : {}), ...(message.trim() ? {} : { onlyIfWorking: true }) }];
  }
  // A failed tool call (a page that won't open, say) is part of normal work: the agent carries on.
  if (event === 'PostToolUseFailure') {
    const agentId = toAgentId(payload.agent_type);
    if (!agentId) return [];
    return [{ type: 'agent.progressed', agentId, text: `${text.retry}: ${describeTool(payload.tool_name, payload.tool_input, lang === 'tr' ? 'tr' : 'en')}` }];
  }
  if (event === 'StopFailure') {
    const agentId = toAgentId(payload.agent_type);
    if (!agentId) return [];
    const reason = short(payload.error ?? payload.error_message ?? text.failed, 160);
    return [{ type: 'agent.failed', agentId, reason: /limit|rate/i.test(reason) ? 'limit' : 'error', text: reason }];
  }
  return [];
}

const agentNames = Object.keys(agentIdByName);

/** The first office agent name found in a text (Antigravity passes the agent to invoke_subagent in its arguments). */
function findAgentName(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  return agentNames.find((name) => new RegExp(`(^|[^a-z-])${name}([^a-z-]|$)`).test(text)) ?? null;
}

function resultText(value) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  for (const key of ['llmContent', 'returnDisplay', 'output', 'result', 'text', 'content', 'message']) {
    if (typeof value[key] === 'string') return value[key];
  }
  return JSON.stringify(value).slice(0, 2000);
}

/**
 * Gemini CLI and Antigravity hooks use other event names and fields. They are turned into the Claude Code
 * shape translateHook reads; anything that is not about an office agent is dropped.
 * Gemini CLI: each subagent is a tool with the agent's name (BeforeTool / AfterTool).
 * Antigravity: subagents start through the invoke_subagent tool; they run in the background, so their end is
 * reported by the main agent with the office_agent_status tool.
 */
export function normalizeHook(payload) {
  if (!payload || typeof payload !== 'object') return [];
  // Codex reports a subagent's start with its own event; the rest of its hooks have the Claude Code shape.
  if (payload.hook_event_name === 'SubagentStart') {
    const name = String(payload.agent_type ?? payload.agent_name ?? '');
    return toAgentId(name) ? [{ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: name, description: payload.prompt ?? payload.task ?? '' } }] : [];
  }
  if (payload.hook_event_name && !['BeforeTool', 'AfterTool'].includes(payload.hook_event_name)) return [payload];
  if (payload.hook_event_name === 'BeforeTool' || payload.hook_event_name === 'AfterTool') {
    const name = String(payload.tool_name ?? '');
    if (!toAgentId(name)) return [];
    const input = payload.tool_input ?? payload.tool_args ?? {};
    if (payload.hook_event_name === 'BeforeTool') {
      const task = typeof input === 'string' ? input : input.prompt ?? input.task ?? input.query ?? input.objective ?? resultText(input);
      return [{ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: name, description: task } }];
    }
    return [{ hook_event_name: 'SubagentStop', agent_type: name, last_assistant_message: resultText(payload.tool_response ?? payload.tool_result ?? payload.result) }];
  }
  if (payload.hookEventName === 'PreToolUse' && payload.toolCall?.name === 'invoke_subagent') {
    const name = findAgentName(payload.toolCall.args);
    if (!name) return [];
    const args = payload.toolCall.args ?? {};
    return [{ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: name, description: args.prompt ?? args.task ?? args.description ?? '' } }];
  }
  return [];
}

/** Which tool a hook came from, judged by its shape: Gemini CLI BeforeTool / AfterTool, Antigravity camelCase fields, else Claude Code. */
export function detectPlatform(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (['BeforeTool', 'AfterTool'].includes(payload.hook_event_name)) return 'gemini';
  if (payload.hookEventName) return 'antigravity';
  return payload.hook_event_name ? 'claude' : null;
}
