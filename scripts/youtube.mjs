// Usage:
//   npm run youtube -- connect                 connects your YouTube channel (opens Google in the browser)
//   npm run youtube -- status                  shows which channel is connected
//   npm run youtube -- brand "<channel folder>"  puts brand/banner.png, description and keywords from brand/brand.json on the channel
//   npm run youtube -- upload "<video folder>"  uploads output/video.mp4 with publish.json, thumbnail and captions
//   npm run youtube -- videos "<channel folder>" saves the connected channel's videos and stats to research/my-videos.json and .md
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { accessToken, addCaptions, applyChannelBranding, myVideos, authorize, readClient, secretsDir, setThumbnail, uploadVideo, videoResource, whoAmI } from '../apps/server/src/youtube.js';
import { msg } from './lang.mjs';
import { activity } from './office-activity.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const channels = path.join(root, 'workspace', 'channels');
const [command, target, ...flags] = process.argv.slice(2);

let busyAgent = null;
// Ctrl+C or a closed window must not leave the worker "working" on the office screen.
process.on('SIGINT', () => {
  const done = busyAgent ? activity(busyAgent, 'finish', msg('Yükleme durduruldu', 'Upload stopped')) : Promise.resolve();
  done.finally(() => process.exit(130));
});
function fail(text) {
  console.error(text);
  if (!busyAgent) process.exit(1);
  // Tell the office first; callers await the result, so the script stops here.
  return activity(busyAgent, 'finish', text).then(() => process.exit(1));
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url.replace(/&/g, '^&')]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}

const setupHelp = msg(
  `YouTube bağlantısı için önce kendi Google Cloud istemcini oluştur:
1. https://console.cloud.google.com adresinde yeni bir proje aç.
2. "APIs & Services > Library" bölümünden "YouTube Data API v3"ü etkinleştir.
3. "OAuth consent screen"de uygulamayı "External" olarak kur ve kendi Google hesabını "Test users" listesine ekle.
4. "Credentials > Create credentials > OAuth client ID" ile türü "Desktop app" olan bir istemci oluştur ve JSON dosyasını indir.
5. O dosyayı şu adla kaydet: ${path.join(secretsDir, 'google-client.json')}
Sonra tekrar çalıştır: npm run youtube -- connect`,
  `To connect YouTube, first create your own Google Cloud client:
1. Create a new project at https://console.cloud.google.com.
2. Under "APIs & Services > Library", enable "YouTube Data API v3".
3. Set up the "OAuth consent screen" as "External" and add your own Google account under "Test users".
4. Under "Credentials > Create credentials > OAuth client ID", create a "Desktop app" client and download its JSON file.
5. Save that file as: ${path.join(secretsDir, 'google-client.json')}
Then run again: npm run youtube -- connect`,
);

