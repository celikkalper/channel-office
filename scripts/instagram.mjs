// Posts to Instagram through Meta's official API with the user's own Meta app.
//   npm run instagram -- connect "<channel folder>"     opens a page where the user pastes that account's access token (never in the chat)
//   npm run instagram -- status ["<channel folder>"]    which channels are connected; with a folder it asks Instagram
//   npm run instagram -- pictures on|off                lets the office show Instagram the finished pictures for a minute (videos need nothing)
//   npm run instagram -- check "<post folder>"          is everything there? posts nothing
//   npm run instagram -- post "<post folder>"           posts it now
//   npm run instagram -- queue "<post folder>"          the open office posts it at its publish time
//   npm run instagram -- unqueue "<post folder>"        takes that back
//   npm run instagram -- disconnect "<channel folder>"  forgets the token on this computer
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { accountsOf, approvePost, checkConnection, listInstagram, needsAddress, postFolder, readPost, removeConnection, saveConnection, withdrawPost } from '../apps/server/src/instagram.js';
import { installTunnel, openFiles, picturesOn, tunnelProgram } from '../apps/server/src/publicFiles.js';
import { readPorts } from '../apps/server/src/ports.js';
import { askForSecret } from '../apps/server/src/tokenPage.js';
import { msg } from './lang.mjs';
import { activity } from './office-activity.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const channels = path.join(root, 'workspace', 'channels');
const [command, target] = process.argv.slice(2);
const usage = msg('Komutlar: connect, status, pictures on|off, check, post, queue, unqueue, disconnect', 'Commands: connect, status, pictures on|off, check, post, queue, unqueue, disconnect');

const picturesHelp = msg('Resimli gönderiler için önce: npm run instagram -- pictures on', 'Posts with pictures first need: npm run instagram -- pictures on');
const reasons = {
  notConnected: msg('Bu kanalın Instagram hesabı bağlı değil: npm run instagram -- connect "<kanal klasörü>"', 'This channel has no Instagram connection: npm run instagram -- connect "<channel folder>"'),
  token: msg('Instagram bu bağlantıyı artık kabul etmiyor. Meta\'da yeni anahtar üretip yeniden bağla: npm run instagram -- connect "<kanal klasörü>"', 'Instagram no longer accepts this connection. Make a new token at Meta and connect again: npm run instagram -- connect "<channel folder>"'),
  permission: msg('Anahtarın paylaşma izni yok. Meta\'daki yapılandırmada instagram_content_publish izni seçili olmalı.', 'The token may not post. The configuration at Meta must include instagram_content_publish.'),
  limit: msg('Bu hesabın Instagram\'daki sınırı doldu; daha sonra yeniden dene.', 'Instagram\'s limit for this account is used up; try again later.'),
  offline: msg('Instagram\'a ulaşılamadı. İnternet bağlantısını kontrol et.', 'Instagram could not be reached. Check the internet connection.'),
  refused: msg('Instagram gönderiyi kabul etmedi.', 'Instagram refused the post.'),
  slow: msg('Meta dosyayı hazırlamayı bitirmedi. Paylaşılmadı; birazdan yeniden dene.', 'Meta did not finish preparing the file. Nothing was posted; try again shortly.'),
  running: msg('Bu gönderi şu anda paylaşılıyor ya da az önce yarıda kaldı. Bekleyip Instagram profiline bak.', 'This post is being posted right now or was just interrupted. Wait a little and look at the Instagram profile.'),
  uncertain: msg('Önceki denemenin sonucu belli değil. İki kez paylaşmamak için durdum: profile bak. Paylaşıldıysa npm run videos -- posted, paylaşılmadıysa klasördeki posting.json silinip yeniden denenir.', 'It is unclear what became of the earlier try. I stopped so it does not go out twice: look at the profile. If it is there, npm run videos -- posted; if not, delete posting.json in the folder and try again.'),
  partial: msg('Hikâyelerin bir kısmı paylaşıldı, kalanı paylaşılamadı. Kalanını Instagram\'dan elle paylaş, sonra npm run videos -- posted.', 'Some of the stories went out, the rest did not. Post the rest by hand in Instagram, then npm run videos -- posted.'),
  already: msg('Bu gönderi zaten paylaşılmış.', 'This post is already out.'),
  noText: msg('publish.json ya da içindeki açıklama yok.', 'publish.json or its caption is missing.'),
  hashtags: msg('Instagram en fazla 5 etikete izin veriyor.', 'Instagram allows at most 5 hashtags.'),
  longText: msg('Açıklama 2.200 karakterden uzun.', 'The caption is longer than 2,200 characters.'),
  aiLabel: msg('publish.json içinde aiLabel (true ya da false) yok; yapay zekâ etiketi bilinmeden paylaşılmaz.', 'publish.json has no aiLabel (true or false); nothing is posted without knowing about the AI label.'),
  noVideo: msg('output/video.mp4 yok.', 'output/video.mp4 is missing.'),
  notDrawn: msg('Kareler çizilmemiş ya da sayısı post.json ile aynı değil: npm run post -- render "<gönderi klasörü>"', 'The slides are not drawn or do not match post.json: npm run post -- render "<post folder>"'),
  slides: msg('Carousel 2 ile 10 kare arasında olmalı.', 'A carousel has 2 to 10 slides.'),
  noDate: msg('Yayın zamanı yok: npm run schedule -- set "<kanal klasörü>" "<gönderi klasörü>"', 'There is no publish time: npm run schedule -- set "<channel folder>" "<post folder>"'),
  past: msg('Yayın zamanı geçmiş. Yeni bir zaman ver ya da hemen paylaş.', 'The publish time has passed. Set a new one or post it now.'),
  picturesOff: picturesHelp,
  address: msg('Resimler için geçici adres açılamadı. Paylaşılmadı; birazdan yeniden dene.', 'No temporary address could be opened for the pictures. Nothing was posted; try again shortly.'),
};
const explain = (error) => [reasons[error.reason] ?? error.message, error.reason === 'refused' || error.reason === 'limit' ? error.message : null].filter(Boolean).join(' ');
const fail = (text) => { console.error(text); process.exitCode = 1; };

