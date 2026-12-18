// Picks the message language for console output: office setting first, then the system locale.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function detect() {
  try {
    const { language } = JSON.parse(readFileSync(path.join(root, 'workspace', 'office.config.json'), 'utf8'));
    if (language === 'tr' || language === 'en') return language;
  } catch { /* no settings yet */ }
  return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

const lang = detect();
export const msg = (tr, en) => (lang === 'tr' ? tr : en);
