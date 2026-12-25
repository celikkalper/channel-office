// Looks at the pictures and clips of a video before it is rendered: nothing twice, nothing backwards or looped, nothing too short.
//   npm run visuals -- "<video folder>"
// Writes output/check/visuals.md and clips-N.png (every row is one clip, eight frames from start to end). Costs no credits.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from '../../scripts/lang.mjs';
import { eachFrame, probe, writeSheet } from './quality.mjs';
import { shareTime, shotsOf } from './shots.mjs';

const isClip = (file) => /\.(mp4|mov|webm|m4v)$/i.test(file);
const FPS = 6;
const SMALL = { width: 64, height: 36 };
const LONGEST_PICTURE = 12; // seconds one picture may stand
const difference = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i] - b[i]); return sum / a.length; };
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

/** The second at which a clip starts to run backwards (forward and back again), or null. */
export function turnsBack(frames, fps = FPS) {
  const least = 2 * fps;
  let best = null;
  for (let middle = least; middle + least < frames.length; middle += 1) {
    const reach = Math.min(4 * fps, middle, frames.length - 1 - middle);
    // Both frames beside the middle: a reversed copy may repeat the turning frame.
    for (const shift of [0, 1]) {
      const pairs = Array.from({ length: reach - shift }, (_, index) => index + 1);
      const mirror = mean(pairs.map((step) => difference(frames[middle - step + shift], frames[middle + step])));
      const moved = mean(pairs.map((step) => difference(frames[middle + step], frames[middle])));
      if (moved > 1.2 && mirror < moved * 0.3 && (!best || mirror / moved < best.score)) best = { score: mirror / moved, at: middle / fps };
    }
  }
  return best?.at ?? null;
}

/** The length in seconds after which a clip starts over, or null. */
export function startsOver(frames, fps = FPS) {
  let best = null;
  for (let lag = 2 * fps; frames.length - lag >= 1.5 * fps; lag += 1) {
    const steps = Array.from({ length: Math.min(frames.length - lag, 6 * fps) }, (_, index) => index);
    const again = mean(steps.map((at) => difference(frames[at], frames[at + lag])));
    const moved = mean(steps.map((at) => difference(frames[at], frames[at + Math.round(lag / 2)])));
    const score = again / moved;
    // The first good length counts: twice the length fits as well.
    if (moved > 1.2 && score < 0.25) { if (!best || (score < best.score && lag < best.lag * 1.5)) best = { score, lag }; }
  }
  return best ? best.lag / fps : null;
}

/** Clips the office draws itself (Explainer, Three.js, Blender) may hold their last frame and repeat a small movement on purpose. */
function drawnClips(videoDir) {
  const base = path.join(videoDir, 'explainer');
  const files = new Set();
  for (const name of existsSync(base) ? readdirSync(base) : []) {
    try { files.add(path.resolve(base, name, JSON.parse(readFileSync(path.join(base, name, 'reading.json'), 'utf8')).clip)); } catch { /* no note: judged by the scene's kind */ }
  }
  return (scene, file) => files.has(file) || /explainer|three|blender|drawn/i.test(String(scene.kind ?? '')) || /^explainer\b/i.test(String(scene.prompt ?? ''));
}

