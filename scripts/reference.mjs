// Studies the edit of a reference video: how fast it cuts, how it opens, how it sounds and looks. The video itself is only measured.
//   npm run reference -- setup                                      gets yt-dlp (open source, github.com/yt-dlp/yt-dlp) into workspace/tools/
//   npm run reference -- study <link or file> <channel folder>      writes research/references/<name>/report.md with pictures and transcript.txt
//   npm run reference -- study <link or file> <channel folder> --keep    leaves the downloaded video there (by default it is deleted after measuring)
// Only public videos, without signing in. YouTube's terms do not allow downloading without permission: the user decides to use this, for study only.
// Nothing from a reference (picture, sound, sentence) may go into a video of the office; `npm run words` compares scripts with the transcripts.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const toolsDir = path.join(root, 'workspace', 'tools');
const toolName = { win32: 'yt-dlp.exe', darwin: 'yt-dlp_macos' }[process.platform] ?? (process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux');
const toolFile = path.join(toolsDir, toolName);
const fail = (text) => { console.error(text); process.exit(1); };
/** Ends the study; the temporary folder is removed on the way out. */
const stop = (text) => { throw new Error(text); };
const FPS = 12;

const median = (values) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0; };
const clock = (value) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
export const slugOf = (text) => text.normalize('NFKD').replaceAll('ı', 'i').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '') || 'video';

/** Hard cuts, in seconds: a jump between two frames that stands out from the movement around it. */
export function findCuts(frames, fps = FPS) {
  const steps = [];
  for (let index = 1; index < frames.length; index += 1) {
    let sum = 0;
    for (let i = 0; i < frames[index].length; i += 1) sum += Math.abs(frames[index][i] - frames[index - 1][i]);
    steps.push(sum / frames[index].length);
  }
  const cuts = [];
  steps.forEach((step, index) => {
    const around = [...steps.slice(Math.max(0, index - 6), index), ...steps.slice(index + 1, index + 7)];
    const at = (index + 1) / fps;
    if (step > 12 && step > 3 * median(around) + 4 && at - (cuts.at(-1) ?? -1) > 0.25) cuts.push(at);
  });
  return cuts;
}

/** Plain sentences of a WebVTT file: no times, no tags, and none of the repeated lines of automatic captions. */
export function plainCaptions(vtt) {
  const lines = [];
  for (const line of vtt.split(/\r?\n/)) {
    const text = line.replace(/<[^>]+>/g, '').replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&').trim();
    if (!text || /^(WEBVTT|Kind:|Language:|NOTE)|-->|^\d+$/.test(text) || lines.at(-1) === text) continue;
    lines.push(text);
  }
  return lines.join(' ').replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
}

/** The main colours of small RGB frames, the most common first. */
export function mainColors(frames, count = 5) {
  const buckets = new Map();
  for (const frame of frames) for (let i = 0; i + 2 < frame.length; i += 3) {
    const key = (frame[i] >> 5) << 6 | (frame[i + 1] >> 5) << 3 | frame[i + 2] >> 5;
    const bucket = buckets.get(key) ?? [0, 0, 0, 0];
    bucket[0] += 1; bucket[1] += frame[i]; bucket[2] += frame[i + 1]; bucket[3] += frame[i + 2];
    buckets.set(key, bucket);
  }
  return [...buckets.values()].sort((a, b) => b[0] - a[0]).slice(0, count).map(([n, ...sums]) => `#${sums.map((sum) => Math.round(sum / n).toString(16).padStart(2, '0')).join('')}`);
}

async function setup() {
  const base = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
  const get = async (name) => { const response = await fetch(`${base}/${name}`); if (!response.ok) throw new Error(`${name}: ${response.status}`); return Buffer.from(await response.arrayBuffer()); };
  const [program, sums] = await Promise.all([get(toolName), get('SHA2-256SUMS')]);
  const expected = String(sums).split('\n').map((line) => line.trim().split(/\s+/)).find(([, name]) => name === toolName)?.[0];
  if (!expected || createHash('sha256').update(program).digest('hex') !== expected) throw new Error(msg('İndirilen yt-dlp dosyası doğrulanamadı.', 'The downloaded yt-dlp file could not be verified.'));
  mkdirSync(toolsDir, { recursive: true });
  writeFileSync(toolFile, program);
  chmodSync(toolFile, 0o755);
  console.log(toolFile);
}