/** A folder under workspace/channels and the channel it belongs to. */
function place(value, whole = false) {
  const folder = path.resolve(root, value ?? '');
  if (!value || !folder.startsWith(channels + path.sep) || !existsSync(folder)) throw new Error(msg(`Klasör workspace/channels altında yok: ${value ?? ''}`, `No such folder under workspace/channels: ${value ?? ''}`));
  const slug = path.relative(channels, folder).split(path.sep)[0];
  if (!whole && folder === path.join(channels, slug)) throw new Error(msg('Gönderinin klasörü gerekli, kanalın değil.', 'This needs the folder of the post, not of the channel.'));
  return { folder: whole ? path.join(channels, slug) : folder, slug };
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url.replace(/&/g, '^&')]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
  console.log(msg(`Tarayıcıda bir sayfa açılıyor. Açılmazsa bu adresi kendin aç: ${url}`, `A page opens in the browser. If it does not, open this address yourself: ${url}`));
}

const kinds = { reel: 'Reels', story: msg('Hikâye', 'Story'), carousel: 'Carousel', image: msg('Tek görsel', 'Single picture') };
const show = (plan, account) => console.log([
  `${kinds[plan.kind]}: ${plan.title}`,
  `${msg('Hesap', 'Account')}: ${account ? `@${account.username}` : msg('bağlı değil', 'not connected')}`,
  `${msg('Dosya', 'Files')}: ${plan.files.length}`,
  `${msg('Zaman', 'Time')}: ${plan.at ?? '-'}`,
  `${msg('Yapay zekâ etiketi', 'AI label')}: ${plan.aiLabel ? msg('açık', 'on') : msg('kapalı', 'off')}`,
  ...(plan.text ? ['', plan.text] : []),
].join('\n'));

