// Usage: npm run render -- <video folder> [--draft] [--gpu] [--fast] [--no-cache]
//   --draft     half size, faster encoding, written as output/video-draft.mp4 (for checking; the final render is done once at the end)
//   --gpu       the graphics card draws the frames and encodes the video (faster where it works; try it once; or "render": { "gpu": true } in office.config.json)
//   --fast      normal priority (the computer is slower to use meanwhile, the render a little faster)
//   --allow-visuals  final render although the check of the visuals failed (only when the user wants it so)
//   --no-cache  rebuild the Remotion bundle even if the code did not change
// Reads scenes.json (and sound.json, if the sound designer wrote one) in the video folder;
// joins visuals, voice, music and effects into output/video.mp4 and output/captions.srt.
import { bundle } from '@remotion/bundler';
import { nodeReader } from '@remotion/media-parser/node';
import { parseMedia } from '@remotion/media-parser';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from '../../scripts/lang.mjs';
import { readPorts } from '../server/src/ports.js';
import { putInPlace } from './putInPlace.mjs';
import { waitForTurn } from './renderQueue.mjs';
import { checkVideo, DEFAULT_LOUDNESS, normalizeLoudness } from './quality.mjs';
import { endScreenSeconds, shareTime, shotsOf } from './shots.mjs';
import { MOTIONS, resolveTreatment } from './treatment.mjs';
import { checkVisuals } from './visuals.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const draft = args.includes('--draft');
const useCache = !args.includes('--no-cache');
const videoArg = args.find((arg) => !arg.startsWith('--'));
const videoDir = path.resolve(videoArg ?? '');
const fail = (message) => { console.error(message); process.exit(1); };

// Progress goes to the office screen (a bar with the time left); the office being closed is not a problem.
const officeUrl = `http://127.0.0.1:${readPorts(path.resolve(here, '..', '..')).server}`;
const videoLabel = path.basename(videoDir);
let latest = null;
const report = (info) => {
  latest = info;
  return fetch(`${officeUrl}/render-progress`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ draft, video: videoLabel, folder: videoDir, beat: true, ...info }), signal: AbortSignal.timeout(1500),
  }).catch(() => {});
};
// A sign of life, so the screen does not show a stopped render as if it were still going.
setInterval(() => { if (latest && !['done', 'failed'].includes(latest.phase)) void report(latest); }, 10_000).unref();
// Whatever goes wrong, the screen says so and why.
process.on('uncaughtException', async (error) => {
  console.error(error);
  await report({ phase: 'failed', percent: Math.max(0, latest?.percent ?? 0), message: String(error?.message ?? error).split('\n')[0] });
  process.exit(1);
});
const clock = (seconds) => (seconds >= 60 ? `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s` : `${Math.round(seconds)}s`);

if (!videoArg || !existsSync(path.join(videoDir, 'scenes.json'))) fail(`scenes.json not found: ${videoDir}`);
// Several jobs may want to render at once: they take turns.
let toldToWait = false;
await waitForTurn(path.join(here, '.cache', 'render.lock'), videoLabel, { onWait: (other) => {
  if (!toldToWait) console.log(`Another video is rendering (${other || 'unknown'}). This one starts when it is done...`);
  toldToWait = true;
  report({ phase: 'waiting', percent: 0 });
} });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(130));
const plan = JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8'));
const fps = 30;
// Repeated, looped or reversed pictures are found before the long part of the work. A draft is made all the same, to be looked at.
report({ phase: 'bundle', percent: 0 });
const visualCheck = await checkVisuals(videoDir);
for (const { level, id, text } of visualCheck.findings) console.log(`  ${level} [${id}] ${text}`);
if (visualCheck.verdict === 'FAIL' && !draft && !args.includes('--allow-visuals')) {
  const message = msg('Son render başlamadı: görsellerde tekrar, başa sarma, ters oynatma ya da eksik çekim var. Ayrıntı: output/check/visuals.md', 'The final render did not start: visuals are repeated, looped, reversed or missing. See output/check/visuals.md');
  await report({ phase: 'failed', percent: 0, message });
  fail(message);
}
// The generated template registry must exist for the bundle to compile (an empty one when no pack is enabled).
const generatedRegistry = path.join(here, 'src', 'packs', 'registry.generated.ts');
if (!existsSync(generatedRegistry)) {
  mkdirSync(path.dirname(generatedRegistry), { recursive: true });
  writeFileSync(generatedRegistry, "// Generated by scripts/packs.mjs. Do not edit.\nimport type { PackEntry } from './registry';\n\nexport const generated: Record<string, PackEntry> = {};\n");
}
// Every video gets its own look: scenes.json may name it, anything it leaves out is picked from the folder name.
const treatment = resolveTreatment(plan, path.basename(videoDir));
const landscape = plan.format !== 'vertical';
const size = landscape ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 };

