// Checks the words of a video before anything is recorded or drawn: npm run words -- "<video folder>"
// Reads script.md, research.md and scenes.json (if it exists) and the other videos of the channel; writes output/check/words.md.
//   FAIL  a place still marked [source needed], or sentences copied from another video of the channel
//   WARN  figures that are not in research.md, worn-out phrases, paragraphs and sentences that are too long, prompts that ask for writing
// It is a word list, not a reader: a WARN is a place to look at, not an order.
// The idea and part of the phrase lists come from Vidbucks' words_check.py and facts_check.py (MIT, see THIRD_PARTY_NOTICES.md).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { platformFolders, videoFolders } from '../apps/server/src/videoFolders.js';
import { msg } from './lang.mjs';

const wornOut = [
  // English
  'in a world where', 'little did they know', 'against all odds', 'nothing would ever be the same', 'the rest is history',
  'everything changed', 'a testament to', 'a tapestry of', 'embark on', "let's dive in", 'dive into', 'delve', 'game[- ]changer',
  "in today's fast-paced world", 'buckle up', 'more than just a', 'one thing is certain', 'nestled', 'seamlessly', 'follow your dreams',
  "in today's video", 'welcome back to',
  // Turkish
  'gerisi tarih', 'hiçbir şey eskisi gibi olmayacak', 'her şey değişti', 'tüm zorluklara rağmen', 'kesin olan bir şey var',
  'zamanın ötesinde', 'hayallerinin peşinden', 'derinlerine dal\\p{L}*', 'kilidini aç\\p{L}*', 'nefes kesici', 'göz kamaştırıcı', 'büyüleyici bir',
  'hayal bile edemezsiniz', 'inanılmaz ama gerçek', 'hiç düşündünüz mü', 'yolculuğa çık\\p{L}*', 'bugünkü videomuzda', 'kanalıma hoş geldiniz',
];
const wornOutPattern = new RegExp(`(?<!\\p{L})(${wornOut.join('|')})(?!\\p{L})`, 'giu');
const missingSource = /\[(source needed|kaynak gerekli|kaynak gerekiyor|kaynak lazım)\]/i;
const asksForWriting = /\b(captions?|subtitles?|text reading|text that says|sign that says|with the words?|labell?ed)\b/i;
const forbidsWriting = /\b(no|without)\b[^.]{0,30}\b(text|writing|letters|words|captions|subtitles)\b/i;

