// Notifications on the user's phone, through the free ntfy app (https://ntfy.sh): no account, the phone only needs the office's code.
// Reminders before a publish time are handed to ntfy up to three days ahead (its limit), so they come even when the computer is off;
// every change replaces them. Cards that wait for the user are sent while the office is open.
//   ~/.channel-office/phone.json              the code (one for all office folders). Whoever knows it can read the messages.
//   office.config.json  "phone": { "reminders": [1440, 60], "approvals": true }   this office sends
//   workspace/.office/phone.json              what was handed over, so only changes are sent
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readConfig } from './officeConfig.js';
import { secretsDir } from './youtube.js';

const server = 'https://ntfy.sh';
const MINUTE = 60_000;
/** ntfy keeps a message for three days at most; a little less, in case the clocks differ. */
const ahead = 3 * 1440 * MINUTE - 10 * MINUTE;
const waitForAnswer = 3 * MINUTE;
export const defaultReminders = [1440, 60];
const codeFile = () => path.join(secretsDir, 'phone.json');
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const writeJson = (file, value, options) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, options); };
const hash = (value, length = 24) => createHash('sha256').update(value).digest('hex').slice(0, length);

const text = {
  tr: {
    locale: 'tr-TR',
    left: (n) => (n === 0 ? 'şimdi paylaş' : n % 1440 === 0 ? `yayına ${n / 1440} gün` : n % 60 === 0 ? `yayına ${n / 60} saat` : `yayına ${n} dakika`),
    state: { idea: 'henüz fikir', production: 'üretimde', ready: 'hazır, yüklenmedi', uploaded: 'gizli', scheduled: 'zamanlandı' },
    kind: { shorts: 'Kısa', instagram: 'Instagram', tiktok: 'TikTok' },
    waiting: 'Onayını bekliyor', test: 'Bildirimler çalışıyor', testBody: 'Yayın hatırlatmaları ve onay kartları buraya gelecek.',
  },
  en: {
    locale: 'en-GB',
    left: (n) => (n === 0 ? 'post it now' : n % 1440 === 0 ? `out in ${n / 1440} ${n === 1440 ? 'day' : 'days'}` : n % 60 === 0 ? `out in ${n / 60} ${n === 60 ? 'hour' : 'hours'}` : `out in ${n} minutes`),
    state: { idea: 'still an idea', production: 'in production', ready: 'ready, not uploaded', uploaded: 'private', scheduled: 'scheduled' },
    kind: { shorts: 'Short', instagram: 'Instagram', tiktok: 'TikTok' },
    waiting: 'Waiting for you', test: 'Notifications work', testBody: 'Publish reminders and approval cards will come here.',
  },
};

/** "1d,1h" or [1440, 60] as minutes, longest first: at most four, none further ahead than ntfy keeps a message. */
export function parseReminders(value) {
  const list = (Array.isArray(value) ? value : String(value ?? '').split(',')).map((item) => {
    const match = /^(\d{1,4})\s*(m|h|d|dk|sa|g)?$/i.exec(String(item).trim());
    return match ? Number(match[1]) * ({ h: 60, sa: 60, d: 1440, g: 1440 }[match[2]?.toLowerCase()] ?? 1) : NaN;
  });
  if (!list.length || list.some((minutes) => !(minutes >= 5 && minutes <= 2880))) return null;
  const unique = [...new Set(list)].sort((a, b) => b - a);
  return unique.length <= 4 ? unique : null;
}

/** Letters and digits that are not mistaken for each other, because the code is typed on a phone. */
const newCode = () => `framecrew-${Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('')).join('-')}`;

/** Every reminder that ntfy can take now: what it says and when it comes. */
export function remindersFor(calendar, { reminders, language, now }) {
  const words = text[language] ?? text.en;
  const names = Object.fromEntries(calendar.channels.map((channel) => [channel.slug, channel.name]));
  return calendar.items.filter((item) => item.at && words.state[item.status]).flatMap((item) => {
    // The user posts these by hand, so the phone also rings at the time itself.
    const byHand = ['instagram', 'tiktok'].includes(item.kind) && !item.auto;
    return [...reminders, ...(byHand ? [0] : [])].map((minutes) => ({ minutes, sendAt: new Date(item.at).getTime() - minutes * MINUTE }))
      .filter(({ sendAt }) => sendAt > now + 30_000 && sendAt < now + ahead)
      .map(({ minutes, sendAt }) => ({
        key: `${item.id}|${minutes}`, sendAt,
        message: {
          title: `${names[item.channel] ?? item.channel}: ${words.left(minutes)}`,
          message: `${item.title}${words.kind[item.kind] ? ` [${words.kind[item.kind]}]` : ''}\n${new Intl.DateTimeFormat(words.locale, { day: 'numeric', month: 'long', weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(item.at))} · ${words.state[item.status]}`,
          tags: [item.status === 'scheduled' ? 'calendar' : 'warning'], priority: 4, delay: String(Math.floor(sendAt / 1000)),
          ...(item.studio ?? item.url ? { click: item.studio ?? item.url } : {}),
        },
      }));
  });
}

