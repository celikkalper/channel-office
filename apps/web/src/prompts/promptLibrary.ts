import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { wordCount } from './readPromptFile';

export interface SavedPrompt {
  id: string;
  name: string;
  text: string;
  source: 'file' | 'typed';
  updatedAt: number;
}

const storageKey = 'channel-office.prompts.channelAnalysis';
const legacyKey = 'channel-office.masterPrompt.channelAnalysis';

export function loadPrompts(): SavedPrompt[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as SavedPrompt[];
    const legacy = localStorage.getItem(legacyKey)?.trim();
    if (legacy) {
      saved.unshift({ id: crypto.randomUUID(), name: t().savedPrompt, text: legacy, source: 'typed', updatedAt: Date.now() });
      localStorage.removeItem(legacyKey);
      localStorage.setItem(storageKey, JSON.stringify(saved));
    }
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** Returns false if it doesn't fit; the prompt still works in this session. */
export function storePrompts(prompts: SavedPrompt[]): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(prompts));
    return true;
  } catch {
    return false;
  }
}

export const describePrompt = (prompt: SavedPrompt) =>
  `${t().words(wordCount(prompt.text).toLocaleString(locale()))} · ${prompt.source === 'file' ? t().fromFile : t().typed}`;

export const nameFromFile = (fileName: string) => fileName.replace(/\.(md|markdown|txt|docx)$/i, '').replace(/[-_]+/g, ' ').trim() || 'Master prompt';