if (command === 'connect') {
  if (!readClient()) fail(setupHelp);
  console.log(msg('Tarayıcıda Google açılıyor. YouTube kanalının hesabını seç ve izin ver:', 'Opening Google in your browser. Choose your YouTube channel\'s account and allow access:'));
  await authorize({ open: openBrowser });
  const channelsFound = await whoAmI({ token: await accessToken() });
  console.log(msg(`Bağlandı: ${channelsFound.map((item) => item.title).join(', ') || 'kanal bulunamadı'}`, `Connected: ${channelsFound.map((item) => item.title).join(', ') || 'no channel found'}`));
} else if (command === 'status') {
  if (!readClient()) fail(setupHelp);
  const found = await whoAmI({ token: await accessToken() }).catch((error) => fail(error.message));
  for (const item of found) console.log(`${item.title} (${item.id}) · ${item.subscribers ?? '?'} ${msg('abone', 'subscribers')} · ${item.videos ?? '?'} video`);
} else if (command === 'videos') {
  const folder = path.resolve(root, target ?? '');
  if (!target || !folder.startsWith(channels + path.sep)) fail(msg('Kanal klasörü workspace/channels altında olmalı.', 'The channel folder must be under workspace/channels.'));
  const token = await accessToken().catch((error) => fail(error.message));
  const { channel, videos } = await myVideos({ token }).catch((error) => fail(error.message));
  if (!channel) fail(msg('Bu hesapta YouTube kanalı bulunamadı.', 'No YouTube channel found on this account.'));
  mkdirSync(path.join(folder, 'research'), { recursive: true });
  writeFileSync(path.join(folder, 'research', 'my-videos.json'), `${JSON.stringify({ channel, fetchedAt: new Date().toISOString(), videos }, null, 2)}\n`);
  const rows = videos.map((video) => `| ${video.publishedAt.slice(0, 10)} | ${video.title.replace(/\|/g, '/')} | ${video.duration.replace('PT', '').toLowerCase()} | ${video.views} | ${video.likes} | ${video.comments} |`);
  writeFileSync(path.join(folder, 'research', 'my-videos.md'), `# ${channel.title}\n\n| Date | Title | Length | Views | Likes | Comments |\n| --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}\n`);
  console.log(msg(`${videos.length} video kaydedildi: research/my-videos.json`, `${videos.length} videos saved: research/my-videos.json`));
} else if (command === 'brand') {
  const folder = path.resolve(root, target ?? '');
  if (!target || !folder.startsWith(channels + path.sep)) fail(msg('Kanal klasörü workspace/channels altında olmalı.', 'The channel folder must be under workspace/channels.'));
  const brandDir = path.join(folder, 'brand');
  const metaFile = path.join(brandDir, 'brand.json');
  const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : {};
  const banner = path.join(brandDir, 'banner.png');
  const watermark = path.join(brandDir, 'watermark.png');
  if (!existsSync(banner) && !meta.description) fail(msg('brand/banner.png veya brand/brand.json yok; önce kapak ve marka tasarımcısı kanal kimliğini hazırlamalı.', 'brand/banner.png or brand/brand.json is missing; the cover and brand designer prepares the channel identity first.'));
  if (existsSync(banner)) {
    // PNG header: width and height are the two numbers right after "IHDR".
    const head = readFileSync(banner).subarray(0, 24);
    const [width, height] = [head.readUInt32BE(16), head.readUInt32BE(20)];
    if (width !== 2560 || height !== 1440) {
      fail(msg(`banner.png ${width}x${height} boyutunda; 2560x1440 olmalı. \`npm run banner -- "<kanal klasörü>"\` doğru boyutu ve güvenli alanı kendisi hazırlar.`,
        `banner.png is ${width}x${height}; it must be 2560x1440. \`npm run banner -- "<channel folder>"\` builds the right size and safe area for you.`));
    }
  }
  const token = await accessToken().catch((error) => fail(error.message));
  const result = await applyChannelBranding({
    banner: existsSync(banner) ? banner : null, watermark: existsSync(watermark) ? watermark : null,
    description: meta.description, keywords: meta.keywords, country: meta.country, token,
  }).catch((error) => fail(error.message));
  writeFileSync(path.join(brandDir, 'applied.json'), `${JSON.stringify({ ...result, appliedAt: new Date().toISOString() }, null, 2)}\n`);
  console.log(msg(`Kanala işlendi: ${result.done.join(', ')}`, `Applied to the channel: ${result.done.join(', ')}`));
  if (existsSync(path.join(brandDir, 'logo.png'))) {
    console.log(msg('Profil resmi (brand/logo.png) için YouTube API yok. Studio → Özelleştirme → Markalaşma → Profil resmi bölümünden yükle.',
      'YouTube has no API for the profile picture (brand/logo.png). Upload it in Studio → Customization → Branding → Profile picture.'));
  }
} else if (command === 'upload') {
  const folder = path.resolve(root, target ?? '');
  if (!target || !folder.startsWith(channels + path.sep)) fail(msg('Video klasörü workspace/channels altında olmalı.', 'The video folder must be under workspace/channels.'));
  const metaFile = path.join(folder, 'publish.json');
  const video = path.join(folder, 'output', 'video.mp4');
  if (!existsSync(metaFile)) fail(msg('publish.json yok; önce SEO uzmanı yayın paketini hazırlamalı.', 'publish.json is missing; the SEO specialist prepares it first.'));
  if (!existsSync(video)) fail(msg('output/video.mp4 yok.', 'output/video.mp4 is missing.'));
  const resultFile = path.join(folder, 'upload.json');
  if (existsSync(resultFile) && !flags.includes('--again')) {
    const previous = JSON.parse(readFileSync(resultFile, 'utf8'));
    fail(msg(`Bu video zaten yüklendi: ${previous.url}. Yine de yüklemek için --again ekle.`, `This video was already uploaded: ${previous.url}. Add --again to upload it anyway.`));
  }
  const channelFolder = path.resolve(folder, '..', '..');
  if (!existsSync(path.join(channelFolder, 'brand', 'applied.json')) && !flags.includes('--skip-brand')) {
    fail(msg('Kanalın kimliği (banner, açıklama) henüz YouTube\'a işlenmedi. Önce kapak ve marka tasarımcısı brand/ dosyalarını hazırlasın, sonra `npm run youtube -- brand "<kanal klasörü>"` çalışsın. Yine de yüklemek için --skip-brand ekle.',
      'The channel identity (banner, description) has not been applied to YouTube yet. Have the cover and brand designer prepare the brand/ files, then run `npm run youtube -- brand "<channel folder>"`. Add --skip-brand to upload anyway.'));
  }
  const meta = JSON.parse(readFileSync(metaFile, 'utf8'));
  busyAgent = 'publishPlanner';
  await activity(busyAgent, 'start', msg('Video YouTube\'a yükleniyor', 'Uploading the video to YouTube'));
  const resource = videoResource(meta);
  const token = await accessToken().catch((error) => fail(error.message));
  console.log(msg(`Yükleniyor (${(statSync(video).size / 1e6).toFixed(0)} MB, ${resource.status.privacyStatus})...`, `Uploading (${(statSync(video).size / 1e6).toFixed(0)} MB, ${resource.status.privacyStatus})...`));
  let shown = -1;
  const uploaded = await uploadVideo({
    file: video, resource, token,
    onProgress: (share) => { const percent = Math.floor(share * 10) * 10; if (percent > shown) { shown = percent; console.log(`%${percent}`); activity(busyAgent, 'progress', msg(`Yükleniyor: %${percent}`, `Uploading: ${percent}%`)); } },
  }).catch((error) => fail(error.message));
  const result = { videoId: uploaded.id, url: `https://youtu.be/${uploaded.id}`, studio: `https://studio.youtube.com/video/${uploaded.id}/edit`, privacy: uploaded.status?.privacyStatus, uploadedAt: new Date().toISOString(), notes: [] };

  await activity(busyAgent, 'progress', msg('Kapak ve altyazı ekleniyor', 'Adding thumbnail and captions'));
  const thumbnail = path.join(folder, meta.thumbnail ?? 'covers/cover-1.png');
  if (existsSync(thumbnail)) {
    await setThumbnail({ videoId: uploaded.id, file: thumbnail, token })
      .then(() => result.notes.push('thumbnail set'))
      .catch((error) => result.notes.push(`thumbnail not set: ${error.message}`));
  }
  const captions = path.join(folder, 'output', 'captions.srt');
  if (existsSync(captions) && meta.language && meta.uploadCaptions !== false) {
    await addCaptions({ videoId: uploaded.id, file: captions, language: meta.language, name: meta.captionName ?? '', token })
      .then(() => result.notes.push('captions added'))
      .catch((error) => result.notes.push(`captions not added: ${error.message}`));
  }
  writeFileSync(resultFile, `${JSON.stringify(result, null, 2)}\n`);
  console.log(msg(`Yüklendi: ${result.url} (${result.privacy})`, `Uploaded: ${result.url} (${result.privacy})`));
  await activity(busyAgent, 'finish', msg(`Yüklendi: ${result.url}`, `Uploaded: ${result.url}`));
  busyAgent = null;
  for (const note of result.notes) console.log(`- ${note}`);
  if (result.privacy === 'private' && meta.privacy && meta.privacy !== 'private' && !meta.publishAt) {
    console.log(msg('Not: video özel olarak kaldı. Google projen doğrulanmamışsa YouTube API yüklemelerini özel tutar; Studio\'dan herkese açık yapabilirsin.',
      'Note: the video stayed private. If your Google project is not verified, YouTube keeps API uploads private; you can make it public in Studio.'));
  }
} else {
  fail(msg('Komutlar: connect, status, videos "<kanal klasörü>", brand "<kanal klasörü>", upload "<video klasörü>"', 'Commands: connect, status, videos "<channel folder>", brand "<channel folder>", upload "<video folder>"'));
}
