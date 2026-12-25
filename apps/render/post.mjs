// Instagram pictures: carousels, single pictures, stories and Reel covers, drawn from post.json (no credits).
//   npm run post -- render "<post folder>"     output/01.jpg, 02.jpg..., output/preview.jpg (all slides) and output/check/post.md
//   npm run post -- check  "<post folder>"     only the checks of post.json and publish.json
//   npm run post -- grid   "<channel folder>"  instagram/grid.jpg: how the newest nine posts look beside each other on the profile
// post.json: { "format": "carousel"|"image"|"story"|"reel-cover", "size": "portrait"|"tall", "font": "clean"|"bold"|"wide"|"book", "handle": "@name", "slides": [...] }
// The slides are described in setup/guides/instagram.md. Colours come from palette.json: the post's own, the video's, or the channel's.
import { bundle } from '@remotion/bundler';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCalendar } from '../server/src/calendar.js';
import { msg } from '../../scripts/lang.mjs';
import { checkColors, checkPost, checkPublish } from './postCheck.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const channels = path.resolve(here, '..', '..', 'workspace', 'channels');
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const fail = (text) => { console.error(text); process.exit(1); };
const standard = { bg: '#10282f', ink: '#ffffff', accent: '#ffb703', accent2: '#8ecae6', highlight: '#ffe08a' };

