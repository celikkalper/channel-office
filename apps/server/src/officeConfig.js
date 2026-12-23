import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';

export const configFile = path.join(projectRoot, 'workspace', 'office.config.json');

/** Allowed values for each setting. Claude reads the same file to pick the tools it uses. */
export const choices = {
  language: ['tr', 'en'],
  platform: ['claude', 'gemini', 'antigravity', 'codex'],
  voice: ['ai33', 'elevenlabs', 'manual'],
  images: ['flow', 'canva', 'higgsfield', 'topview', 'manual'],
  video: ['none', 'flow', 'higgsfield', 'topview'],
  music: ['youtube', 'library', 'elevenlabs', 'none'],
  sfx: ['youtube', 'library', 'elevenlabs', 'none'],
};

export function readConfig(file = configFile) {
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

/** Merges only known keys with allowed values; anything else is ignored. */
export function updateConfig(patch, file = configFile) {
  const current = readConfig(file);
  const next = { ...current, providers: { ...(current.providers ?? {}) } };
  if (choices.language.includes(patch?.language)) next.language = patch.language;
  if (choices.platform.includes(patch?.platform)) next.platform = patch.platform;
  for (const key of ['voice', 'images', 'video', 'music', 'sfx']) {
    const value = patch?.providers?.[key];
    if (choices[key].includes(value)) next.providers[key] = value;
  }
  if (patch && 'activePrompt' in patch) {
    const prompt = patch.activePrompt;
    if (prompt === null) delete next.activePrompt;
    else if (typeof prompt?.id === 'string' && typeof prompt?.file === 'string') {
      next.activePrompt = { id: prompt.id, name: String(prompt.name ?? '').slice(0, 120), file: prompt.file };
    }
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

export const configLanguage = (file = configFile) => (readConfig(file).language === 'tr' ? 'tr' : 'en');
