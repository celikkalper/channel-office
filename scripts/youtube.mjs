// Usage:
//   npm run youtube -- connect "<channel folder>"  connects that channel's own YouTube account (opens Google in the browser); every channel keeps its own connection
//   npm run youtube -- status                  lists every channel connection; with "<channel folder>" it checks that one live
//   npm run youtube -- brand "<channel folder>"  puts brand/banner.png, description and keywords from brand/brand.json on the channel
//   npm run youtube -- upload "<video folder>"  uploads output/video.mp4 with publish.json, thumbnail and captions
//   npm run youtube -- videos "<channel folder>" saves the connected channel's videos and stats to research/my-videos.json and .md
//   npm run youtube -- refresh ["<channel folder>"]  asks YouTube which videos are scheduled or public (dates can be changed in Studio); for the calendar, changes nothing on YouTube
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { accessToken, addCaptions, adoptLegacyConnection, applyChannelBranding, authorize, hasLegacyConnection, listConnections, myVideos, readClient, rememberChannel, secretsDir, setThumbnail, uploadVideo, videoResource, whoAmI } from '../apps/server/src/youtube.js';
import { refreshAll, refreshChannel } from '../apps/server/src/youtubeStatus.js';
import { msg } from './lang.mjs';
import { activity as reportActivity } from './office-activity.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const channels = path.join(root, 'workspace', 'channels');
const [command, target, ...flags] = process.argv.slice(2);

let busyAgent = null;
const activity = (agentId, phase, text) => reportActivity(agentId, phase, text, target);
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


/** The channel folder under workspace/channels that a path belongs to (a channel folder or a video folder inside it). */
function channelFolderOf(value) {
  const folder = path.resolve(root, value ?? '');
  if (!value || !folder.startsWith(channels + path.sep)) return null;
  const slug = path.relative(channels, folder).split(path.sep)[0];
  return path.join(channels, slug);
}
const needChannel = (value) => channelFolderOf(value)
  ?? fail(msg('Kanal klasörü workspace/channels altında olmalı.', 'The channel folder must be under workspace/channels.'));

/** The token for this channel's own connection, checked against the channel it was connected to. */
async function connectionFor(channelFolder) {
  const slug = path.basename(channelFolder);
  if (!listConnections().some((item) => item.slug === slug)) {
    if (hasLegacyConnection()) {
      await fail(msg(`Bu kanal (${slug}) için ayrı bir YouTube bağlantısı yok. Daha önce tek bağlantı kurmuştun; o hesap bu kanalın hesabıysa: npm run youtube -- connect "workspace/channels/${slug}" --use-current. Değilse aynı komutu --use-current olmadan çalıştır ve doğru hesabı seç.`,
        `There is no YouTube connection for this channel (${slug}) yet. You made a single connection earlier; if that account is this channel's account, run: npm run youtube -- connect "workspace/channels/${slug}" --use-current. Otherwise run the same command without --use-current and choose the right account.`));
    }
    await fail(msg(`Bu kanal (${slug}) için YouTube bağlantısı yok. Çalıştır: npm run youtube -- connect "workspace/channels/${slug}"`,
      `There is no YouTube connection for this channel (${slug}). Run: npm run youtube -- connect "workspace/channels/${slug}"`));
  }
  const token = await accessToken({ slug }).catch((error) => fail(error.message));
  const found = await whoAmI({ token }).catch((error) => fail(error.message));
  const expected = listConnections().find((item) => item.slug === slug)?.channelId;
  const channel = found.find((item) => item.id === expected) ?? (expected ? null : found[0]);
  if (!channel) {
    await fail(msg(`Bu klasörün bağlantısı başka bir kanala ait; bu hesapta beklenen kanal (${expected}) yok. Doğru hesapla tekrar bağla: npm run youtube -- connect "workspace/channels/${slug}"`,
      `This folder's connection belongs to a different channel; the expected channel (${expected}) is not on this account. Connect again with the right account: npm run youtube -- connect "workspace/channels/${slug}"`));
  }
  return { token, slug, channel };
}

const setupHelp = msg(
  `YouTube bağlantısı için önce kendi Google Cloud istemcini oluştur:
1. https://console.cloud.google.com adresinde yeni bir proje aç.
2. "APIs & Services > Library" bölümünden "YouTube Data API v3"ü etkinleştir.
3. "OAuth consent screen"de uygulamayı "External" olarak kur ve kendi Google hesabını "Test users" listesine ekle.
4. "Credentials > Create credentials > OAuth client ID" ile türü "Desktop app" olan bir istemci oluştur ve JSON dosyasını indir.
5. O dosyayı şu adla kaydet: ${path.join(secretsDir, 'google-client.json')}
Sonra tekrar çalıştır: npm run youtube -- connect "workspace/channels/<kanal>"`,
  `To connect YouTube, first create your own Google Cloud client:
1. Create a new project at https://console.cloud.google.com.
2. Under "APIs & Services > Library", enable "YouTube Data API v3".
3. Set up the "OAuth consent screen" as "External" and add your own Google account under "Test users".
4. Under "Credentials > Create credentials > OAuth client ID", create a "Desktop app" client and download its JSON file.
5. Save that file as: ${path.join(secretsDir, 'google-client.json')}
Then run again: npm run youtube -- connect "workspace/channels/<channel>"`,
);