/** The nearest palette.json above the post, up to the channel's own folder. */
export function colorsFor(dir, stop) {
  for (let place = path.resolve(dir); ; place = path.dirname(place)) {
    const roles = readJson(path.join(place, 'palette.json'))?.roles;
    if (roles && ['bg', 'ink', 'accent'].every((key) => /^#[0-9a-f]{6}$/i.test(roles[key] ?? ''))) return { ...standard, accent2: roles.accent, highlight: roles.accent, ...roles };
    // instagram/ has a profile.md of its own; the channel's lies above it.
    if (place === stop || (path.basename(place) !== 'instagram' && existsSync(path.join(place, 'profile.md'))) || path.dirname(place) === place) break;
  }
  return standard;
}

async function studio(files) {
  const publicDir = mkdtempSync(path.join(os.tmpdir(), 'framecrew-post-'));
  for (const [from, to] of files) cpSync(from, path.join(publicDir, to));
  const serveUrl = await bundle({ entryPoint: path.join(here, 'src', 'index.ts'), publicDir });
  const browserExecutable = process.env.REMOTION_BROWSER || null;
  const browser = await openBrowser('chrome', { browserExecutable });
  const draw = async (id, inputProps, output, onLog = () => {}) => {
    const composition = await selectComposition({ serveUrl, id, inputProps, browserExecutable, puppeteerInstance: browser });
    await renderStill({ composition, serveUrl, output, inputProps, browserExecutable, puppeteerInstance: browser, imageFormat: 'jpeg', jpegQuality: 95, onBrowserLog: ({ text }) => onLog(text), overwrite: true });
    return composition;
  };
  const close = async () => { await browser.close({ silent: true }); rmSync(publicDir, { recursive: true, force: true }); rmSync(serveUrl, { recursive: true, force: true }); };
  return { draw, close };
}
const asData = (file) => `data:image/${/\.png$/i.test(file) ? 'png' : 'jpeg'};base64,${readFileSync(file).toString('base64')}`;
const line = (item) => `${item.level}${item.slide ? ` ${msg('kare', 'slide')} ${item.slide}` : ''}: ${msg(...item.text)}`;

function report(dir, title, found) {
  const failed = found.some((item) => item.level === 'FAIL');
  mkdirSync(path.join(dir, 'output', 'check'), { recursive: true });
  writeFileSync(path.join(dir, 'output', 'check', 'post.md'), [`# ${title}`, '', failed ? 'FAIL' : 'PASS', '', ...found.map((item) => `- ${line(item)}`), ...(found.length ? [] : [msg('Sorun yok.', 'No problems.')]), ''].join('\n'));
  for (const item of found) console.log(line(item));
  return failed;
}

async function main([command, target]) {
  if (!['render', 'check', 'grid'].includes(command) || !target) fail(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].split('\n').map((text) => text.replace(/^\/\/ ?/, '')).join('\n'));
  const dir = path.resolve(target);
  if (command === 'grid') return grid(dir);
  const post = readJson(path.join(dir, 'post.json'));
  if (!post) fail(msg(`post.json yok ya da okunamıyor: ${dir}`, `post.json is missing or cannot be read: ${dir}`));
  const colors = colorsFor(dir);
  const publish = readJson(path.join(dir, 'publish.json'));
  const found = [...checkPost(post, dir), ...checkPublish(publish, post), ...checkColors(colors)];
  const title = publish?.title ?? path.basename(dir);
  const blocked = checkPost(post, dir).some((item) => item.level === 'FAIL');
  if (command === 'check' || blocked) process.exit(report(dir, title, found) ? 1 : 0);

  const files = [];
  const slides = post.slides.map((slide, at) => {
    if (!slide.image) return slide;
    const name = `${at + 1}${path.extname(slide.image).toLowerCase()}`;
    files.push([path.resolve(dir, slide.image), name]);
    return { ...slide, image: name };
  });
  const size = post.format === 'story' || post.format === 'reel-cover' ? 'story' : post.size === 'tall' ? 'tall' : 'portrait';
  const output = path.join(dir, 'output');
  mkdirSync(output, { recursive: true });
  const { draw, close } = await studio(files);
  try {
    const made = [];
    for (const [at, slide] of slides.entries()) {
      const file = path.join(output, `${String(at + 1).padStart(2, '0')}.jpg`);
      let fit = null;
      const { width, height } = await draw('Post', { slide, index: at + 1, count: slides.length, size, reelCover: post.format === 'reel-cover', font: post.font ?? 'clean', handle: post.handle, colors }, file, (text) => { const seen = /POSTFIT (\{.*\})/.exec(text); if (seen) fit = JSON.parse(seen[1]); });
      if (fit?.over) found.push({ level: 'FAIL', slide: at + 1, text: ['Yazı en küçük boyda bile sığmıyor; kısalt ya da ikiye böl', 'The writing does not fit even at its smallest; shorten it or split it'] });
      else if (fit && fit.scale < 0.8) found.push({ level: 'WARN', slide: at + 1, text: [`Yazı sığsın diye %${Math.round(fit.scale * 100)} boya küçüldü; kısaltmak daha iyi`, `The writing was reduced to ${Math.round(fit.scale * 100)}% to fit; shorter is better`] });
      made.push({ image: asData(file), ratio: height / width });
      console.log(`output/${path.basename(file)} (${width} x ${height})`);
    }
    // Slides of an earlier, longer version would otherwise be posted with it.
    for (const name of readdirSync(output)) if (/^\d{2}\.jpg$/.test(name) && Number(name.slice(0, 2)) > made.length) rmSync(path.join(output, name));
    const columns = Math.min(made.length, 4);
    await draw('PostSheet', { tiles: made, columns, width: Math.max(700, columns * 460), crop: false, background: '#e9e9e9' }, path.join(output, 'preview.jpg'));
    console.log('output/preview.jpg');
  } finally { await close(); }
  process.exit(report(dir, title, found) ? 1 : 0);
}

async function grid(channel) {
  if (path.dirname(channel) !== channels && !existsSync(path.join(channel, 'profile.md'))) fail(msg(`Kanal klasörü değil: ${channel}`, `Not a channel folder: ${channel}`));
  const slug = path.basename(channel);
  const root = path.dirname(channel);
  const items = readCalendar(root).items.filter((item) => item.channel === slug && item.kind === 'instagram' && item.format !== 'story' && item.cover).sort((a, b) => String(b.at ?? 'z').localeCompare(String(a.at ?? 'z'))).slice(0, 9);
  if (!items.length) fail(msg('Henüz çizilmiş Instagram gönderisi yok.', 'No Instagram post has been drawn yet.'));
  const { draw, close } = await studio([]);
  const file = path.join(channel, 'instagram', 'grid.jpg');
  mkdirSync(path.dirname(file), { recursive: true });
  try { await draw('PostSheet', { tiles: items.map((item) => ({ image: asData(path.join(root, item.cover)), ratio: 4 / 3 })), columns: 3, width: 1080, crop: true, background: '#ffffff' }, file); } finally { await close(); }
  console.log(`instagram/grid.jpg (${items.length})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