// The Remotion bundle (the compiled edit template) is built once and reused until the code or the enabled
// templates change: building it is the slowest fixed step of a render.
const publicDir = path.join(here, 'public');
function codeHash() {
  const hash = createHash('sha256');
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else { const stat = statSync(full); hash.update(`${path.relative(here, full)}:${stat.size}:${stat.mtimeMs}\n`); }
    }
  };
  walk(path.join(here, 'src'));
  for (const file of ['package.json', 'packs/enabled.json']) if (existsSync(path.join(here, file))) hash.update(readFileSync(path.join(here, file)));
  for (const entry of existsSync(publicDir) ? readdirSync(publicDir) : []) if (entry !== 'job') hash.update(entry);
  return hash.digest('hex').slice(0, 16);
}
const cacheRoot = path.join(here, '.cache');
const bundleDir = path.join(cacheRoot, `bundle-${codeHash()}`);
const cached = useCache && existsSync(path.join(bundleDir, 'index.html'));
// Audio and visuals are copied into the bundle's public folder so Remotion can read them.
const jobDir = path.join(bundleDir, 'public', 'job');
if (cached) rmSync(jobDir, { recursive: true, force: true });
const stagingDir = cached ? jobDir : path.join(cacheRoot, 'job-staging');
rmSync(stagingDir, { recursive: true, force: true });
mkdirSync(stagingDir, { recursive: true });
const stage = (file) => {
  if (!file) return undefined;
  const source = path.resolve(videoDir, file);
  if (!existsSync(source)) fail(`File not found: ${file}`);
  const target = path.join(stagingDir, file.replace(/[\\/]/g, '_'));
  cpSync(source, target);
  return `job/${path.basename(target)}`;
};

const durationOf = async (file) => {
  const { durationInSeconds } = await parseMedia({ src: path.resolve(videoDir, file), fields: { durationInSeconds: true }, reader: nodeReader, acknowledgeRemotionLicense: true });
  return durationInSeconds ?? 0;
};

// sound.json: { "music": { "file": "sound/music.mp3", "volume": 0.15 }, "sfx": [{ "scene": 3, "at": 0.2, "file": "sound/whoosh.mp3", "volume": 0.6 }] }
const sound = existsSync(path.join(videoDir, 'sound.json')) ? JSON.parse(readFileSync(path.join(videoDir, 'sound.json'), 'utf8')) : {};
const level = (value, fallback) => Math.min(1, Math.max(0, Number.isFinite(Number(value)) ? Number(value) : fallback));
const musicSpec = sound.music ?? (typeof plan.music === 'string' ? { file: plan.music } : plan.music);
const effects = Array.isArray(sound.sfx) ? sound.sfx : [];

