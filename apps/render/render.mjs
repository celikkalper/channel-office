// Usage: npm run render -- <video folder>
// Reads scenes.json (and sound.json, if the sound designer wrote one) in the video folder;
// joins visuals, voice, music and effects into output/video.mp4 and output/captions.srt.
import { bundle } from '@remotion/bundler';
import { nodeReader } from '@remotion/media-parser/node';
import { parseMedia } from '@remotion/media-parser';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const videoDir = path.resolve(process.argv[2] ?? '');
const fail = (message) => { console.error(message); process.exit(1); };

if (!process.argv[2] || !existsSync(path.join(videoDir, 'scenes.json'))) fail(`scenes.json not found: ${videoDir}`);
const plan = JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8'));
const fps = 30;
const landscape = plan.format !== 'vertical';
const size = landscape ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 };

// Audio and visuals are copied to a temporary folder so Remotion can read them.
const publicDir = path.join(here, 'public');
const jobDir = path.join(publicDir, 'job');
rmSync(jobDir, { recursive: true, force: true });
mkdirSync(jobDir, { recursive: true });
const stage = (file) => {
  if (!file) return undefined;
  const source = path.resolve(videoDir, file);
  if (!existsSync(source)) fail(`File not found: ${file}`);
  const target = path.join(jobDir, file.replace(/[\\/]/g, '_'));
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
  scenes.push({ id, visual: stage(scene.visual), audio: stage(scene.audio), text: scene.text, durationInFrames, ...(sfx.length ? { sfx } : {}) });
}
if (!scenes.length) fail('scenes.json has no scenes.');

const music = musicSpec?.file ? {
  src: stage(musicSpec.file), volume: level(musicSpec.volume, 0.15),
  fadeInFrames: Math.round((Number(musicSpec.fadeIn) || 1.5) * fps), fadeOutFrames: Math.round((Number(musicSpec.fadeOut) || 3) * fps),
} : undefined;
const inputProps = { scenes, ...(music ? { music } : {}), captions: plan.burnCaptions !== false, ...size };
console.log(`${scenes.length} scenes, ${(scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0) / fps).toFixed(1)} seconds. Rendering...`);

const serveUrl = await bundle({ entryPoint: path.join(here, 'src', 'index.ts'), publicDir });
const browserExecutable = process.env.REMOTION_BROWSER || null;
const composition = await selectComposition({ serveUrl, id: 'ChannelVideo', inputProps, browserExecutable });
const outputDir = path.join(videoDir, 'output');
mkdirSync(outputDir, { recursive: true });
const outputLocation = path.join(outputDir, 'video.mp4');
let last = -1;
await renderMedia({
  composition, serveUrl, codec: 'h264', outputLocation, inputProps,
  browserExecutable,
  onProgress: ({ progress }) => {
    const percent = Math.floor(progress * 100);
    if (percent >= last + 10) { last = percent; console.log(`%${percent}`); }
  },
});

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
console.log(`Done: ${outputLocation}`);