function download(link, folder) {
  const tool = existsSync(toolFile) ? toolFile : 'yt-dlp';
  const help = spawnSync(tool, ['--help'], { encoding: 'utf8', windowsHide: true, maxBuffer: 1e8 });
  if (help.status !== 0) stop(msg('Önce bir kez çalıştır: npm run reference -- setup', 'Run this once first: npm run reference -- setup'));
  const { status, stderr } = spawnSync(tool, [
    '--ignore-config', '--no-playlist', '--no-progress', '--max-filesize', '1500M', '--match-filters', '!is_live',
    ...(help.stdout.includes('--js-runtimes') ? ['--js-runtimes', `node:${process.execPath}`] : []),
    // Picture and sound as two files, small and in H.264: they are measured one by one and never joined.
    '-S', 'vcodec:h264,res:480,acodec:aac', '-f', 'bv/b,ba/b', '--write-info-json', '--write-subs', '--write-auto-subs', '--sub-langs', '.*-orig,en,tr', '--sub-format', 'vtt',
    '-o', '%(format_id)s.%(ext)s', '-o', 'infojson:info', '-o', 'subtitle:subs', '--', link,
  ], { cwd: folder, encoding: 'utf8', windowsHide: true, maxBuffer: 1e8 });
  const files = readdirSync(folder).filter((name) => /\.(mp4|m4a|webm|mkv|mov|mp3|opus)$/i.test(name)).map((name) => path.join(folder, name));
  // Missing captions are no reason to stop, a missing video is.
  if (!files.length) stop(`${msg('Video indirilemedi.', 'The video could not be downloaded.')} ${String(stderr).split('\n').filter((line) => line.startsWith('ERROR')).slice(0, 2).join(' ') || `yt-dlp: ${status}`}`);
  return files;
}

