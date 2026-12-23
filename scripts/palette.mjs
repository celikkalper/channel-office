// Colour palettes for a channel or one video, from Color Hunt (https://colorhunt.co) or any list of colours.
//   npm run palette -- show "<link or colours>"                      which colour would be used for what
//   npm run palette -- set  "<link or colours>" "<folder>" [--light]  writes palette.json into a channel or video folder
// A Color Hunt link has its four colours in the address (colorhunt.co/palette/222831393e46ffd369eeeeee), so nothing is downloaded.
// Colours can also be given as "#222831 #393e46 #ffd369 #eeeeee". --light puts writing on a light ground (dark is the default).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

/** The colours of a palette link or a list, as #rrggbb. Links of other sites are not read: their address may hold anything. */
export function readColors(input) {
  const link = input.match(/colorhunt\.co\/palette\/((?:[0-9a-f]{6}){2,8})(?![0-9a-z])/i);
  const found = link ? link[1].match(/.{6}/g) : /https?:\/\//i.test(input) ? [] : [...input.matchAll(/(?<![0-9a-z])#?([0-9a-f]{6})(?![0-9a-z])/gi)].map(([, color]) => color);
  return [...new Set(found.map((color) => `#${color.toLowerCase()}`))];
}

const channels = (color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
const luminance = (color) => channels(color).map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
/** WCAG contrast, 1 to 21. */
export const contrast = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
const strength = (color) => { const values = channels(color); return Math.max(...values) - Math.min(...values); };
const mix = (color, other, share) => `#${channels(color).map((value, index) => Math.round(value + (channels(other)[index] - value) * share).toString(16).padStart(2, '0')).join('')}`;
/** Moves a colour towards black or white until writing on it (or in it) can be read. */
const until = (color, against, target, wanted) => { let next = color; for (let share = 0; contrast(next, against) < wanted && share < 1; share += 0.05) next = mix(color, target, share + 0.05); return next; };

/** Gives every colour a job. The palette's own colours are kept; only the ground and the writing are adjusted when they could not be read. */
export function assignRoles(colors, { light = false } = {}) {
  if (colors.length < 2) return null;
  const sorted = [...colors].sort((a, b) => luminance(a) - luminance(b));
  const [ground, writing] = light ? [sorted.at(-1), sorted[0]] : [sorted[0], sorted.at(-1)];
  // A palette of middle tones only: push the ground first, then the writing.
  const bg = until(ground, writing, light ? '#ffffff' : '#000000', 7);
  const ink = until(writing, bg, light ? '#000000' : '#ffffff', 7);
  const rest = sorted.filter((color) => color !== ground && color !== writing).sort((a, b) => strength(b) - strength(a));
  const accent = rest[0] ?? mix(bg, ink, 0.6);
  const accent2 = rest[1] ?? mix(accent, ink, 0.4);
  return { bg, ink, accent, accent2, highlight: mix(accent, '#ffffff', 0.45) };
}

function describe(colors, roles) {
  const names = { bg: msg('Zemin', 'Ground'), ink: msg('Yazı', 'Writing'), accent: msg('Vurgu', 'Accent'), accent2: msg('İkinci vurgu', 'Second accent'), highlight: msg('Parlak ton', 'Highlight') };
  const changed = ['bg', 'ink'].filter((role) => !colors.includes(roles[role]));
  return [
    `${msg('Palet', 'Palette')}: ${colors.join(' ')}`,
    ...Object.entries(names).map(([role, name]) => `  ${name}: ${roles[role]}`),
    `  ${msg('Yazı okunabilirliği', 'Readability of writing')}: ${contrast(roles.bg, roles.ink).toFixed(1)}:1`,
    ...(contrast(roles.accent, roles.bg) < 3 ? [msg('  Vurgu rengi zeminde zor seçiliyor; onunla yazı yazma, dolgu ya da şekil olarak kullan.', '  The accent is hard to see on the ground; use it for shapes, not for writing.')] : []),
    ...(changed.length ? [msg('  Paletin tonları birbirine yakın; yazı okunsun diye zemin ya da yazı rengi koyulaştırıldı/açıldı.', '  The palette has similar tones; the ground or the writing was made darker or lighter so it can be read.')] : []),
  ].join('\n');
}

function main([command, input, folder, ...rest]) {
  const args = [input, folder, ...rest].filter(Boolean);
  if (!['show', 'set'].includes(command) || !input) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].split('\n').map((line) => line.replace(/^\/\/ ?/, '')).join('\n')); return; }
  const colors = readColors(input);
  const roles = assignRoles(colors, { light: args.includes('--light') });
  if (!roles) { console.error(msg('Palet okunamadı. Color Hunt\'ta bir palete tıkla ve adres çubuğundaki linki kopyala, ya da renkleri yaz: "#222831 #393e46 #ffd369 #eeeeee"', 'No palette could be read. Click a palette on Color Hunt and copy the link from the address bar, or write the colours: "#222831 #393e46 #ffd369 #eeeeee"')); process.exit(1); }
  console.log(describe(colors, roles));
  if (command === 'show') return;
  const target = path.resolve(folder ?? '');
  if (!folder || folder.startsWith('--') || !existsSync(target)) { console.error(msg('Klasör bulunamadı.', 'Folder not found.')); process.exit(1); }
  mkdirSync(target, { recursive: true });
  const file = path.join(target, 'palette.json');
  writeFileSync(file, `${JSON.stringify({ source: /colorhunt\.co/i.test(input) ? input.trim() : 'colours', colors, roles }, null, 2)}\n`);
  console.log(file);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