const scenes = [];
for (const [index, scene] of (plan.scenes ?? []).entries()) {
  const id = String(scene.id ?? index + 1).padStart(2, '0');
  const seconds = Number(scene.durationInSeconds) || (scene.audio ? (await durationOf(scene.audio)) + 0.35 : 4);
  const durationInFrames = Math.round(seconds * fps);
  const sfx = [...(scene.sfx ?? []), ...effects.filter((effect) => String(effect.scene).padStart(2, '0') === id)]
    .filter((effect) => effect?.file)
    .map((effect) => ({ src: stage(effect.file), from: Math.min(durationInFrames - 1, Math.max(0, Math.round((Number(effect.at) || 0) * fps))), volume: level(effect.volume, 0.6) }));
  const look = treatment.scenes[index];
  const template = scene.template?.id ? {
    id: String(scene.template.id), props: scene.template.props ?? {},
    mode: scene.template.mode === 'overlay' ? 'overlay' : 'replace',
    from: Math.max(0, Math.round((Number(scene.template.at) || 0) * fps)),
    ...(Number(scene.template.seconds) > 0 ? { durationInFrames: Math.round(Number(scene.template.seconds) * fps) } : {}),
  } : undefined;
  // One picture or several shots share the narration; a clip may play a little slower, never twice and never backwards.
  const sources = shotsOf(scene);
  const clips = await Promise.all(sources.map(async ({ visual }) => (/\.(mp4|mov|webm|m4v)$/i.test(visual) && existsSync(path.resolve(videoDir, visual)) ? durationOf(visual) : 0)));
  const shared = shareTime(sources.map(({ seconds: wanted }, at) => ({ seconds: Number(wanted) || 0, clip: clips[at] })), seconds).shots;
  let used = 0;
  const shots = sources.length > 1 ? sources.map((shot, at) => {
    const length = at === sources.length - 1 ? durationInFrames - used : Math.round(shared[at].seconds * fps);
    used += length;
    const motion = MOTIONS.includes(shot.motion) ? shot.motion : clips[at] ? 'still' : at === 0 ? look.motion : treatment.motionSet[(index + at) % treatment.motionSet.length];
    return { visual: stage(shot.visual), durationInFrames: Math.max(1, length), motion, playbackRate: shared[at].rate, ...(shot.transition ? { transition: shot.transition } : {}) };
  }) : undefined;
  scenes.push({ id, visual: stage(sources[0]?.visual), ...(shots ? { shots } : shared[0]?.rate < 1 ? { playbackRate: shared[0].rate } : {}), audio: stage(scene.audio), text: scene.text, durationInFrames, motion: look.motion, transition: look.transition, ...(template ? { template } : {}), ...(sfx.length ? { sfx } : {}) });
}
if (!scenes.length) fail('scenes.json has no scenes.');
const spokenFrames = scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0);
const endSeconds = endScreenSeconds(plan, spokenFrames / fps);
const endColors = () => {
  for (let dir = videoDir; dir !== path.dirname(dir) && path.basename(dir) !== 'channels'; dir = path.dirname(dir)) {
    try { const { roles } = JSON.parse(readFileSync(path.join(dir, 'palette.json'), 'utf8')); if (roles?.bg && roles.ink) return { bg: roles.bg, ink: roles.ink, accent: roles.accent ?? roles.ink, accent2: roles.accent2 ?? roles.accent ?? roles.ink }; } catch { /* no palette here */ }
  }
  return { bg: '#10282f', ink: '#ffffff', accent: '#2f6f7e', accent2: '#b5651d' };
};
const endScreen = endSeconds ? { durationInFrames: Math.round(endSeconds * fps), ...(plan.endScreen?.text ? { text: String(plan.endScreen.text).slice(0, 90) } : {}), colors: endColors() } : undefined;

const music = musicSpec?.file ? {
  src: stage(musicSpec.file), volume: level(musicSpec.volume, 0.15),
  fadeInFrames: Math.round((Number(musicSpec.fadeIn) || 1.5) * fps), fadeOutFrames: Math.round((Number(musicSpec.fadeOut) || 3) * fps),
} : undefined;
const inputProps = { scenes, ...(music ? { music } : {}), captions: plan.burnCaptions !== false, captionStyle: treatment.captionStyle, grade: treatment.grade, ...(endScreen ? { endScreen } : {}), ...size };
// What was picked is written down, so the next video's planning can avoid repeating it.
const outputDirEarly = path.join(videoDir, 'output');
mkdirSync(outputDirEarly, { recursive: true });
writeFileSync(path.join(outputDirEarly, 'treatment.json'), JSON.stringify({ captionStyle: treatment.captionStyle, grade: treatment.grade, motionSet: treatment.motionSet, transitionSet: treatment.transitionSet, ...(endScreen ? { endScreen: { from: spokenFrames / fps, seconds: endSeconds } } : {}), scenes: scenes.map((scene) => ({ id: scene.id, motion: scene.motion, transition: scene.transition, template: scene.template?.id })) }, null, 2));
console.log(`${scenes.length} scenes, ${(spokenFrames / fps).toFixed(1)} seconds${endScreen ? ` and an end screen of ${endSeconds} seconds from ${clock(spokenFrames / fps)}` : ''}. Rendering...`);

