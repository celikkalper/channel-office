import { readFileSync } from 'node:fs';
import path from 'node:path';
import { autoSync } from '../../../scripts/notes.mjs';
import { officeDataDir, projectRoot, serverPort } from './config.js';
import { configFile, readConfig } from './officeConfig.js';
import { readCalendar } from './calendar.js';
import { createPhone } from './phone.js';
import { OfficeHub } from './officeHub.js';
import { createOfficeServer } from './server.js';
import { createUpdateCheck } from './updates.js';
import { refreshAll } from './youtubeStatus.js';

const { version } = JSON.parse(readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const updates = createUpdateCheck({ version, enabled: () => readConfig().updateCheck !== false });
let notesToCompare = [];
const hub = new OfficeHub({ dataDir: officeDataDir });
const phone = createPhone({ configFile, stateFile: path.join(officeDataDir, 'phone.json'), calendar: () => readCalendar() });
let askedYouTube = 0;
/** The reminders on the user's phone; only when turned on. Nothing here may stop the office. */
async function tellPhone() {
  if (!phone.status().on) return;
  try {
    // Dates changed in Studio should reach the phone too, so YouTube is asked when the office opens and every six hours (it only reads).
    if (Date.now() - askedYouTube > 6 * 3_600_000) { askedYouTube = Date.now(); await refreshAll().catch(() => []); }
    await phone.sync();
  } catch (error) { console.error(`The phone was not told: ${error.message}`); }
}
const askPhone = () => phone.askForAnswers(hub.active().map((job) => ({ title: hub.title(job), events: job.store.events, pending: job.store.pendingApprovals() }))).catch(() => {});
const everyTwoMinutes = () => {
  void updates.check();
  void tellPhone();
  try { notesToCompare = autoSync(projectRoot)?.toCompare ?? []; } catch (error) { console.error(`Notes were not synced: ${error.message}`); }
};

const server = createOfficeServer(hub, { news: () => ({ newVersion: updates.newer(), notesToCompare }), phone });
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') console.error(`The office server already seems to be running (port ${serverPort}).`);
  else console.error(error);
  process.exit(1);
});
server.listen(serverPort, '127.0.0.1', () => {
  console.log(`Office server ready: http://127.0.0.1:${serverPort}`);
  everyTwoMinutes();
  setInterval(everyTwoMinutes, 2 * 60_000);
  setInterval(askPhone, 30_000);
});