async function study(source, channelDir, keep) {
  const { eachFrame, loudnessOf, probe, writeSheet } = await import('../apps/render/quality.mjs');
  const isLink = /^https?:\/\//i.test(source);
  if (!isLink && !existsSync(source)) stop(msg(`Dosya bulunamadı: ${source}`, `File not found: ${source}`));
  const home = path.join(channelDir, 'research', 'references');
  mkdirSync(home, { recursive: true });
  const work = mkdtempSync(path.join(home, '.work-'));
  try {
    const files = isLink ? download(source, work) : [path.resolve(source)];
    const probed = await Promise.all(files.map(async (file) => ({ file, ...(await probe(file)) })));
    const picture = probed.find(({ width }) => width);
    const sound = probed.find(({ hasAudio }) => hasAudio);
    if (!picture) stop(msg('Dosyada görüntü yok.', 'The file has no picture.'));
    const infoFile = path.join(work, 'info.info.json');
    const info = existsSync(infoFile) ? JSON.parse(readFileSync(infoFile, 'utf8')) : {};
    const title = info.title ?? path.basename(source).replace(/\.\w+$/, '');
    const outDir = path.join(home, slugOf(title));
    mkdirSync(outDir, { recursive: true });

    const seconds = picture.video;
    const frames = [];
    await eachFrame(picture.file, { fps: FPS, width: 64, height: 36, pixelFormat: 'gray' }, (frame) => frames.push(Uint8Array.from(frame)));
    const cuts = findCuts(frames);
    const shots = [0, ...cuts].map((start, index) => (cuts[index] ?? seconds) - start);
    const perMinute = (from, to) => { const length = Math.min(to, seconds) - from; return length > 0 ? (cuts.filter((at) => at >= from && at < to).length / length) * 60 : null; };

    const vertical = picture.height > picture.width;
    const cell = vertical ? { width: 180, height: 320, columns: 8 } : { width: 384, height: 216, columns: 4 };
    const every = Math.max(1, seconds / 24);
    const wanted = new Map(Array.from({ length: 24 }, (_, index) => [Math.round((index + 0.5) * every * 2), index]).filter(([at]) => at < seconds * 2));
    const overview = [];
    const opening = [];
    const small = [];
    await eachFrame(picture.file, { fps: 2, width: cell.width, height: cell.height, pixelFormat: 'rgb24' }, (frame, index) => {
      if (wanted.has(index)) { overview.push(Buffer.from(frame)); small.push(Buffer.from(frame.filter((_, i) => Math.floor(i / 3) % 16 === 0))); }
      if (index < 24) opening.push(Buffer.from(frame));
    });
    writeSheet(overview, cell, path.join(outDir, 'overview.png'));
    writeSheet(opening, cell, path.join(outDir, 'opening.png'));

    const loudness = sound ? await loudnessOf(sound.file) : null;
    const captionFile = readdirSync(work).filter((name) => name.endsWith('.vtt')).sort((a, b) => Number(b.includes('-orig')) - Number(a.includes('-orig')))[0];
    const transcript = captionFile ? plainCaptions(readFileSync(path.join(work, captionFile), 'utf8')) : '';
    const words = transcript ? transcript.split(' ').length : 0;
    if (transcript) writeFileSync(path.join(outDir, 'transcript.txt'), `${transcript.replace(/([.!?]) /g, '$1\n')}\n`);

    const number = (value) => (value === null ? '-' : value.toFixed(1));
    const report = [
      `# ${msg('Örnek video', 'Reference video')}: ${title}`, '',
      msg('Yalnızca incelemek için. Bu videonun görüntüsü, sesi, cümlesi ya da kapağı bizim videoda kullanılamaz; alınacak olan ritim ve yapıdır.', 'For study only. No picture, sound, sentence or thumbnail of this video may be used in ours; what we take is rhythm and structure.'), '',
      `- ${msg('Kaynak', 'Source')}: ${isLink ? source : path.basename(source)}`,
      ...(info.channel ? [`- ${msg('Kanal', 'Channel')}: ${info.channel}`] : []),
      ...(info.view_count ? [`- ${msg('İzlenme', 'Views')}: ${info.view_count} (${new Date().toISOString().slice(0, 10)}), ${msg('yayın', 'published')} ${String(info.upload_date ?? '-').replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3')}`] : []),
      `- ${msg('Uzunluk', 'Length')}: ${clock(seconds)}, ${vertical ? msg('dikey', 'vertical') : msg('yatay', 'landscape')}`, '',
      `## ${msg('Kurgu', 'Edit')} (${msg('ölçüldü', 'measured')})`, '',
      `- ${msg('Kesme', 'Cuts')}: ${cuts.length}, ${msg('dakikada', 'per minute')} ${number((cuts.length / seconds) * 60)}`,
      `- ${msg('İlk 30 saniyede dakikada', 'In the first 30 seconds, per minute')}: ${number(perMinute(0, 30))}; ${msg('sonrasında', 'after that')}: ${number(perMinute(30, Infinity))}`,
      `- ${msg('Plan süresi', 'Shot length')}: ${msg('ortanca', 'median')} ${median(shots).toFixed(1)} s, ${msg('en uzun', 'longest')} ${Math.max(...shots).toFixed(1)} s`,
      `- ${msg('İlk kesme', 'First cut')}: ${cuts.length ? `${cuts[0].toFixed(1)} s` : '-'}`,
      `- ${msg('Dakika dakika kesme', 'Cuts minute by minute')}: ${Array.from({ length: Math.ceil(seconds / 60) }, (_, index) => cuts.filter((at) => Math.floor(at / 60) === index).length).join(', ')}`,
      `- ${msg('Ana renkler', 'Main colours')}: ${mainColors(small).join(' ')}`,
      `- ${msg('Ses', 'Sound')}: ${loudness ? `${number(loudness.loudness)} LUFS, ${msg('1,5 saniyeden uzun sessizlik', 'silences over 1.5 seconds')}: ${loudness.silences}` : '-'}`,
      `- ${msg('Konuşma', 'Speech')}: ${words ? `${words} ${msg('kelime, dakikada', 'words, per minute')} ${Math.round(words / (seconds / 60))}` : msg('altyazı bulunamadı', 'no captions found')}`, '',
      msg('Yumuşak geçişler (erime, kararma) kesme sayılmaz; gerçek sahne sayısı biraz daha yüksek olabilir.', 'Soft transitions (dissolves, fades) are not counted as cuts; the real number of scenes may be a little higher.'), '',
      `## ${msg('Bakılacaklar', 'To look at')}`, '',
      `- opening.png: ${msg('ilk 12 saniye, yarım saniyede bir', 'the first 12 seconds, one every half second')}`,
      `- overview.png: ${msg(`bütün video, ${every.toFixed(0)} saniyede bir`, `the whole video, one every ${every.toFixed(0)} seconds`)}`,
      ...(transcript ? [`- transcript.txt: ${msg('yapıyı görmek için', 'to see the structure')}`] : []), '',
    ].join('\n');
    writeFileSync(path.join(outDir, 'report.md'), report);
    if (keep && isLink) for (const file of files) renameSync(file, path.join(outDir, path.basename(file)));
    console.log(`${report}\n${outDir}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  const [source, channel] = rest.filter((item) => !item.startsWith('--'));
  if (command === 'setup') await setup().catch((error) => fail(error.message));
  else if (command === 'study' && source && channel) await study(source, path.resolve(channel), rest.includes('--keep')).catch((error) => fail(error.message));
  else console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].split('\n').map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
}
