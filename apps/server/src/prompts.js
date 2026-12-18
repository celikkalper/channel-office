import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';
import { readConfig, updateConfig } from './officeConfig.js';

/**
 * The user's master prompts, kept as plain Markdown files Claude can read:
 * workspace/prompts/<id>.md, with names and sources in index.json.
 * The chosen one is recorded in office.config.json as activePrompt.
 */
export function createPromptLibrary({ dir = path.join(projectRoot, 'workspace', 'prompts'), configFile } = {}) {
  const indexFile = path.join(dir, 'index.json');
  const maxChars = 2_000_000;

  const readIndex = () => {
    try {
      const items = JSON.parse(readFileSync(indexFile, 'utf8'));
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  };
  const writeIndex = (items) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(indexFile, `${JSON.stringify(items, null, 2)}\n`);
  };
  const fileOf = (id) => path.join(dir, `${id}.md`);
  const relative = (id) => path.relative(projectRoot, fileOf(id)).split(path.sep).join('/');
  const validId = (id) => typeof id === 'string' && /^[a-z0-9-]{3,80}$/.test(id);
  const words = (text) => (text.match(/\S+/g) ?? []).length;
  const clean = (value, limit) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');

  function list() {
    const active = readConfig(configFile).activePrompt?.id ?? null;
    const items = readIndex().map((item) => {
      let text = '';
      try { text = readFileSync(fileOf(item.id), 'utf8'); } catch { /* missing file */ }
      return { ...item, file: relative(item.id), words: words(text), preview: text.slice(0, 1200) };
    });
    return { items, activeId: items.some((item) => item.id === active) ? active : null };
  }

  function read(id) {
    if (!validId(id)) return null;
    try { return readFileSync(fileOf(id), 'utf8'); } catch { return null; }
  }

  function save({ id, name, text, source }) {
    const body = clean(text, maxChars);
    const title = clean(name, 120) || 'Master prompt';
    if (!body) throw Object.assign(new Error('The prompt is empty'), { status: 400 });
    const items = readIndex();
    const existing = validId(id) ? items.find((item) => item.id === id) : null;
    const slug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'prompt';
    const item = existing
      ? { ...existing, name: title, updatedAt: Date.now() }
      : { id: `${slug}-${randomBytes(3).toString('hex')}`, name: title, source: source === 'file' ? 'file' : 'typed', updatedAt: Date.now() };
    mkdirSync(dir, { recursive: true });
    writeFileSync(fileOf(item.id), `${body}\n`);
    writeIndex(existing ? items.map((entry) => (entry.id === item.id ? item : entry)) : [item, ...items]);
    if (readConfig(configFile).activePrompt?.id === item.id) activate(item.id);
    return item;
  }

  function remove(id) {
    if (!validId(id)) return false;
    const items = readIndex();
    if (!items.some((item) => item.id === id)) return false;
    writeIndex(items.filter((item) => item.id !== id));
    rmSync(fileOf(id), { force: true });
    if (readConfig(configFile).activePrompt?.id === id) updateConfig({ activePrompt: null }, configFile);
    return true;
  }

  function activate(id) {
    if (id === null) return updateConfig({ activePrompt: null }, configFile);
    const item = readIndex().find((entry) => entry.id === id);
    if (!item) return null;
    return updateConfig({ activePrompt: { id, name: item.name, file: relative(id) } }, configFile);
  }

  return { list, read, save, remove, activate };
}
