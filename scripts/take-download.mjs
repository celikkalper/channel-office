// Usage: npm run take -- "<part of the file name>" "<target file under workspace/channels>"
// Copies a file the browser just downloaded (e.g. a YouTube Audio Library track) from the Downloads folder into a channel folder.
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const channels = path.join(root, 'workspace', 'channels');
const allowed = /\.(mp3|wav|m4a|ogg|png|jpe?g|webp|mp4|webm|mov|srt)$/i;
const maxAgeMs = 2 * 60 * 60 * 1000;

function fail(text) {
  console.error(text);
  process.exit(1);
}

const [part, target] = process.argv.slice(2);
if (!part || !target) fail(msg('Kullanım: npm run take -- "<dosya adının bir kısmı>" "<hedef dosya>"', 'Usage: npm run take -- "<part of the file name>" "<target file>"'));

const destination = path.resolve(root, target);
if (!destination.startsWith(channels + path.sep)) fail(msg('Hedef workspace/channels altında olmalı.', 'The target must be under workspace/channels.'));
if (!allowed.test(destination)) fail(msg('Bu dosya türü alınmaz.', 'This file type is not taken.'));

const folders = [process.env.CHANNEL_OFFICE_DOWNLOADS, path.join(os.homedir(), 'Downloads'), path.join(os.homedir(), 'İndirilenler')].filter(Boolean);
const needle = part.toLowerCase();
const candidates = folders.filter((folder) => existsSync(folder)).flatMap((folder) => readdirSync(folder, { withFileTypes: true })
  .filter((entry) => entry.isFile() && allowed.test(entry.name) && entry.name.toLowerCase().includes(needle))
  .map((entry) => {
    const file = path.join(folder, entry.name);
    return { file, mtimeMs: statSync(file).mtimeMs };
  }))
  .filter((item) => Date.now() - item.mtimeMs < maxAgeMs)
  .sort((a, b) => b.mtimeMs - a.mtimeMs);

if (!candidates.length) {
  fail(msg(`İndirilenler klasöründe son iki saatte "${part}" içeren bir dosya yok.`, `No file containing "${part}" was downloaded in the last two hours.`));
}
mkdirSync(path.dirname(destination), { recursive: true });
copyFileSync(candidates[0].file, destination);
console.log(msg(`Alındı: ${path.basename(candidates[0].file)} → ${path.relative(root, destination)}`, `Taken: ${path.basename(candidates[0].file)} → ${path.relative(root, destination)}`));
