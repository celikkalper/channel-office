import { pick as L } from '../i18n/lang';
import type { CalendarData, CalendarItem, CalendarStatus, PhoneChange, PhoneDetails, PhoneStatus, VideoMark } from '../live/liveConnection';
import type { Channel, ChannelVideo } from '../live/liveJobs';

/** The channel the sample job runs in. */
export const sampleJobChannel = 'bread-lab';
const rhythm = (days: string[], time: string) => ({ days, time, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });

/** Made-up channels with dates around today, for the demo on the website. */
export function sampleCalendar(now = new Date()): CalendarData {
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).toISOString();
  const video = (channel: string, name: string, title: string, status: CalendarStatus, when: string | null, more: Partial<CalendarItem> = {}): CalendarItem =>
    ({ id: `${channel}/${name}`, channel, video: name, title, status, at: when, short: false, url: null, studio: null, cover: null, views: null, checkedAt: new Date(now.getTime() - 40 * 60_000).toISOString(), ...more });
  const soon = video('night-trains', 'sleeper', L('Yataklı vagon nasıl çalışır?', 'How does a sleeper car work?'), 'ready', at(2, 18));
  const items = [
    video('bread-lab', 'crust', L('Ekmek kabuğu neden çıtırdar?', 'Why does bread crust crackle?'), 'published', at(-9, 18), { views: 12400 }),
    video('old-maps', 'islands', L('Haritadaki hayalet adalar', 'The ghost islands on old maps'), 'published', at(-6, 17), { views: 8100 }),
    video('night-trains', 'return', L('Gece trenleri neden döndü?', 'Why did night trains come back?'), 'published', at(-5, 18), { views: 21300 }),
    video('bread-lab', 'salt', L('Tuzsuz ekmek neden kabarır?', 'Why does bread without salt rise?'), 'published', at(-2, 18), { views: 5200 }),
    video('old-maps', 'north', L('Kuzey neden hep yukarıda?', 'Why is north always up?'), 'scheduled', at(1, 17)),
    soon,
    video('bread-lab', 'fridge', L('Ekmeği buzdolabına koyma #Shorts', 'Keep bread out of the fridge #Shorts'), 'scheduled', at(3, 12), { short: true }),
    video('bread-lab', 'stale', L('Ekmek neden bayatlar?', 'Why does bread go stale?'), 'production', at(5, 18)),
    video('night-trains', 'gauge', L('Sınırda tekerlek değiştiren tren', 'The train that changes wheels at the border'), 'idea', at(9, 18), { tentative: true, video: null }),
    video('old-maps', 'sea', L('Deniz canavarları neden çizildi?', 'Why were sea monsters drawn?'), 'idea', at(8, 17), { tentative: true, video: null }),
    video('old-maps', 'globe', L('Küreler neden eğik durur? #Shorts', 'Why are globes tilted? #Shorts'), 'published', at(-3, 12), { short: true, views: 3400 }),
    video('bread-lab', 'instagram/fridge', L('Ekmeği buzdolabına koyma', 'Keep bread out of the fridge'), 'ready', at(3, 13), { short: true, kind: 'instagram' }),
    video('bread-lab', 'instagram/posts/keep', L('Ekmek nasıl saklanır?', 'How to keep bread'), 'scheduled', at(5, 19), { short: true, kind: 'instagram', format: 'carousel', auto: true }),
    video('bread-lab', 'tiktok/fridge', L('Ekmeği buzdolabına koyma', 'Keep bread out of the fridge'), 'ready', at(3, 14), { short: true, kind: 'tiktok' }),
    video('night-trains', 'supper', L('Restoran vagonunda bir akşam', 'An evening in the dining car'), 'uploaded', null),
    video('old-maps', 'ink', L('Eski haritalar neden solmadı?', 'Why did old maps not fade?'), 'ready', null),
  ];
  const free = { channel: 'bread-lab', at: at(12, 18) };
  return {
    channels: [
      { slug: 'bread-lab', name: 'Bread Lab', logo: null, connected: true, schedule: rhythm(['tue', 'fri'], '18:00') },
      { slug: 'night-trains', name: 'Night Trains', logo: null, connected: true, schedule: rhythm(['sat'], '18:00') },
      { slug: 'old-maps', name: 'Old Maps', logo: null, connected: true, schedule: null },
    ],
    items: items.map((item) => { const mark = sampleMarks.get(item.id); return mark ? { ...item, status: mark, marked: mark, tentative: false } : { ...item, seen: ['published', 'scheduled'].includes(item.status) }; }), slots: [free], phone: samplePhone,
    attention: [
      { kind: 'soon', channel: soon.channel, id: soon.id, title: soon.title, at: soon.at!, status: soon.status },
      { kind: 'emptySlot', ...free }, { kind: 'noRhythm', channel: 'old-maps' },
    ],
  };
}

const states: Partial<Record<CalendarStatus, ChannelVideo['status']>> = { idea: 'idea', production: 'production', ready: 'ready' };

export function sampleChannels(): Channel[] {
  const { channels, items } = sampleCalendar();
  return channels.map(({ slug, name, logo, connected }) => {
    const videos = items.filter((item) => item.channel === slug && item.video).map((item) => ({ slug: item.video!, title: item.title, status: states[item.status] ?? 'uploaded' }));
    return { slug, name, logo, connected, videoCount: videos.length, videos };
  });
}

const sampleMarks = new Map<string, VideoMark>();
let samplePhone: PhoneStatus = { on: false };
const phoneDetails = (): PhoneDetails => ({ ...samplePhone, code: 'framecrew-demo-only' });
// Kept in the page: the demo must not ask a server.
export const sampleSource = {
  phone: {
    load: () => Promise.resolve(phoneDetails()),
    change: ({ on, reminders, approvals }: PhoneChange) => { samplePhone = on === false ? { on: false } : { on: true, reminders: reminders ?? (samplePhone.on ? samplePhone.reminders : [1440, 60]), approvals: approvals ?? (samplePhone.on ? samplePhone.approvals : true), problem: null }; return Promise.resolve(phoneDetails()); },
    test: () => Promise.resolve({ problem: null }),
  },
  mark: (id: string, status: VideoMark | null) => { if (status) sampleMarks.set(id, status); else sampleMarks.delete(id); return Promise.resolve(sampleCalendar()); },
  load: () => Promise.resolve(sampleCalendar()), refresh: () => { const calendar = sampleCalendar(); return Promise.resolve({ results: calendar.channels.map(({ slug }) => ({ channel: slug, checked: calendar.items.filter((item) => item.channel === slug && ['published', 'scheduled'].includes(item.status)).length })), calendar }); } };