if (command === 'connect') {
  if (!readClient()) fail(setupHelp);
  const channelFolder = needChannel(target);
  const slug = path.basename(channelFolder);
  if (!existsSync(channelFolder)) fail(msg(`Kanal klasörü yok: ${channelFolder}`, `The channel folder does not exist: ${channelFolder}`));
  const before = listConnections().find((item) => item.slug === slug);
  if (flags.includes('--use-current')) {
    adoptLegacyConnection(slug);
  } else {
    console.log(msg(`Tarayıcıda Google açılıyor. "${slug}" kanalının YouTube hesabını seç ve izin ver:`, `Opening Google in your browser. Choose the YouTube account of the "${slug}" channel and allow access:`));
    await authorize({ open: openBrowser, slug });
  }
  const found = await whoAmI({ token: await accessToken({ slug }) }).catch((error) => fail(error.message));
  if (!found.length) fail(msg('Bu Google hesabında YouTube kanalı bulunamadı. Doğru hesabı seçtiğinden emin ol ve tekrar dene.', 'No YouTube channel was found on this Google account. Make sure you chose the right account and try again.'));
  rememberChannel(slug, found[0]);
  writeFileSync(path.join(channelFolder, 'youtube.json'), `${JSON.stringify({ channelId: found[0].id, title: found[0].title, connectedAt: new Date().toISOString() }, null, 2)}\n`);
  console.log(msg(`Bağlandı: ${slug} → ${found.map((item) => item.title).join(', ')}`, `Connected: ${slug} → ${found.map((item) => item.title).join(', ')}`));
  if (found.length > 1) console.log(msg(`Bu hesapta ${found.length} kanal var; "${found[0].title}" bu klasöre bağlandı.`, `This account has ${found.length} channels; "${found[0].title}" was connected to this folder.`));
  if (before?.channelId && before.channelId !== found[0].id) console.log(msg(`Dikkat: bu klasör daha önce "${before.title}" kanalına bağlıydı, şimdi "${found[0].title}" kanalına bağlandı.`, `Note: this folder was connected to "${before.title}" before; it is now connected to "${found[0].title}".`));
  const sameChannel = listConnections().filter((item) => item.channelId === found[0].id && item.slug !== slug);
  if (sameChannel.length) console.log(msg(`Dikkat: aynı kanal başka bir klasörde de bağlı: ${sameChannel.map((item) => item.slug).join(', ')}`, `Note: the same channel is also connected to another folder: ${sameChannel.map((item) => item.slug).join(', ')}`));
} else if (command === 'status') {
  if (!readClient()) fail(setupHelp);
  if (target) {
    const { channel, slug } = await connectionFor(needChannel(target));
    console.log(`${slug} → ${channel.title} (${channel.id}) · ${channel.subscribers ?? '?'} ${msg('abone', 'subscribers')} · ${channel.videos ?? '?'} video`);
  } else {
    const all = listConnections();
    if (!all.length) console.log(msg('Hiçbir kanal için YouTube bağlantısı yok.', 'No channel has a YouTube connection yet.'));
    for (const item of all) console.log(`${item.slug} → ${item.title ?? '?'} (${item.channelId ?? '?'})`);
    if (hasLegacyConnection()) console.log(msg('Eski tek bağlantı var. Bir kanala aktarmak için: npm run youtube -- connect "workspace/channels/<kanal>" --use-current', 'There is an older single connection. To move it to a channel: npm run youtube -- connect "workspace/channels/<channel>" --use-current'));
  }
} else if (command === 'refresh') {
  const results = target ? [await refreshChannel(path.basename(needChannel(target)))] : await refreshAll();
  const reasons = { notConnected: msg('YouTube bağlı değil', 'YouTube is not connected'), otherChannel: msg('bağlantı başka bir kanala ait', 'the connection belongs to another channel') };
  for (const { channel, checked, error } of results) console.log(`${channel}: ${error ? reasons[error] ?? error : msg(`${checked} video kontrol edildi`, `${checked} videos checked`)}`);
  if (results.some((item) => item.error)) process.exitCode = 1;
} else if (command === 'videos') {
  const folder = needChannel(target);
  const { token } = await connectionFor(folder);
  const { channel, videos } = await myVideos({ token }).catch((error) => fail(error.message));
  if (!channel) fail(msg('Bu hesapta YouTube kanalı bulunamadı.', 'No YouTube channel found on this account.'));
  mkdirSync(path.join(folder, 'research'), { recursive: true });
  writeFileSync(path.join(folder, 'research', 'my-videos.json'), `${JSON.stringify({ channel, fetchedAt: new Date().toISOString(), videos }, null, 2)}\n`);
  const rows = videos.map((video) => `| ${video.publishedAt.slice(0, 10)} | ${video.title.replace(/\|/g, '/')} | ${video.duration.replace('PT', '').toLowerCase()} | ${video.views} | ${video.likes} | ${video.comments} |`);
  writeFileSync(path.join(folder, 'research', 'my-videos.md'), `# ${channel.title}\n\n| Date | Title | Length | Views | Likes | Comments |\n| --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}\n`);
  console.log(msg(`${videos.length} video kaydedildi: research/my-videos.json`, `${videos.length} videos saved: research/my-videos.json`));
} else if (command === 'brand') {
  const folder = needChannel(target);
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
  const { token, channel } = await connectionFor(folder);
  console.log(msg(`Kanal: ${channel.title}`, `Channel: ${channel.title}`));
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
  const channelFolder = needChannel(target);
  if (folder === channelFolder) fail(msg('Bir video klasörü ver: workspace/channels/<kanal>/videos/<video>', 'Give a video folder: workspace/channels/<channel>/videos/<video>'));
  if (['instagram', 'tiktok'].includes(path.basename(path.dirname(folder)))) fail(msg('Bu klasör YouTube için değil. Kısa videonun YouTube sürümü yanındaki shorts/ klasöründedir.', 'This folder is not for YouTube. The YouTube version of a Short is in the shorts/ folder beside it.'));
  const metaFile = path.join(folder, 'publish.json');
  const video = path.join(folder, 'output', 'video.mp4');
  if (!existsSync(metaFile)) fail(msg('publish.json yok; önce SEO uzmanı yayın paketini hazırlamalı.', 'publish.json is missing; the SEO specialist prepares it first.'));
  if (!existsSync(video)) fail(msg('output/video.mp4 yok.', 'output/video.mp4 is missing.'));
  const resultFile = path.join(folder, 'upload.json');
  if (existsSync(resultFile) && !flags.includes('--again')) {
    const previous = JSON.parse(readFileSync(resultFile, 'utf8'));
    fail(msg(`Bu video zaten yüklendi: ${previous.url}. Yine de yüklemek için --again ekle.`, `This video was already uploaded: ${previous.url}. Add --again to upload it anyway.`));
  }
  if (!existsSync(path.join(channelFolder, 'brand', 'applied.json')) && !flags.includes('--skip-brand')) {
    fail(msg('Kanalın kimliği (banner, açıklama) henüz YouTube\'a işlenmedi. Önce kapak ve marka tasarımcısı brand/ dosyalarını hazırlasın, sonra `npm run youtube -- brand "<kanal klasörü>"` çalışsın. Yine de yüklemek için --skip-brand ekle.',
      'The channel identity (banner, description) has not been applied to YouTube yet. Have the cover and brand designer prepare the brand/ files, then run `npm run youtube -- brand "<channel folder>"`. Add --skip-brand to upload anyway.'));
  }
  const meta = JSON.parse(readFileSync(metaFile, 'utf8'));
  busyAgent = 'publishPlanner';
  await activity(busyAgent, 'start', msg('Video YouTube\'a yükleniyor', 'Uploading the video to YouTube'));
  const resource = videoResource(meta);
  const { token, channel } = await connectionFor(channelFolder);
  console.log(msg(`Kanal: ${channel.title}`, `Channel: ${channel.title}`));
  console.log(msg(`Yükleniyor (${(statSync(video).size / 1e6).toFixed(0)} MB, ${resource.status.privacyStatus})...`, `Uploading (${(statSync(video).size / 1e6).toFixed(0)} MB, ${resource.status.privacyStatus})...`));
  let shown = -1;
  const uploaded = await uploadVideo({
    file: video, resource, token,
    onProgress: (share) => { const percent = Math.floor(share * 10) * 10; if (percent > shown) { shown = percent; console.log(`%${percent}`); activity(busyAgent, 'progress', msg(`Yükleniyor: %${percent}`, `Uploading: ${percent}%`)); } },
  }).catch((error) => fail(error.message));
  const result = { channel: channel.title, channelId: channel.id, videoId: uploaded.id, url: `https://youtu.be/${uploaded.id}`, studio: `https://studio.youtube.com/video/${uploaded.id}/edit`, privacy: uploaded.status?.privacyStatus, uploadedAt: new Date().toISOString(), notes: [] };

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
  fail(msg('Komutlar: connect "<kanal klasörü>", status ["<kanal klasörü>"], refresh ["<kanal klasörü>"], videos "<kanal klasörü>", brand "<kanal klasörü>", upload "<video klasörü>"', 'Commands: connect "<channel folder>", status ["<channel folder>"], refresh ["<channel folder>"], videos "<channel folder>", brand "<channel folder>", upload "<video folder>"'));
}
