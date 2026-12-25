// Measures a finished render, so the quality checker works with numbers and pictures instead of guesses.
// Runs by itself after every render; by hand: npm run check -- "<video folder>" [--draft]
// Writes output/check/report.md, report.json, scenes-N.png (one frame per scene) and hook.png (the first 2.5 seconds).
// The ffmpeg that comes with Remotion is used, nothing has to be installed.
// The idea of a measured gate and several of the checks come from Vidbucks (MIT, see THIRD_PARTY_NOTICES.md); the code is our own.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { readPorts } from '../server/src/ports.js';
import { msg } from '../../scripts/lang.mjs';
import { tooShort } from '../../scripts/readingTime.mjs';

export const SAMPLE_FPS = 12;
const WIDTH = 64;
const HEIGHT = 36;
export const limits = {
  soundTail: 0.5,       // seconds the sound may outlast the picture
  black: 0.5,           // seconds of black picture
  still: 4,             // seconds without any visible change
  stillStep: 0.12,      // mean change (0-255) of a quarter second under which the picture counts as not moving
  hookStep: 0.6,        // the first two seconds should change more than this
  silence: 1.5,         // seconds without sound
  loudnessTolerance: 2, // LU away from the target
  truePeak: -0.5,       // dBTP
  flashes: 3,           // flashes per second (WCAG 2.3.1)
};
export const DEFAULT_LOUDNESS = -14;

// Loaded when first needed: the measuring functions can be tested without Remotion installed.
let internals = null;
const loadFfmpeg = async () => { internals ??= (await import('@remotion/renderer')).RenderInternals; };
const ff = (bin, args, options = {}) => internals.callFf({ bin, args, indent: false, logLevel: 'error', binariesDirectory: null, cancelSignal: undefined, options });

/** Runs the ffmpeg of Remotion, for other scripts of the office. */
export async function runFfmpeg(args) { await loadFfmpeg(); return ff('ffmpeg', args); }

/** Decodes the video in one pass and hands over every small frame. */
export async function eachFrame(file, { fps, width, height, pixelFormat }, onFrame) {
  const bytes = width * height * (pixelFormat === 'gray' ? 1 : 3);
  const child = ff('ffmpeg', ['-v', 'error', '-i', file, '-an', '-r', String(fps), '-vf', `scale=${width}:${height}`, '-pix_fmt', pixelFormat, '-c:v', 'rawvideo', '-f', 'image2pipe', '-'], { buffer: false });
  let rest = Buffer.alloc(0);
  let index = 0;
  for await (const chunk of child.stdout) {
    rest = rest.length ? Buffer.concat([rest, chunk]) : chunk;
    while (rest.length >= bytes) {
      onFrame(rest.subarray(0, bytes), index);
      index += 1;
      rest = rest.subarray(bytes);
    }
  }
  await child;
  return index;
}

/** Groups neighbouring indexes for which the test holds into { start, end } spans in seconds. */
export function spans(length, test, step, minimum) {
  const found = [];
  let from = -1;
  for (let index = 0; index <= length; index += 1) {
    const hit = index < length && test(index);
    if (hit && from < 0) from = index;
    if (!hit && from >= 0) {
      if ((index - from) * step >= minimum) found.push({ start: from * step, end: index * step });
      from = -1;
    }
  }
  return found;
}