async function connect() {
  const { folder, slug } = place(target, true);
  const { secret, choice } = await askForSecret({
    open: openBrowser,
    texts: {
      title: msg(`"${slug}" için Instagram bağlantısı`, `Instagram connection for "${slug}"`),
      intro: msg('Meta\'da "Erişim belirteci oluştur" (Generate token) düğmesinin verdiği uzun metni buraya yapıştır. Doğru hesap için üretildiğinden emin ol.', 'Paste the long text that "Generate token" gave you at Meta. Make sure it was made for the right account.'),
      label: msg('Erişim belirteci', 'Access token'), button: msg('Bağla', 'Connect'),
      safe: msg('Belirteç yalnızca bu bilgisayarda saklanır ve yalnızca Meta\'ya gönderilir.', 'The token is kept only on this computer and sent only to Meta.'),
      which: msg('Bu klasör hangi hesap için?', 'Which account is this folder for?'),
      done: (label) => msg(`Bağlandı: ${label}`, `Connected: ${label}`), close: msg('Bu sayfayı kapatabilirsin.', 'You can close this page.'),
      timeout: msg('Süre doldu; belirteç girilmedi.', 'Time is up; no token was entered.'),
    },
    check: async (token) => {
      if (/^IG/.test(token)) throw new Error(msg('Bu, eski Instagram girişinin belirteci. "Unified login" bölümünde üretilen ve EAA ile başlayan belirteç gerekiyor.', 'This token comes from the older Instagram login. The one made under "Unified login" is needed; it starts with EAA.'));
      const accounts = await accountsOf(token).catch((error) => { throw new Error(error.reason === 'token' ? msg('Instagram bu belirteci tanımadı. Tamamını kopyaladığından emin ol.', 'Instagram did not recognise this token. Make sure you copied all of it.') : explain(error)); });
      if (!accounts.length) throw new Error(msg('Bu belirteçle ulaşılabilen Instagram hesabı yok. Meta\'da hesabın portföye eklendiğini ve belirteç üretirken seçildiğini kontrol et.', 'This token reaches no Instagram account. Check at Meta that the account is in the portfolio and was chosen when the token was made.'));
      return accounts.map((account) => ({ id: account.id, label: `@${account.username || account.id}`, account }));
    },
  });
  const other = listInstagram().find((item) => item.slug !== slug && item.account?.id === choice.id);
  saveConnection(slug, { token: secret, account: choice.account });
  mkdirSync(path.join(folder, 'instagram'), { recursive: true });
  writeFileSync(path.join(folder, 'instagram', 'account.json'), `${JSON.stringify({ ...choice.account, connectedAt: new Date().toISOString() }, null, 2)}\n`);
  console.log(msg(`Bağlandı: ${slug} → ${choice.label}`, `Connected: ${slug} → ${choice.label}`));
  if (other) console.log(msg(`Dikkat: aynı hesap başka bir klasöre de bağlı: ${other.slug}`, `Note: the same account is also connected to another folder: ${other.slug}`));
  if (!picturesOn()) console.log(msg('Reels hazır. ', 'Reels are ready. ') + picturesHelp);
}