export async function checkVisuals(videoDir) {
  const plan = JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8'));
  const isDrawn = drawnClips(videoDir);
  const findings = [];
  const add = (level, id, scene, text) => findings.push({ level, id, scene, text });
  const uses = [];
  for (const [index, scene] of (plan.scenes ?? []).entries()) {
    const id = String(scene.id ?? index + 1);
    if (scene.template?.id && scene.template.mode !== 'overlay' && !scene.template.seconds) continue;
    const shots = [];
    for (const shot of shotsOf(scene)) {
      const file = path.resolve(videoDir, shot.visual);
      if (!existsSync(file)) continue;
      const clip = isClip(file) ? (await probe(file)).video : 0;
      shots.push({ scene: id, name: shot.visual, file, clip, seconds: Number(shot.seconds) || 0, drawn: isClip(file) && isDrawn(scene, file) });
    }
    uses.push(...shots);
    const voice = scene.audio ? path.resolve(videoDir, scene.audio) : null;
    const total = Number(scene.durationInSeconds) || (voice && existsSync(voice) ? (await probe(voice)).audio + 0.35 : 0);
    if (!total || !shots.length) continue;
    const { shots: plans, missing } = shareTime(shots, total);
    if (missing > 0.4) {
      const more = Math.max(1, Math.ceil(missing / 8));
      add(shots.at(-1).drawn ? 'WARN' : 'FAIL', 'short', id, msg(`Sahne ${id} ${total.toFixed(0)} saniye, klipleri ${missing.toFixed(0)} saniye kısa kalıyor. ${more} yeni çekim daha ekle ("shots"); klibi başa sarma ya da ters oynatma.`,
        `Scene ${id} lasts ${total.toFixed(0)} seconds and its clips are ${missing.toFixed(0)} seconds too short. Add ${more} more new shot(s) ("shots"); do not loop or reverse a clip.`));
    }
    plans.forEach(({ seconds }, at) => {
      if (!shots[at].clip && seconds > LONGEST_PICTURE) add('WARN', 'long', id, msg(`Sahne ${id}: ${shots[at].name} ${seconds.toFixed(0)} saniye ekranda kalıyor; başka bir çekimle böl.`, `Scene ${id}: ${shots[at].name} stands for ${seconds.toFixed(0)} seconds; break it up with another shot.`));
    });
  }

  // Nothing twice: the same file, a copy of it, or a picture that looks the same
  const seen = new Map();
  const looks = [];
  const rows = [];
  for (const use of uses) {
    const hash = createHash('sha256').update(readFileSync(use.file)).digest('hex');
    if (seen.has(hash)) { add('FAIL', 'repeat', use.scene, msg(`Sahne ${use.scene}, sahne ${seen.get(hash)} ile aynı görseli kullanıyor (${use.name}). Her görsel bir kez kullanılır.`, `Scene ${use.scene} uses the same visual as scene ${seen.get(hash)} (${use.name}). Every visual is used once.`)); continue; }
    seen.set(hash, use.scene);
    const frames = [];
    await eachFrame(use.file, { fps: FPS, ...SMALL, pixelFormat: 'gray' }, (frame) => { if (use.clip || !frames.length) frames.push(Uint8Array.from(frame)); });
    if (!frames.length) continue;
    const ends = [frames[0], frames.at(-1)];
    const twin = use.drawn ? null : looks.find((other) => ends.some((frame) => other.ends.some((earlier) => difference(frame, earlier) < 2)));
    if (twin) add('WARN', 'similar', use.scene, msg(`Sahne ${use.scene} (${use.name}) ile sahne ${twin.scene} (${twin.name}) neredeyse aynı görünüyor.`, `Scene ${use.scene} (${use.name}) and scene ${twin.scene} (${twin.name}) look almost the same.`));
    if (!use.drawn) looks.push({ ...use, ends });
    if (!use.clip) continue;
    if (!use.drawn) {
      const back = turnsBack(frames);
      const over = back === null ? startsOver(frames) : null;
      if (back !== null) add('FAIL', 'backwards', use.scene, msg(`Sahne ${use.scene}: ${use.name} ${back.toFixed(1)}. saniyeden sonra geri geri oynuyor.`, `Scene ${use.scene}: ${use.name} runs backwards after ${back.toFixed(1)} seconds.`));
      if (over !== null) add('FAIL', 'loop', use.scene, msg(`Sahne ${use.scene}: ${use.name} ${over.toFixed(1)} saniye sonra başa dönüyor.`, `Scene ${use.scene}: ${use.name} starts over after ${over.toFixed(1)} seconds.`));
    }
    if (!use.drawn) rows.push(use);
  }

  // One row of eight frames per generated clip, to see whether hands and tools do the right thing
  const outDir = path.join(videoDir, 'output', 'check');
  mkdirSync(outDir, { recursive: true });
  for (const old of readdirSync(outDir)) if (/^clips-\d+\.png$/.test(old)) rmSync(path.join(outDir, old));
  const cell = plan.format === 'vertical' ? { width: 135, height: 240, columns: 8 } : { width: 256, height: 144, columns: 8 };
  const sheets = [];
  for (let from = 0; from < rows.length; from += 6) {
    const part = rows.slice(from, from + 6);
    const cells = [];
    for (const { file, clip } of part) {
      const frames = [];
      await eachFrame(file, { fps: Math.max(1, 16 / Math.max(1, clip)), width: cell.width, height: cell.height, pixelFormat: 'rgb24' }, (frame) => frames.push(Buffer.from(frame)));
      for (let at = 0; at < 8; at += 1) cells.push(frames[Math.round((at / 7) * (frames.length - 1))] ?? Buffer.alloc(cell.width * cell.height * 3, 24));
    }
    const name = `clips-${sheets.length + 1}.png`;
    writeSheet(cells, cell, path.join(outDir, name));
    sheets.push({ file: name, rows: part.map(({ scene, name: visual }) => `${msg('sahne', 'scene')} ${scene} (${visual})`) });
  }
  const failed = findings.some(({ level }) => level === 'FAIL');
  writeFileSync(path.join(outDir, 'visuals.md'), [
    `# ${msg('Görsel denetimi', 'Check of the visuals')}: ${path.basename(videoDir)}`, '', failed ? msg('KALDI', 'FAIL') : msg('GEÇTİ', 'PASS'), '',
    ...(findings.length ? findings.map(({ level, id, text }) => `- **${level}** [${id}] ${text}`) : [msg('Ölçülen bir sorun yok.', 'Nothing was measured as a problem.')]),
    ...(sheets.length ? ['', `## ${msg('Bakılacak klipler', 'Clips to look at')}`, '', ...sheets.map(({ file, rows: names }) => `- ${file}, ${msg('yukarıdan aşağı', 'top to bottom')}: ${names.join(', ')}`)] : []), '',
  ].join('\n'));
  return { verdict: failed ? 'FAIL' : 'PASS', findings, sheets };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = path.resolve(process.argv[2] ?? '');
  if (!process.argv[2] || !existsSync(path.join(folder, 'scenes.json'))) { console.error('Usage: npm run visuals -- "<video folder>"'); process.exit(1); }
  const { verdict } = await checkVisuals(folder);
  console.log(readFileSync(path.join(folder, 'output', 'check', 'visuals.md'), 'utf8'));
  process.exitCode = verdict === 'FAIL' ? 2 : 0;
}
