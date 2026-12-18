// Usage: npm run fetch -- <https url> <target file under workspace/channels>
// Downloads a file a provider returned as a link (ElevenLabs, Higgsfield, Topview) into a channel folder.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const channels = path.join(root, 'workspace', 'channels');
const allowed = /\.(mp3|wav|m4a|png|jpe?g|webp|mp4|webm|mov|srt)$/i;
const maxBytes = 500 * 1024 * 1024;

function fail(text) {
  console.error(text);
  process.exit(1);
}

const [url, target] = process.argv.slice(2);
if (!url || !target) fail(msg('Kullanım: npm run fetch -- <https bağlantısı> <hedef dosya>', 'Usage: npm run fetch -- <https url> <target file>'));
let parsed;
try { parsed = new URL(url); } catch { fail(msg('Geçersiz bağlantı.', 'Invalid URL.')); }
if (parsed.protocol !== 'https:') fail(msg('Yalnızca https bağlantıları indirilir.', 'Only https links are downloaded.'));
if (['localhost', '127.0.0.1', '::1'].includes(parsed.hostname) || /^(10|192\.168|169\.254)\./.test(parsed.hostname)) {
  fail(msg('Yerel adreslerden indirme yapılmaz.', 'Local addresses are not downloaded from.'));
}

const destination = path.resolve(root, target);
if (!destination.startsWith(channels + path.sep)) fail(msg('Hedef workspace/channels altında olmalı.', 'The target must be under workspace/channels.'));
if (!allowed.test(destination)) fail(msg('Bu dosya türü indirilmez.', 'This file type is not downloaded.'));

const response = await fetch(parsed, { redirect: 'follow', signal: AbortSignal.timeout(300_000) });
if (!response.ok) fail(msg(`İndirilemedi: ${response.status}`, `Download failed: ${response.status}`));
const size = Number(response.headers.get('content-length') ?? 0);
if (size > maxBytes) fail(msg('Dosya çok büyük.', 'The file is too large.'));
const bytes = Buffer.from(await response.arrayBuffer());
if (bytes.length > maxBytes) fail(msg('Dosya çok büyük.', 'The file is too large.'));
mkdirSync(path.dirname(destination), { recursive: true });
writeFileSync(destination, bytes);
console.log(msg(`Hazır: ${path.relative(root, destination)} (${Math.round(bytes.length / 1024)} KB)`, `Done: ${path.relative(root, destination)} (${Math.round(bytes.length / 1024)} KB)`));