const lower = (text) => text.replaceAll('İ', 'i').toLocaleLowerCase('tr').replaceAll('ı', 'i').normalize('NFC');
const words = (text) => text.match(/[\p{L}\p{N}'’-]+/gu) ?? [];

/** Spoken paragraphs of a script with their line numbers (headings, tables, comments and lists of notes are left out). */
export function paragraphs(markdown) {
  const found = [];
  let current = null;
  const lines = markdown.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, ' ')).split(/\r?\n/);
  lines.forEach((line, index) => {
    const spoken = line.trim() && !/^\s*(#|\||---|===|```)/.test(line);
    if (!spoken) { current = null; return; }
    if (!current) { current = { line: index + 1, text: '' }; found.push(current); }
    current.text = `${current.text} ${line.trim().replace(/^>\s?/, '').replace(/[*_`]/g, '')}`.trim();
  });
  return found;
}
export const sentences = (text) => text.split(/(?<=[.!?…])\s+/).map((part) => part.trim()).filter(Boolean);

/** Figures as plain digits: "1,200", "1.200" and "1200" are the same; "3.5" and "3,5" too. */
export function figures(text) {
  return [...text.matchAll(/\d+(?:[.,]\d+)*/g)].map(([raw]) => ({
    raw,
    value: /^\d{1,3}([.,]\d{3})+$/.test(raw) ? raw.replace(/[.,]/g, '') : raw.replaceAll(',', '.'),
  }));
}

export function checkWords({ script, research = null, scenes = [], others = [] }) {
  const findings = [];
  const add = (level, id, line, quote, text) => findings.push({ level, id, line, quote: quote.length > 120 ? `${quote.slice(0, 117)}...` : quote, text });
  const known = research === null ? null : new Set(figures(research).map(({ value }) => value));
  const earlier = new Map();
  for (const other of others) {
    for (const paragraph of paragraphs(other.script)) for (const sentence of sentences(paragraph.text)) if (words(sentence).length >= 6) earlier.set(words(lower(sentence)).join(' '), other.name);
  }
  for (const { line, text } of paragraphs(script)) {
    if (missingSource.test(text)) add('FAIL', 'source', line, text, msg('Kaynağı olmayan yer duruyor.', 'A place without a source is still here.'));
    const count = words(text).length;
    if (count > 45) add('WARN', 'long-paragraph', line, text, msg(`Paragraf ${count} kelime; tek resim için uzun, böl.`, `The paragraph has ${count} words; too long for one picture, split it.`));
    for (const sentence of sentences(text)) {
      const length = words(sentence).length;
      if (length > 28) add('WARN', 'long-sentence', line, sentence, msg(`Cümle ${length} kelime; dinlerken zor, böl.`, `The sentence has ${length} words; hard to follow by ear, split it.`));
      const copied = length >= 6 && earlier.get(words(lower(sentence)).join(' '));
      if (copied) add('FAIL', 'copied', line, sentence, msg(`Aynı cümle "${copied}" videosunda da var.`, `The same sentence is in the video "${copied}".`));
    }
    for (const [phrase] of text.matchAll(wornOutPattern)) add('WARN', 'worn-out', line, phrase, msg('Kalıp ifade; yerine somut bir bilgi ya da görüntü koy.', 'A worn-out phrase; put a concrete fact or image there.'));
    if (known) for (const { raw, value } of figures(text)) if (!known.has(value)) add('WARN', 'figure', line, raw, msg('Bu sayı research.md içinde yok; kaynağını kontrol et.', 'This figure is not in research.md; check its source.'));
  }
  const opening = sentences(paragraphs(script)[0]?.text ?? '')[0] ?? '';
  if (words(opening).length > 25) add('WARN', 'hook', paragraphs(script)[0].line, opening, msg('İlk cümle 25 kelimeden uzun.', 'The first sentence is longer than 25 words.'));
  scenes.forEach((scene, index) => {
    const prompt = String(scene.prompt ?? '');
    if (asksForWriting.test(prompt) && !forbidsWriting.test(prompt)) add('WARN', 'prompt-writing', null, `${msg('Sahne', 'Scene')} ${scene.id ?? index + 1}: ${prompt}`, msg('Görsel tarifi yazı istiyor; modeller yazıyı bozar, yazıyı kurguda ekle.', 'The prompt asks for writing; models garble it, add writing in the edit.'));
  });
  return findings;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  const videoDir = path.resolve(folder ?? '');
  const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);
  const script = read(path.join(videoDir, 'script.md'));
  if (!folder || script === null) { console.error(`${msg('script.md bulunamadı', 'script.md not found')}: ${videoDir}\nUsage: npm run words -- "<video folder>"`); process.exit(1); }
  const channelDir = platformFolders.includes(path.basename(path.dirname(videoDir))) ? path.resolve(videoDir, '..', '..', '..') : path.resolve(videoDir, '..', '..');
  const others = videoFolders(channelDir)
    .filter(({ dir }) => dir !== videoDir)
    .map(({ name, dir }) => ({ name, script: read(path.join(dir, 'script.md')) }))
    .filter((other) => other.script !== null);
  // Reference videos that were studied: none of their sentences may turn up in ours.
  const referencesDir = path.join(channelDir, 'research', 'references');
  for (const name of existsSync(referencesDir) ? readdirSync(referencesDir) : []) {
    const transcript = read(path.join(referencesDir, name, 'transcript.txt'));
    if (transcript !== null) others.push({ name: `research/references/${name}`, script: transcript });
  }
  const scenes = JSON.parse(read(path.join(videoDir, 'scenes.json')) ?? '{}').scenes ?? [];
  const findings = checkWords({ script, research: read(path.join(videoDir, 'research.md')), scenes, others });
  const count = (level) => findings.filter((finding) => finding.level === level).length;
  const report = [
    `# ${msg('Metin denetimi', 'Words check')}: ${path.basename(videoDir)}`, '',
    `FAIL ${count('FAIL')}, WARN ${count('WARN')}. ${msg(`${others.length} başka videoyla karşılaştırıldı.`, `Compared with ${others.length} other video(s).`)} ${msg('WARN bakılacak yerdir, emir değildir.', 'A WARN is a place to look at, not an order.')}`, '',
    ...findings.map(({ level, id, line, quote, text }) => `- **${level}** [${id}] ${line ? `${msg('satır', 'line')} ${line}: ` : ''}"${quote}" - ${text}`), '',
  ].join('\n');
  mkdirSync(path.join(videoDir, 'output', 'check'), { recursive: true });
  writeFileSync(path.join(videoDir, 'output', 'check', 'words.md'), report);
  console.log(report);
  process.exitCode = count('FAIL') ? 2 : 0;
}
