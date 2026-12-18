// Tells the office screen that a command is working, so the right worker shows as busy. Never fails the command.
const base = 'http://127.0.0.1:5174/activity';

export async function activity(agentId, phase, text) {
  await fetch(base, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agentId, phase, text }),
    signal: AbortSignal.timeout(1500),
  }).catch(() => {});
}