async function run() {
  if (command === 'connect') return connect();
  if (command === 'disconnect') {
    const { folder, slug } = place(target, true);
    removeConnection(slug);
    rmSync(path.join(folder, 'instagram', 'account.json'), { force: true });
    return console.log(msg('Belirteç bu bilgisayardan silindi. Meta tarafında da kaldırmak için: Instagram > Ayarlar > Web sitesi izinleri > Uygulamalar ve internet siteleri.', 'The token was deleted from this computer. To remove it at Meta too: Instagram > Settings > Website permissions > Apps and websites.'));
  }
  if (command === 'status') {
    const all = listInstagram();
    if (target) {
      const { slug } = place(target, true);
      const { account, used, total } = await checkConnection(slug);
      console.log(`${slug} → @${account.username}${total ? ` · ${msg('son 24 saatte paylaşılan', 'posted in the last 24 hours')}: ${used}/${total}` : ''}`);
    } else {
      if (!all.length) console.log(msg('Hiçbir kanal için Instagram bağlantısı yok.', 'No channel has an Instagram connection yet.'));
      for (const { slug, account } of all) console.log(`${slug} → @${account?.username ?? '?'}`);
    }
    return console.log(picturesOn() ? msg('Resimli gönderiler: açık', 'Posts with pictures: on') : picturesHelp);
  }
  if (command === 'pictures') {
    if (target === 'off') { rmSync(tunnelProgram, { force: true }); return console.log(msg('Kapatıldı; resimli gönderiler elle paylaşılır.', 'Turned off; posts with pictures are posted by hand.')); }
    if (target !== 'on') return fail('npm run instagram -- pictures on|off');
    const version = await installTunnel();
    console.log(msg('Kuruldu, deneniyor…', 'Installed, trying it…'));
    // Any small file will do: the test only asks whether the outside world can reach it.
    const address = await openFiles([path.join(root, 'package.json')]).catch((error) => { throw new Error(msg(`Kuruldu ama geçici adres açılamadı (${error.message}). Güvenlik duvarı ya da ağ engelliyor olabilir.`, `Installed, but no temporary address could be opened (${error.message}). A firewall or the network may block it.`)); });
    await address.close();
    return console.log(msg(`Açıldı (cloudflared ${version}). Resimler yalnızca paylaşım sırasında, tahmin edilemeyen bir adresten görünür.`, `Turned on (cloudflared ${version}). Pictures can be seen only while posting, at an address nobody can guess.`));
  }
  if (!['check', 'post', 'queue', 'unqueue'].includes(command)) return fail(usage);
  const { folder, slug } = place(target);
  if (command === 'unqueue') { withdrawPost(folder); return console.log(msg('Geri alındı; ofis bu gönderiyi kendisi paylaşmaz.', 'Taken back; the office will not post this by itself.')); }
  const account = listInstagram().find((item) => item.slug === slug)?.account;
  const plan = readPost(folder);
  if (command === 'check') {
    show(plan, account);
    if (!account) return fail(reasons.notConnected);
    if (needsAddress(plan) && !picturesOn()) return fail(picturesHelp);
    return undefined;
  }
  if (!account) return fail(reasons.notConnected);
  if (needsAddress(plan) && !picturesOn()) return fail(picturesHelp);
  if (command === 'queue') {
    approvePost(folder);
    show(plan, account);
    const open = await fetch(`http://127.0.0.1:${readPorts(root).server}/jobs`, { signal: AbortSignal.timeout(2000) }).then((response) => response.ok).catch(() => false);
    return console.log(`\n${msg('Sıraya alındı. O saatte bilgisayar ve ofis açık olmalı; içerik değişirse ofis paylaşmaz, sorar.', 'Queued. The computer and the office must be on at that time; if the content changes, the office does not post it and asks.')}${open ? '' : ` ${msg('Ofis şu anda kapalı: npm run office', 'The office is closed right now: npm run office')}`}`);
  }
  await activity('publishPlanner', 'start', msg('Instagram\'da paylaşıyor', 'Posting to Instagram'), folder);
  try {
    const steps = { uploading: msg('Yükleniyor…', 'Uploading…'), processing: msg('Instagram hazırlıyor…', 'Instagram is preparing it…') };
    const { url, notes } = await postFolder(folder, { slug, open: openFiles, say: (step) => console.log(steps[step]) });
    console.log(`${msg('Paylaşıldı', 'Posted')}: ${url ?? `@${account.username}`}`);
    if (plan.kind === 'reel' && !plan.cover) console.log(msg('Kapak olarak videonun kendi karesi kullanıldı (JPG kapak yoktu).', 'A frame of the video is the cover (there was no JPG cover).'));
    if (notes.includes('noCover')) console.log(msg('Kapak gönderilemedi; videonun kendi karesi kullanıldı.', 'The cover could not be sent; a frame of the video is used.'));
    if (notes.includes('found')) console.log(msg('Önceki deneme aslında paylaşılmış; yeniden paylaşılmadı.', 'The earlier try had gone out after all; it was not posted again.'));
    await activity('publishPlanner', 'finish', msg('Instagram\'da paylaşıldı', 'Posted to Instagram'), folder);
  } catch (error) { await activity('publishPlanner', 'finish', explain(error), folder); throw error; }
  return undefined;
}
try { await run(); } catch (error) { fail(explain(error)); }
