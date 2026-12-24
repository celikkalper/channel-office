import { readFileSync } from 'node:fs';
import path from 'node:path';
import { autoSync } from '../../../scripts/notes.mjs';
import { officeDataDir, projectRoot, serverPort } from './config.js';
import { readConfig } from './officeConfig.js';
import { OfficeHub } from './officeHub.js';
import { createOfficeServer } from './server.js';
import { createUpdateCheck } from './updates.js';

const { version } = JSON.parse(readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const updates = createUpdateCheck({ version, enabled: () => readConfig().updateCheck !== false });
let notesToCompare = [];
const everyTwoMinutes = () => {
  void updates.check();
  try { notesToCompare = autoSync(projectRoot)?.toCompare ?? []; } catch (error) { console.error(`Notes were not synced: ${error.message}`); }
};

const server = createOfficeServer(new OfficeHub({ dataDir: officeDataDir }), { news: () => ({ newVersion: updates.newer(), notesToCompare }) });
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') console.error(`The office server already seems to be running (port ${serverPort}).`);
  else console.error(error);
  process.exit(1);
});
server.listen(serverPort, '127.0.0.1', () => {
  console.log(`Office server ready: http://127.0.0.1:${serverPort}`);
  everyTwoMinutes();
  setInterval(everyTwoMinutes, 2 * 60_000);
});