/** Picture measurements from small grey frames (SAMPLE_FPS per second). */
export function measureFrames(frames, limit = limits) {
  const quarter = SAMPLE_FPS / 4;
  const brightness = frames.map((frame) => frame.reduce((sum, value) => sum + value, 0) / frame.length);
  const difference = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i] - b[i]); return sum / a.length; };
  const steps = [];
  for (let index = 0; index + quarter < frames.length; index += quarter) steps.push(difference(frames[index], frames[index + quarter]));
  const black = spans(frames.length, (index) => brightness[index] < 8, 1 / SAMPLE_FPS, limit.black);
  const still = spans(steps.length, (index) => steps[index] < limit.stillStep, 0.25, limit.still);
  // A flash is a jump up and back down (or the other way) over at least a quarter of the picture.
  const jumps = [];
  for (let index = 1; index < frames.length; index += 1) {
    let up = 0;
    let down = 0;
    for (let i = 0; i < frames[index].length; i += 1) {
      const change = frames[index][i] - frames[index - 1][i];
      if (change > 40) up += 1; else if (change < -40) down += 1;
    }
    const area = frames[index].length / 4;
    jumps.push(up >= area ? 1 : down >= area ? -1 : 0);
  }
  let flashAt = null;
  for (let index = 0; index < jumps.length && flashAt === null; index += 1) {
    let turns = 0;
    let last = 0;
    for (const jump of jumps.slice(index, index + SAMPLE_FPS)) if (jump && jump !== last) { turns += 1; last = jump; }
    if (turns / 2 > limit.flashes) flashAt = index / SAMPLE_FPS;
  }
  const hookSteps = steps.slice(0, 8);
  return { black, still, flashAt, hookChange: hookSteps.length ? Math.max(...hookSteps) : 0, steps };
}

/** Scene times from the caption file the render writes. */
export function readSceneTimes(srt) {
  const seconds = (stamp) => { const [h, m, s] = stamp.replace(',', '.').split(':').map(Number); return h * 3600 + m * 60 + s; };
  return [...srt.matchAll(/(\d+:\d+:\d+,\d+) --> (\d+:\d+:\d+,\d+)/g)].map(([, from, to]) => ({ start: seconds(from), end: seconds(to) }));
}

/** Scenes cut on a timer: all nearly the same length. */
export function isMetronome(times) {
  if (times.length < 6) return false;
  const lengths = times.map(({ start, end }) => end - start);
  const mean = lengths.reduce((sum, value) => sum + value, 0) / lengths.length;
  const deviation = Math.sqrt(lengths.reduce((sum, value) => sum + (value - mean) ** 2, 0) / lengths.length);
  return deviation / mean < 0.1;
}

async function loudnessPass(file, filter) {
  const child = await ff('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', filter, '-f', 'null', '-'], { reject: false });
  return child.stderr;
}
const parseLoudness = (log) => { const block = log.match(/\{[^{}]*"input_i"[^{}]*\}/); return block ? JSON.parse(block[0]) : null; };

