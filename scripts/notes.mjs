// Obsidian notes: keeps the channels' Markdown files in the user's Obsidian vault, both ways.
//   npm run notes -- sync      copy new and changed notes between workspace/channels and the vault
//   npm run notes -- status    show the vault and what would change
// The vault is set in workspace/office.config.json: { "obsidian": { "vault": "C:/Users/me/Notes", "folder": "Framecrew" } }
// Only .md files are synced (never audio, video or pictures). Nothing is ever deleted. When a note changed on both sides
// since the last sync, the project's version is kept and the vault's version is saved next to it as "<name> (vault).md".
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['assets', 'audio', 'sound', 'output', 'covers', 'brand', 'stats', 'node_modules', '.versions']);
const hashOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };

function markdownFiles(base) {
  const found = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(full); } else if (entry.name.endsWith('.md') && !entry.name.endsWith(' (vault).md')) found.push(path.relative(base, full).split(path.sep).join('/'));
    }
  };
  walk(base);
  return found;
}

/** A note per channel listing its videos with links, so the vault shows the whole channel at a glance. */
function writeIndex(channelsDir, target) {
  for (const channel of existsSync(channelsDir) ? readdirSync(channelsDir, { withFileTypes: true }) : []) {
    if (!channel.isDirectory()) continue;
    const videosDir = path.join(channelsDir, channel.name, 'videos');
    const rows = (existsSync(videosDir) ? readdirSync(videosDir, { withFileTypes: true }) : []).filter((entry) => entry.isDirectory()).map((entry) => {
      const dir = path.join(videosDir, entry.name);
      const publish = readJson(path.join(dir, 'publish.json'), {});
      const status = existsSync(path.join(dir, 'upload.json')) ? 'uploaded' : existsSync(path.join(dir, 'output', 'video.mp4')) ? 'rendered' : existsSync(path.join(dir, 'script.md')) ? 'script' : 'idea';
      const link = existsSync(path.join(dir, 'script.md')) ? `[[videos/${entry.name}/script\\|${publish.title ?? entry.name}]]` : (publish.title ?? entry.name);
      return `| ${link} | ${status} | ${publish.publishAt ?? ''} |`;
    });
    const note = [
      '---', 'tags: [channel-office]', `channel: ${channel.name}`, '---', '',
      `# ${channel.name}`, '',
      '[[profile]] · [[plan]] · [[memory|Hatırlanacaklar / To remember]] · [[lessons]] · [[variety]]', '',
      '| Video | Status | Publish |', '| --- | --- | --- |', ...rows, '',
      '_Written by Framecrew on every sync. Edit the other notes, not this one._', '',
    ].join('\n');
    const file = path.join(target, channel.name, 'Videos.md');
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, note);
  }
}

/**
 * Two-way sync of .md files between `projectDir` and `vaultDir`. `state` holds each file's hash at the last sync.
 * Returns { copiedToVault, copiedToProject, conflicts, state }.
 */
export function syncNotes(projectDir, vaultDir, state = {}, { dryRun = false } = {}) {
  const result = { copiedToVault: [], copiedToProject: [], conflicts: [], state: { ...state } };
  const files = new Set([...markdownFiles(projectDir), ...markdownFiles(vaultDir)]);
  for (const relative of [...files].sort()) {
    if (relative.endsWith('/Videos.md') && !existsSync(path.join(projectDir, relative))) continue; // generated in the vault
    const inProject = path.join(projectDir, relative);
    const inVault = path.join(vaultDir, relative);
    const copy = (from, to, list) => { list.push(relative); if (!dryRun) { mkdirSync(path.dirname(to), { recursive: true }); copyFileSync(from, to); } };
    const a = existsSync(inProject) ? hashOf(inProject) : null;
    const b = existsSync(inVault) ? hashOf(inVault) : null;
    const last = state[relative];
    if (a && !b) copy(inProject, inVault, result.copiedToVault);
    else if (b && !a) copy(inVault, inProject, result.copiedToProject);
    else if (a !== b) {
      if (a === last) copy(inVault, inProject, result.copiedToProject);
      else if (b === last) copy(inProject, inVault, result.copiedToVault);
      else {
        // Changed on both sides: keep the project's text, save the vault's text next to it, then align the vault.
        result.conflicts.push(relative);
        if (!dryRun) {
          copyFileSync(inVault, inVault.replace(/\.md$/, ' (vault).md'));
          copyFileSync(inProject, inVault);
        }
      }
    }
    if (!dryRun && existsSync(inProject)) result.state[relative] = hashOf(inProject);
  }
  return result;
}

function main([command]) {
  const config = readJson(path.join(root, 'workspace', 'office.config.json'), {});
  const vault = config.obsidian?.vault;
  if (!vault) {
    console.log(msg('Obsidian ayarlı değil. office.config.json içine şunu ekle: "obsidian": { "vault": "<kasa klasörü>", "folder": "Framecrew" }', 'Obsidian is not set. Add to office.config.json: "obsidian": { "vault": "<vault folder>", "folder": "Framecrew" }'));
    return;
  }
  if (!existsSync(path.join(vault, '.obsidian'))) console.log(msg(`Uyarı: ${vault} bir Obsidian kasası gibi görünmüyor (.obsidian klasörü yok).`, `Warning: ${vault} does not look like an Obsidian vault (no .obsidian folder).`));
  const target = path.join(vault, config.obsidian.folder || (existsSync(path.join(vault, 'Channel Office')) ? 'Channel Office' : 'Framecrew'));
  const channelsDir = path.join(root, 'workspace', 'channels');
  const stateFile = path.join(root, 'workspace', '.office', 'notes-sync.json');
  const dryRun = command !== 'sync';
  const result = syncNotes(channelsDir, target, readJson(stateFile, {}), { dryRun });
  if (!dryRun) {
    mkdirSync(path.dirname(stateFile), { recursive: true });
    writeFileSync(stateFile, `${JSON.stringify(result.state, null, 2)}\n`);
    writeIndex(channelsDir, target);
  }
  const line = (label, list) => list.length && console.log(`${label} (${list.length}): ${list.slice(0, 12).join(', ')}${list.length > 12 ? ' ...' : ''}`);
  console.log(`${msg('Kasa', 'Vault')}: ${target}${dryRun ? msg(' (deneme, hiçbir şey değişmedi)', ' (dry run, nothing changed)') : ''}`);
  line(msg('Kasaya', 'To the vault'), result.copiedToVault);
  line(msg('Projeye', 'To the project'), result.copiedToProject);
  line(msg('İki tarafta da değişmiş (kasa sürümü "(vault).md" olarak saklandı)', 'Changed on both sides (vault version kept as "(vault).md")'), result.conflicts);
  if (!result.copiedToVault.length && !result.copiedToProject.length && !result.conflicts.length) console.log(msg('Her şey güncel.', 'Everything is up to date.'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
