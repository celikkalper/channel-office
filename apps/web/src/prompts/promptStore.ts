import { serverUrl } from '../live/liveConnection';
import { loadPrompts, storePrompts } from './promptLibrary';
import { wordCount } from './readPromptFile';

export interface PromptItem { id: string; name: string; source: 'file' | 'typed'; words: number; preview: string }
export interface PromptState { items: PromptItem[]; activeId: string | null }
export interface PromptDraft { id?: string | null; name: string; text: string; source: 'file' | 'typed' }

/** Where master prompts live: the browser for the sample office, the office server in live mode. */
export interface PromptStore {
  load(): Promise<PromptState>;
  read(id: string): Promise<string>;
  save(draft: PromptDraft): Promise<string>;
  remove(id: string): Promise<void>;
  activate(id: string | null): Promise<void>;
}

const activeKey = 'channel-office.prompts.active';

function fail(): never {
  throw new Error('storage');
}

export const localPromptStore: PromptStore = {
  async load() {
    const prompts = loadPrompts();
    let activeId: string | null = null;
    try { activeId = localStorage.getItem(activeKey); } catch { /* storage unavailable */ }
    return {
      items: prompts.map(({ id, name, source, text }) => ({ id, name, source, words: wordCount(text), preview: text.slice(0, 1200) })),
      activeId: prompts.some((prompt) => prompt.id === activeId) ? activeId : null,
    };
  },
  async read(id) {
    return loadPrompts().find((prompt) => prompt.id === id)?.text ?? '';
  },
  async save({ id, name, text, source }) {
    const prompts = loadPrompts();
    const existing = id ? prompts.find((prompt) => prompt.id === id) : undefined;
    const next = existing
      ? prompts.map((prompt) => (prompt.id === id ? { ...prompt, name, text, updatedAt: Date.now() } : prompt))
      : [{ id: crypto.randomUUID(), name, text, source, updatedAt: Date.now() }, ...prompts];
    if (!storePrompts(next)) fail();
    return existing?.id ?? next[0]!.id;
  },
  async remove(id) {
    if (!storePrompts(loadPrompts().filter((prompt) => prompt.id !== id))) fail();
  },
  async activate(id) {
    try {
      if (id) localStorage.setItem(activeKey, id); else localStorage.removeItem(activeKey);
    } catch { fail(); }
  },
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${serverUrl}${path}`, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${response.status}`);
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const livePromptStore: PromptStore = {
  load: () => call<PromptState>('/prompts'),
  read: async (id) => (await call<{ text: string }>(`/prompts/${id}`)).text,
  save: async (draft) => (await call<{ id: string }>('/prompts', json('POST', draft))).id,
  remove: async (id) => { await call(`/prompts/${id}`, { method: 'DELETE' }); },
  activate: async (id) => { await call('/prompts/active', json('POST', { id })); },
};