// Render settings from workspace/office.config.json: { "render": { "cores": 4, "gpu": true, "priority": "low" } }.
// By default half of the cores are used and the render runs at low priority, so the computer stays usable:
// whatever the user does first gets the processor, the render takes what is left.
const officeConfig = (() => { try { return JSON.parse(readFileSync(path.join(here, '..', '..', 'workspace', 'office.config.json'), 'utf8')); } catch { return {}; } })();
const renderConfig = officeConfig.render ?? {};
const cores = os.cpus().length;
const concurrency = Math.min(cores, Math.max(1, Number(process.env.REMOTION_CONCURRENCY) || Number(renderConfig.cores) || Math.ceil(cores / 2)));
const useGpu = args.includes('--gpu') || renderConfig.gpu === true;
if (renderConfig.priority !== 'normal' && !args.includes('--fast')) {
  // Chrome and ffmpeg are started by this process and get the same priority (Windows, macOS and Linux).
  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed here: keep normal */ }
}
console.log(`${concurrency}/${cores} cores${useGpu ? ', graphics card on' : ''}${renderConfig.priority === 'normal' || args.includes('--fast') ? '' : ', low priority'}`);
const startedAt = Date.now();
if (!cached) {
  console.log('Building the edit template (once until the code changes)...');
  report({ phase: 'bundle', percent: 0 });
  for (const old of existsSync(cacheRoot) ? readdirSync(cacheRoot) : []) if (old.startsWith('bundle-')) rmSync(path.join(cacheRoot, old), { recursive: true, force: true });
  // "@/..." points into apps/render/src (the Remocn components import their helpers that way).
  await bundle({
    entryPoint: path.join(here, 'src', 'index.ts'), publicDir: existsSync(publicDir) ? publicDir : undefined, outDir: bundleDir,
    webpackOverride: (config) => ({ ...config, resolve: { ...config.resolve, alias: { ...(config.resolve?.alias ?? {}), '@': path.join(here, 'src') } } }),
  });
  rmSync(jobDir, { recursive: true, force: true });
  mkdirSync(path.dirname(jobDir), { recursive: true });
  cpSync(stagingDir, jobDir, { recursive: true });
  rmSync(stagingDir, { recursive: true, force: true });
}
const serveUrl = bundleDir;
const browserExecutable = process.env.REMOTION_BROWSER || null;
const composition = await selectComposition({ serveUrl, id: 'ChannelVideo', inputProps, browserExecutable, ...(useGpu ? { chromiumOptions: { gl: 'angle' } } : {}) });
const outputDir = path.join(videoDir, 'output');
mkdirSync(outputDir, { recursive: true });
const finalFile = path.join(outputDir, draft ? 'video-draft.mp4' : 'video.mp4');
// The old video may be open on the approval card or in a player: the new one is written next to it and takes its place at the end.
const outputLocation = finalFile.replace(/\.mp4$/, '.rendering.mp4');
rmSync(outputLocation, { force: true });

