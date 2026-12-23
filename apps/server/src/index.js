import { officeDataDir, serverPort } from './config.js';
import { OfficeHub } from './officeHub.js';
import { createOfficeServer } from './server.js';

const server = createOfficeServer(new OfficeHub({ dataDir: officeDataDir }));
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') console.error(`The office server already seems to be running (port ${serverPort}).`);
  else console.error(error);
  process.exit(1);
});
server.listen(serverPort, '127.0.0.1', () => console.log(`Office server ready: http://127.0.0.1:${serverPort}`));
