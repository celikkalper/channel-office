// Notifications on the phone, through the free ntfy app. The calendar tab of the office screen has the same as buttons.
//   npm run phone -- on                turns it on and shows the code to type into the app
//   npm run phone -- status            is it on, what is sent
//   npm run phone -- test              sends a notification now
//   npm run phone -- reminders 1d,1h   how early it reminds (m, h, d; at most four, at most 2 days)
//   npm run phone -- approvals on|off  also tell the phone when a card waits for an answer
//   npm run phone -- new-code          a new code, if somebody else learned the old one (type it into the app again)
//   npm run phone -- off               takes back what is planned and stops
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCalendar } from '../apps/server/src/calendar.js';
import { configFile } from '../apps/server/src/officeConfig.js';
import { createPhone } from '../apps/server/src/phone.js';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const phone = createPhone({ configFile, stateFile: path.join(root, 'workspace', '.office', 'phone.json'), calendar: () => readCalendar(path.join(root, 'workspace', 'channels')) });
const [command, value] = process.argv.slice(2);
const fail = (text) => { console.error(text); process.exit(1); };
const early = (minutes) => (minutes % 1440 === 0 ? msg(`${minutes / 1440} gün`, `${minutes / 1440} d`) : minutes % 60 === 0 ? msg(`${minutes / 60} saat`, `${minutes / 60} h`) : msg(`${minutes} dakika`, `${minutes} min`));
const problems = {
  off: msg('Telefon bildirimleri kapalı. Açmak için: npm run phone -- on', 'Phone notifications are off. To turn them on: npm run phone -- on'),
  offline: msg('ntfy.sh adresine ulaşılamadı. İnternet bağlantısını kontrol et.', 'ntfy.sh could not be reached. Check the internet connection.'),
  busy: msg('ntfy şu an kabul etmedi; ofis birazdan yeniden dener.', 'ntfy did not accept it right now; the office tries again shortly.'),
  failed: msg('ntfy mesajı kabul etmedi.', 'ntfy refused the message.'),
};
const show = (details) => {
  if (!details.on) return console.log(problems.off);
  console.log(msg(`Telefon bildirimleri açık. Hatırlatma: yayından ${details.reminders.map(early).join(' ve ')} önce. Onay kartları: ${details.approvals ? 'açık' : 'kapalı'}.`, `Phone notifications are on. Reminders: ${details.reminders.map(early).join(' and ')} before a publish time. Approval cards: ${details.approvals ? 'on' : 'off'}.`));
  console.log(`${msg('Kod', 'Code')}: ${details.code}`);
  if (details.problem) console.log(problems[details.problem]);
};
const how = () => console.log(msg(`Telefonda bir kez yapılacak:
1. Play Store ya da App Store'dan "ntfy" uygulamasını kur, bildirimlerine izin ver.
2. Uygulamada + düğmesine bas, yukarıdaki kodu yaz, "Subscribe" de.
3. Denemek için: npm run phone -- test
Kodu kimseyle paylaşma; kodu bilen bildirimlerini okuyabilir.`, `Once, on the phone:
1. Install the "ntfy" app from the Play Store or App Store and allow its notifications.
2. Press + in the app, type the code above and press "Subscribe".
3. To try it: npm run phone -- test
Don't share the code; whoever knows it can read your notifications.`));

if (command === 'on') { show(await phone.change({ on: true })); how(); }
else if (command === 'status') show(phone.details());
else if (command === 'off') { await phone.change({ on: false }); console.log(msg('Kapatıldı; planlanmış hatırlatmalar geri alındı.', 'Turned off; planned reminders were taken back.')); }
else if (command === 'test') { const { problem } = await phone.test(); if (problem) fail(problems[problem]); console.log(msg('Deneme bildirimi gönderildi.', 'Test notification sent.')); }
else if (!['reminders', 'approvals', 'new-code'].includes(command)) fail(msg('Komutlar: on, off, status, test, reminders, approvals, new-code', 'Commands: on, off, status, test, reminders, approvals, new-code'));
else if (!phone.status().on) fail(problems.off);
else if (command === 'reminders') { const saved = value ? await phone.change({ reminders: value }) : null; if (!saved) fail(msg('En çok dört süre ver, en erken 2 gün: npm run phone -- reminders 1d,1h', 'Give at most four times, at most 2 days: npm run phone -- reminders 1d,1h')); show(saved); }
else if (command === 'approvals') { if (!['on', 'off'].includes(value)) fail('npm run phone -- approvals on|off'); show(await phone.change({ approvals: value === 'on' })); }
else { show(await phone.change({ on: true, renew: true })); how(); }