let last = -1;
let lastReported = -1;
let renderStartedAt = Date.now();
let smoothedRate = 0; // seconds per percent, averaged so the estimate does not jump
const gpuFailedFile = path.join(cacheRoot, 'gpu-failed');
const run = (gpu) => renderMedia({
  composition, serveUrl, codec: 'h264', outputLocation, inputProps,
  browserExecutable, concurrency,
  // With the graphics card on, it encodes the video and Chrome draws the frames on it too (ANGLE).
  hardwareAcceleration: gpu ? 'if-possible' : 'disable',
  ...(gpu ? { chromiumOptions: { gl: 'angle' } } : {}),
  // x264Preset only applies to the processor's encoder.
  ...(draft ? { scale: 0.5, jpegQuality: 70, ...(gpu ? {} : { x264Preset: 'veryfast' }) } : {}),
  onProgress: ({ progress }) => {
    const percent = Math.floor(progress * 100);
    const elapsed = (Date.now() - renderStartedAt) / 1000;
    // The time left needs a little data first: before 3% (or 3 seconds) it would be a guess.
    let etaSeconds;
    if (progress >= 0.03 && elapsed >= 3) {
      const rate = elapsed / (progress * 100);
      smoothedRate = smoothedRate ? smoothedRate * 0.8 + rate * 0.2 : rate;
      etaSeconds = Math.max(0, smoothedRate * (100 - progress * 100));
    }
    if (percent !== lastReported) { lastReported = percent; report({ phase: 'frames', percent, etaSeconds, elapsedSeconds: elapsed }); }
    if (percent >= last + 10) { last = percent; console.log(`%${percent}${etaSeconds !== undefined ? `  ~${clock(etaSeconds)} left` : ''}`); }
  },
});
renderStartedAt = Date.now();
report({ phase: 'frames', percent: 0 });
if (useGpu && existsSync(gpuFailedFile) && !args.includes('--gpu')) {
  console.log('The graphics card failed on this computer before; rendering with the processor. (Delete apps/render/.cache/gpu-failed to try again.)');
  await run(false);
} else if (useGpu) {
  try {
    await run(true);
  } catch (error) {
    // Some cards or drivers fail only partway through: render again with the processor instead of giving up.
    console.log(`The graphics card could not render (${String(error.message).split('\n')[0].slice(0, 160)}). Rendering again with the processor...`);
    writeFileSync(gpuFailedFile, new Date().toISOString());
    last = -1;
    lastReported = -1;
    renderStartedAt = Date.now();
    smoothedRate = 0;
    await run(false);
  }
} else {
  await run(false);
}

void report({ phase: 'finishing', percent: 100 });

// Caption file that can also be uploaded to YouTube separately.
const stamp = (frames) => {
  const ms = Math.round((frames / fps) * 1000);
  const pad = (value, length = 2) => String(value).padStart(length, '0');
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
};
let cursor = 0;
const srt = scenes.flatMap((scene) => {
  const from = cursor;
  cursor += scene.durationInFrames;
  return scene.text ? [`${stamp(from)} --> ${stamp(cursor)}\n${scene.text}`] : [];
}).map((block, index) => `${index + 1}\n${block}\n`).join('\n');
writeFileSync(path.join(outputDir, 'captions.srt'), srt);
rmSync(jobDir, { recursive: true, force: true });
// Sound level and measurements. Neither may cost the user the finished video: on an error the render stays as it is.
// "render": { "loudness": -16 } changes the target, false leaves the sound alone.
const targetLoudness = Number(renderConfig.loudness) || DEFAULT_LOUDNESS;
if (renderConfig.loudness !== false) {
  try {
    const before = await normalizeLoudness(outputLocation, targetLoudness);
    if (before !== null) console.log(`Loudness ${before.toFixed(1)} -> ${targetLoudness} LUFS`);
  } catch (error) { console.log(`Loudness was not changed (${String(error.message).split('\n')[0].slice(0, 160)}).`); }
}
try {
  await putInPlace(outputLocation, finalFile, { onRetry: () => report({ phase: 'finishing', percent: 100 }) });
} catch (error) {
  const kept = finalFile.replace(/\.mp4$/, '-new.mp4');
  rmSync(kept, { force: true });
  renameSync(outputLocation, kept);
  const names = [path.basename(finalFile), path.basename(kept)];
  const message = msg(`Video bitti ama ${names[0]} başka bir programda açık; bu yüzden ${names[1]} adıyla kaydedildi. O programı kapatıp dosyanın adını değiştir.`,
    `The video is finished but ${names[0]} is open in another program, so it was saved as ${names[1]}. Close that program and rename the file.`);
  await report({ phase: 'failed', percent: 100, message });
  fail(`${message} (${error.code ?? error.message})`);
}
try {
  const check = await checkVideo(videoDir, { draft, targetLoudness });
  console.log(`Measured: ${check.verdict}, ${check.findings.length} finding(s). See output/check/report.md`);
  for (const { level, id, at, text } of check.findings) console.log(`  ${level} [${id}]${at === undefined ? '' : ` ${at}s`} ${text}`);
} catch (error) { console.log(`The video could not be measured (${String(error.message).split('\n')[0].slice(0, 160)}).`); }
console.log(`Done in ${Math.round((Date.now() - startedAt) / 1000)}s: ${finalFile}`);
await report({ phase: 'done', percent: 100, elapsedSeconds: (Date.now() - startedAt) / 1000 });
