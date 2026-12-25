import { readFileSync } from 'node:fs';
import path from 'node:path';
import { autoSync } from '../../../scripts/notes.mjs';
import { officeDataDir, projectRoot, serverPort } from './config.js';
import { configFile, readConfig } from './officeConfig.js';
import { readCalendar, videoPath } from './calendar.js';
import { channelsDir } from './channels.js';
import { removeDrafts } from './drafts.js';
import { postDue } from './instagram.js';
import { createPhone } from './phone.js';
import { OfficeHub } from './officeHub.js';
import { openFiles } from './publicFiles.js';
import { createOfficeServer } from './server.js';
import { createUpdateCheck } from './updates.js';
import { createVersionStore } from './versions.js';
import { refreshAll } from './youtubeStatus.js';

const { version } = JSON.parse(readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const updates = createUpdateCheck({ version, enabled: () => readConfig().updateCheck !== false });
let notesToCompare = [];
const hub = new OfficeHub({ dataDir: officeDataDir });
const phone = createPhone({ configFile, stateFile: path.join(officeDataDir, 'phone.json'), calendar: () => readCalendar() });
let askedYouTube = 0;
/** YouTube is asked (it only reads) when the office opens, every six hours, and soon after a publish time has come. */
async function askYouTube() {
  const since = Date.now() - askedYouTube;
  const due = since > 10 * 60_000 && readCalendar().items.some((item) => item.at && !item.marked && !['published', 'unlisted', 'missing'].includes(item.status) && new Date(item.at).getTime() < Date.now() - 60_000 && new Date(item.at).getTime() > askedYouTube - 30 * 60_000);
  if (since < 6 * 3_600_000 && !due) return;
  askedYouTube = Date.now();
  await refreshAll();
}
/** The calendar and the reminders on the user's phone. Nothing here may stop the office. */
async function keepCalendar() {
  try { await askYouTube(); } catch (error) { console.error(`YouTube was not asked: ${error.message}`); }
  if (!phone.status().on) return;
  try { await phone.sync(); } catch (error) { console.error(`The phone was not told: ${error.message}`); }
}
const askPhone = () => phone.askForAnswers(hub.active().map((job) => ({ title: hub.title(job), events: job.store.events, pending: job.store.pendingApprovals() }))).catch(() => {});
let posting = false;
/** Instagram has no scheduling in its interface for programs, so the open office posts what the user approved when its time comes. */
async function postToInstagram() {
  if (posting) return;
  posting = true;
  try {
    const { channels, items } = readCalendar();
    const due = items.filter((item) => item.auto && item.status === 'scheduled' && item.video && new Date(item.at).getTime() <= Date.now());
    const tr = readConfig().language === 'tr';
    await postDue(due.map((item) => ({ slug: item.channel, dir: path.join(channelsDir, item.channel, videoPath(item.video)) })), {
      open: openFiles,
      tell: async ({ dir, slug, url, reason }) => {
        const item = due.find((entry) => dir === path.join(channelsDir, entry.channel, videoPath(entry.video)));
        const name = channels.find((channel) => channel.slug === slug)?.name ?? slug;
        const title = reason ? (tr ? `${name}: Instagram gönderisi paylaşılamadı` : `${name}: the Instagram post did not go out`) : (tr ? `${name}: Instagram'da paylaşıldı` : `${name}: posted to Instagram`);
        await phone.tell(title, reason ? `${item?.title ?? ''}\n${tr ? 'Ayrıntı takvimde.' : 'See the calendar.'}` : item?.title ?? '', url);
      },
    });
  } catch (error) { console.error(`Instagram: ${error.message}`); } finally { posting = false; }
}
const everyTwoMinutes = () => {
  void updates.check();
  void keepCalendar();
  try { notesToCompare = autoSync(projectRoot)?.toCompare ?? []; } catch (error) { console.error(`Notes were not synced: ${error.message}`); }
};

const versions = createVersionStore();
/** Disk space: copies nobody needs any more, and the drafts of public videos. */
async function tidyDisk() {
  try {
    const freed = await versions.clean() + removeDrafts();
    if (freed > 1e6) console.log(`Disk space freed: ${(freed / 1e9).toFixed(1)} GB`);
  } catch (error) { console.error(`Old files were not cleaned: ${error.message}`); }
}
const server = createOfficeServer(hub, { versions, news: () => ({ newVersion: updates.newer(), notesToCompare }), phone });
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') console.error(`The office server already seems to be running (port ${serverPort}).`);
  else console.error(error);
  process.exit(1);
});
server.listen(serverPort, '127.0.0.1', () => {
  console.log(`Office server ready: http://127.0.0.1:${serverPort}`);
  everyTwoMinutes();
  setInterval(everyTwoMinutes, 2 * 60_000);
  void postToInstagram();
  setInterval(postToInstagram, 60_000);
  setInterval(askPhone, 30_000);
  setTimeout(tidyDisk, 60_000);
  setInterval(tidyDisk, 24 * 3_600_000);
});