export async function probe(file) {
  await loadFfmpeg();
  const { stdout } = await ff('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]);
  const info = JSON.parse(stdout);
  const video = info.streams.find((stream) => stream.codec_type === 'video');
  const audio = info.streams.find((stream) => stream.codec_type === 'audio');
  const total = Number(info.format?.duration) || 0;
  return { width: video?.width, height: video?.height, video: Number(video?.duration) || total, audio: audio ? Number(audio.duration) || total : 0, hasAudio: Boolean(audio) };
}

/** Loudness and the number of longer silences of a file. */
export async function loudnessOf(file) {
  await loadFfmpeg();
  const log = await loudnessPass(file, `silencedetect=noise=-45dB:d=${limits.silence},loudnorm=print_format=json`);
  const loudness = Number(parseLoudness(log)?.input_i);
  return { loudness: Number.isFinite(loudness) ? loudness : null, silences: [...log.matchAll(/silence_start:/g)].length };
}

/**
 * Brings the sound to the target loudness without touching the picture (two passes, true peak at most -1.5 dB).
 * Returns the loudness before, or null when nothing had to be changed.
 */
export async function normalizeLoudness(file, target = DEFAULT_LOUDNESS) {
  await loadFfmpeg();
  const measured = parseLoudness(await loudnessPass(file, `loudnorm=I=${target}:TP=-1.5:LRA=11:print_format=json`));
  const before = Number(measured?.input_i);
  if (!Number.isFinite(before) || before < -60 || (Math.abs(before - target) <= 1 && Number(measured.input_tp) <= limits.truePeak)) return null;
  const output = file.replace(/\.mp4$/, '.loudness.mp4');
  try {
    await ff('ffmpeg', ['-v', 'error', '-y', '-i', file, '-c:v', 'copy', '-af',
      `loudnorm=I=${target}:TP=-1.5:LRA=11:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}:offset=${measured.target_offset}:linear=true`,
      '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', output]);
    renameSync(output, file);
  } catch (error) {
    rmSync(output, { force: true });
    throw error;
  }
  return before;
}

/** A plain RGB PNG (the ffmpeg of Remotion cannot read raw pixels). */
export function encodePng(rgb, width, height) {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) rgb.copy(rows, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

/** Puts small frames next to each other in one picture (left to right, top to bottom). */
export function writeSheet(cells, { width, height, columns }, target) {
  const rows = Math.ceil(cells.length / columns);
  const sheet = Buffer.alloc(columns * width * rows * height * 3, 24);
  cells.forEach((cell, index) => {
    const left = (index % columns) * width * 3;
    const top = Math.floor(index / columns) * height;
    for (let y = 0; y < height; y += 1) cell.copy(sheet, (top + y) * columns * width * 3 + left, y * width * 3, (y + 1) * width * 3);
  });
  writeFileSync(target, encodePng(sheet, columns * width, rows * height));
}

/** What `npm run explainer -- build` measured about the writing in the drawn clips, by the clip's full path. */
function readingNotes(videoDir) {
  const base = path.join(videoDir, 'explainer');
  const notes = new Map();
  for (const name of existsSync(base) ? readdirSync(base) : []) {
    const file = path.join(base, name, 'reading.json');
    if (!existsSync(file)) continue;
    try { const { clip, pieces } = JSON.parse(readFileSync(file, 'utf8')); notes.set(path.resolve(base, name, clip), pieces); } catch { /* an unreadable note is no reason to stop the check */ }
  }
  return notes;
}

/** Writing in drawn clips that the viewer cannot finish reading: [{ index, at, text, shown, needed }]. */
export function shortWriting(videoDir, scenes, times) {
  const notes = readingNotes(videoDir);
  return scenes.flatMap((scene, index) => {
    const pieces = scene.visual ? notes.get(path.resolve(videoDir, scene.visual)) : null;
    if (!Array.isArray(pieces)) return [];
    const start = times[index]?.start ?? null;
    const sceneSeconds = times[index] ? (times[index + 1]?.start ?? times[index].end) - start : undefined;
    return tooShort(pieces, { sceneSeconds }).map(({ text, from, shown, needed }) => ({ index, at: start === null ? null : start + from, text, shown, needed }));
  });
}

const clock = (value) => `${Math.floor(value / 60)}:${(value % 60).toFixed(1).padStart(4, '0')}`;

export async function checkVideo(videoDir, { draft = false, targetLoudness = DEFAULT_LOUDNESS } = {}) {
  await loadFfmpeg();
  const file = path.join(videoDir, 'output', draft ? 'video-draft.mp4' : 'video.mp4');
  if (!existsSync(file)) throw new Error(`File not found: ${file}`);
  const plan = existsSync(path.join(videoDir, 'scenes.json')) ? JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8')) : {};
  const srtFile = path.join(videoDir, 'output', 'captions.srt');
  const outDir = path.join(videoDir, 'output', 'check');
  mkdirSync(outDir, { recursive: true });
  for (const old of readdirSync(outDir)) if (/^(scenes-\d+|hook)\.png$/.test(old)) rmSync(path.join(outDir, old));

  // The end screen is quiet on purpose.
  let endFrom = Infinity;
  try { endFrom = JSON.parse(readFileSync(path.join(videoDir, 'output', 'treatment.json'), 'utf8')).endScreen?.from ?? Infinity; } catch { /* rendered before end screens */ }
  const findings = [];
  const add = (level, id, at, text) => findings.push({ level, id, ...(at === null ? {} : { at: Number(at.toFixed(2)) }), text });
  const info = await probe(file);

  // Format and length
  const vertical = plan.format === 'vertical';
  if ((info.height > info.width) !== vertical) add('FAIL', 'format', null, msg(`Video ${info.width}x${info.height}, ama scenes.json ${vertical ? 'dikey' : 'yatay'} diyor.`, `The video is ${info.width}x${info.height}, but scenes.json says ${vertical ? 'vertical' : 'landscape'}.`));
  if (!draft && Math.min(info.width, info.height) < 1080) add('FAIL', 'resolution', null, msg(`Çözünürlük düşük: ${info.width}x${info.height}.`, `Low resolution: ${info.width}x${info.height}.`));
  if (vertical && info.video > 180) add('FAIL', 'length', null, msg(`Kısa video ${Math.round(info.video)} saniye; en fazla 180 olmalı.`, `The short is ${Math.round(info.video)} seconds; 180 is the most.`));
  if (!info.hasAudio) add('FAIL', 'sound', null, msg('Videoda ses yok.', 'The video has no sound.'));
  else if (info.audio - info.video > limits.soundTail) add('FAIL', 'sound', info.video, msg(`Ses, görüntü bittikten sonra ${(info.audio - info.video).toFixed(1)} saniye daha sürüyor.`, `The sound runs ${(info.audio - info.video).toFixed(1)} seconds longer than the picture.`));

  // Picture
  const frames = [];
  await eachFrame(file, { fps: SAMPLE_FPS, width: WIDTH, height: HEIGHT, pixelFormat: 'gray' }, (frame) => frames.push(Uint8Array.from(frame)));
  const picture = measureFrames(frames);
  for (const { start, end } of picture.black) add('FAIL', 'black', start, msg(`${(end - start).toFixed(1)} saniye siyah ekran.`, `Black picture for ${(end - start).toFixed(1)} seconds.`));
  for (const { start, end } of picture.still) if (start < endFrom - 1) add('WARN', 'still', start, msg(`Görüntü ${(end - start).toFixed(1)} saniye hiç değişmiyor.`, `Nothing in the picture changes for ${(end - start).toFixed(1)} seconds.`));
  if (picture.flashAt !== null) add('FAIL', 'flash', picture.flashAt, msg('Saniyede 3\'ten fazla parlama var (ışığa duyarlı izleyiciler için riskli).', 'More than 3 flashes in a second (a risk for photosensitive viewers).'));
  if (picture.hookChange < limits.hookStep) add('WARN', 'hook', 0, msg('İlk 2 saniyede görüntü neredeyse hiç hareket etmiyor.', 'The picture hardly moves in the first 2 seconds.'));

  // Rhythm and repeated pictures
  const times = existsSync(srtFile) ? readSceneTimes(readFileSync(srtFile, 'utf8')) : [];
  if (isMetronome(times)) add('WARN', 'rhythm', null, msg('Bütün sahneler neredeyse aynı uzunlukta; kurgu metronom gibi hissettirir.', 'All scenes are nearly the same length; the edit feels like a metronome.'));
  if (Array.isArray(plan.scenes)) {
    const { checkVisuals } = await import('./visuals.mjs');
    for (const { level, id, scene, text } of (await checkVisuals(videoDir)).findings) {
      const index = plan.scenes.findIndex((item, at) => String(item.id ?? at + 1) === scene);
      add(level, id, times[index]?.start ?? null, text);
    }
  }

  // Writing in drawn clips
  for (const { index, at, text, shown, needed } of shortWriting(videoDir, plan.scenes ?? [], times)) {
    const id = String(plan.scenes[index].id ?? index + 1);
    if (shown === 0) add('WARN', 'reading', null, msg(`Sahne ${id}: "${text.slice(0, 60)}" yazısı hiç görünmüyor, çünkü sahne o gelmeden bitiyor.`, `Scene ${id}: "${text.slice(0, 60)}" is never seen, the scene ends before it comes.`));
    else add('WARN', 'reading', at, msg(`Sahne ${id}: "${text.slice(0, 60)}" yazısı ${shown.toFixed(1)} saniye görünüyor, okumak için ${needed.toFixed(1)} saniye gerekir.`, `Scene ${id}: "${text.slice(0, 60)}" is shown for ${shown.toFixed(1)} seconds and needs ${needed.toFixed(1)} to be read.`));
  }

  // Sound
  let loudness = null;
  let truePeak = null;
  if (info.hasAudio) {
    const log = await loudnessPass(file, `silencedetect=noise=-45dB:d=${limits.silence},loudnorm=print_format=json`);
    const measured = parseLoudness(log);
    loudness = Number(measured?.input_i);
    truePeak = Number(measured?.input_tp);
    const starts = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map(([, value]) => Math.max(0, Number(value)));
    const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map(([, value]) => Number(value));
    starts.forEach((start, index) => {
      if (start >= endFrom - 1) return;
      const end = ends[index] ?? info.audio;
      add('WARN', 'silence', start, msg(`${(end - start).toFixed(1)} saniye sessizlik.`, `Silence for ${(end - start).toFixed(1)} seconds.`));
    });
    if (!Number.isFinite(loudness)) add('FAIL', 'loudness', null, msg('Ses kanalı tamamen sessiz.', 'The sound track is completely silent.'));
    else if (Math.abs(loudness - targetLoudness) > limits.loudnessTolerance) add('WARN', 'loudness', null, msg(`Ses seviyesi ${loudness.toFixed(1)} LUFS, hedef ${targetLoudness}.`, `Loudness is ${loudness.toFixed(1)} LUFS, the target is ${targetLoudness}.`));
    if (truePeak > limits.truePeak) add('WARN', 'peak', null, msg(`Ses tepe değeri ${truePeak.toFixed(1)} dBTP; bozulma olabilir.`, `The true peak is ${truePeak.toFixed(1)} dBTP; it may distort.`));
  }

  // Pictures to look at: the middle of every scene, and the opening
  const cell = vertical ? { width: 180, height: 320, columns: 8 } : { width: 384, height: 216, columns: 4 };
  const perSheet = vertical ? 24 : 20;
  const moments = times.length ? times.map(({ start, end }) => (start + end) / 2) : Array.from({ length: Math.min(40, Math.ceil(info.video / 5)) }, (_, index) => index * 5 + 1);
  const sheetFps = 4;
  const wanted = new Map();
  moments.forEach((moment, index) => { const key = Math.round(moment * sheetFps); wanted.set(key, [...(wanted.get(key) ?? []), index]); });
  const sceneCells = [];
  const hookCells = [];
  await eachFrame(file, { fps: sheetFps, width: cell.width, height: cell.height, pixelFormat: 'rgb24' }, (frame, index) => {
    for (const scene of wanted.get(index) ?? []) sceneCells[scene] = Buffer.from(frame);
    if (index <= 2.5 * sheetFps && index % 2 === 0) hookCells.push(Buffer.from(frame));
  });
  const sheets = [];
  const filled = Array.from(sceneCells, (item) => item ?? Buffer.alloc(cell.width * cell.height * 3, 24));
  for (let from = 0; from < filled.length; from += perSheet) {
    const name = `scenes-${sheets.length + 1}.png`;
    writeSheet(filled.slice(from, from + perSheet), cell, path.join(outDir, name));
    sheets.push({ file: name, first: from + 1, last: Math.min(filled.length, from + perSheet) });
  }
  if (hookCells.length) writeSheet(hookCells, { ...cell, columns: vertical ? 6 : 3 }, path.join(outDir, 'hook.png'));

  const failed = findings.some((finding) => finding.level === 'FAIL');
  const result = {
    verdict: failed ? 'FAIL' : 'PASS', video: path.basename(file), seconds: Number(info.video.toFixed(1)), size: `${info.width}x${info.height}`,
    loudness: Number.isFinite(loudness) ? loudness : null, truePeak: Number.isFinite(truePeak) ? truePeak : null, scenes: times.length, findings, sheets,
  };
  writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(result, null, 2));
  const lines = [
    `# ${msg('Ölçüm raporu', 'Measurement report')}: ${path.basename(videoDir)}`, '',
    `${failed ? msg('KALDI', 'FAIL') : msg('GEÇTİ', 'PASS')} (${msg('yalnızca ölçülebilen şeyler', 'only what can be measured')})`, '',
    `- ${msg('Dosya', 'File')}: ${result.video}, ${result.size}, ${clock(info.video)}`,
    `- ${msg('Ses', 'Sound')}: ${result.loudness === null ? '-' : `${result.loudness.toFixed(1)} LUFS, ${msg('tepe', 'peak')} ${result.truePeak?.toFixed(1)} dBTP`}`,
    '', `## ${msg('Bulgular', 'Findings')}`, '',
    ...(findings.length ? findings.map(({ level, id, at, text }) => `- **${level}** ${at === undefined ? '' : `${clock(at)} `}[${id}] ${text}`) : [msg('Sorun ölçülmedi.', 'Nothing was measured as a problem.')]),
    '', `## ${msg('Bakılacak resimler', 'Pictures to look at')}`, '',
    `- hook.png: ${msg('ilk 2,5 saniye, yarım saniyede bir (soldan sağa)', 'the first 2.5 seconds, one every half second (left to right)')}`,
    ...sheets.map(({ file: name, first, last }) => `- ${name}: ${msg(`sahne ${first}-${last}, her sahnenin ortası`, `scenes ${first}-${last}, the middle of each`)} (${cell.columns} ${msg('sütun, soldan sağa, yukarıdan aşağı', 'columns, left to right, top to bottom')})`),
    ...(existsSync(path.join(outDir, 'clips-1.png')) ? [`- clips-*.png: ${msg('her satır bir klip, baştan sona 8 kare (hangi satır hangi sahne: visuals.md)', 'every row is one clip, 8 frames from start to end (which row is which scene: visuals.md)')}`] : []),
    '', msg('Ölçülmeyenler: sesin tonu ve telaffuz, resmin anlatıma uyması, yazı hataları, mizah. Bunlara bakmak ve dinlemek gerekir.', 'Not measured: tone and pronunciation, whether a picture fits the words, typos, humour. Those need looking and listening.'), '',
  ];
  writeFileSync(path.join(outDir, 'report.md'), lines.join('\n'));
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const folder = args.find((arg) => !arg.startsWith('--'));
  if (!folder) { console.error('Usage: npm run check -- "<video folder>" [--draft]'); process.exit(1); }
  const videoDir = path.resolve(folder);
  const draft = args.includes('--draft') || !existsSync(path.join(videoDir, 'output', 'video.mp4'));
  const result = await checkVideo(videoDir, { draft }).catch((error) => { console.error(error.message); process.exit(1); });
  console.log(readFileSync(path.join(videoDir, 'output', 'check', 'report.md'), 'utf8'));
  // If the last render had failed and this file is newer, the video was finished another way: the office screen should say so.
  const madeAt = statSync(path.join(videoDir, 'output', draft ? 'video-draft.mp4' : 'video.mp4')).mtimeMs;
  await fetch(`http://127.0.0.1:${readPorts(fileURLToPath(new URL('../..', import.meta.url))).server}/render-progress`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phase: 'done', draft, video: path.basename(videoDir), folder: videoDir, madeAt }), signal: AbortSignal.timeout(1500),
  }).catch(() => {});
  process.exitCode = result.verdict === 'FAIL' ? 2 : 0;
}