export function createPhone({ configFile, stateFile, calendar = () => ({ channels: [], items: [] }), fetchImpl = fetch, now = Date.now }) {
  const config = () => readConfig(configFile);
  const settings = () => { const saved = config().phone; return saved ? { reminders: parseReminders(saved.reminders) ?? defaultReminders, approvals: saved.approvals !== false } : null; };
  const language = () => (config().language === 'tr' ? 'tr' : 'en');
  const code = () => { const saved = readJson(codeFile())?.code; return typeof saved === 'string' && /^[-_A-Za-z0-9]{12,64}$/.test(saved) ? saved : null; };
  const readState = () => { const state = readJson(stateFile); return state?.office ? { sent: {}, asked: [], ...state } : { office: randomBytes(6).toString('hex'), sent: {}, asked: [] }; };
  const saveState = (state) => writeJson(stateFile, state);

  async function call(method, url, body) {
    const response = await fetchImpl(url, { method, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw Object.assign(new Error(`ntfy returned ${response.status}`), { status: response.status });
  }
  const send = (message) => call('POST', server, message);
  const problemOf = (error) => (!error.status ? 'offline' : error.status === 429 || error.status >= 500 ? 'busy' : 'failed');

  let running = null;
  /** Hands over what changed since the last time. Two callers at once share one run. */
  const sync = () => { running ??= write().finally(() => { running = null; }); return running; };
  async function write() {
    const state = readState();
    const chosen = settings();
    const topic = code();
    const time = now();
    const wanted = chosen && topic ? remindersFor(calendar(), { reminders: chosen.reminders, language: language(), now: time }) : [];
    // A new code: what the old one still holds is taken back first. Only a fingerprint of the code is kept here, never the code.
    if (state.code) { state.codeMark = hash(state.code, 16); delete state.code; } // written by 1.18.0
    const from = [topic, ...(readJson(codeFile())?.previous ?? [])].find((item) => item && hash(item, 16) === state.codeMark) ?? topic;
    const moved = from !== topic;
    const stays = new Set(moved ? [] : wanted.map((item) => item.key));
    const done = { sent: 0, removed: 0 };
    try {
      for (const [key, { sendAt }] of Object.entries(state.sent)) {
        if (stays.has(key)) continue;
        if (sendAt > time) { await call('DELETE', `${server}/${from}/${hash(`${state.office}|${key}`)}`); done.removed += 1; }
        delete state.sent[key];
      }
      state.codeMark = topic ? hash(topic, 16) : null;
      for (const { key, sendAt, message } of wanted) {
        const mark = hash(JSON.stringify(message), 16);
        if (state.sent[key]?.mark === mark) continue;
        await send({ topic, sequence_id: hash(`${state.office}|${key}`), ...message });
        state.sent[key] = { mark, sendAt };
        done.sent += 1;
      }
      state.problem = null;
    } catch (error) { state.problem = problemOf(error); }
    saveState({ ...state, asked: readState().asked });
    return { ...done, problem: state.problem };
  }

  /** A card that nobody has answered for three minutes: the user is probably not at the computer. */
  async function askForAnswers(jobs) {
    const chosen = settings();
    const topic = code();
    if (!chosen?.approvals || !topic) return 0;
    const words = text[language()];
    const known = readState().asked;
    const fresh = [];
    for (const { title, events, pending } of jobs) {
      for (const approval of pending) {
        const asked = events.findLast((event) => event.type === 'approval.requested' && event.approval.id === approval.id)?.at ?? 0;
        const age = now() - asked;
        if (known.includes(approval.id) || age < waitForAnswer || age > 60 * MINUTE) continue;
        try { await send({ topic, title: words.waiting, message: [approval.title, title].filter(Boolean).join('\n').slice(0, 500), tags: ['raised_hand'], priority: 4 }); fresh.push(approval.id); } catch { return fresh.length; }
      }
    }
    if (fresh.length) saveState({ ...readState(), asked: [...known, ...fresh].slice(-50) });
    return fresh.length;
  }

  /** A sentence of the office's own, such as "posted". Quietly nothing when the phone is off. */
  async function tell(title, message, link) {
    const topic = code();
    if (!settings() || !topic) return false;
    try { await send({ topic, title, message, tags: [link ? 'white_check_mark' : 'warning'], priority: 4, ...(link ? { click: link } : {}) }); return true; } catch { return false; }
  }

  /** For the calendar: no code in it. */
  const status = () => { const chosen = settings(); return chosen ? { on: true, ...chosen, problem: readJson(stateFile)?.problem ?? null } : { on: false }; };
  const details = () => ({ ...status(), code: settings() ? code() : null });

  /** Turns it on or off and changes what is sent. Returns null when the reminder times cannot be used. */
  async function change({ on, reminders, approvals, renew }) {
    const list = reminders === undefined ? undefined : parseReminders(reminders);
    if (list === null) return null;
    const saved = config();
    if (on === false) delete saved.phone;
    else if (on || saved.phone) {
      if (!code() || renew) writeJson(codeFile(), { code: newCode(), previous: [code(), ...(readJson(codeFile())?.previous ?? [])].filter(Boolean).slice(0, 3) }, { mode: 0o600 });
      saved.phone = { reminders: list ?? settings()?.reminders ?? defaultReminders, approvals: typeof approvals === 'boolean' ? approvals : settings()?.approvals ?? true };
    }
    writeJson(configFile, saved);
    if (running) await running;
    await sync();
    return details();
  }

  async function test() {
    const topic = code();
    if (!settings() || !topic) return { problem: 'off' };
    const words = text[language()];
    try { await send({ topic, title: `Framecrew: ${words.test}`, message: words.testBody, tags: ['bell'], priority: 4 }); return { problem: null }; } catch (error) { return { problem: problemOf(error) }; }
  }

  return { sync, askForAnswers, tell, status, details, change, test };
}
