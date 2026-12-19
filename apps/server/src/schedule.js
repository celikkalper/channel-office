// Publish slots: the next free times of a channel's weekly rhythm, in the channel's own time zone.
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const DEFAULT_SCHEDULE = { days: ['tue', 'fri'], time: '18:00', timezone: 'UTC' };

export function normalizeSchedule(raw = {}) {
  const days = (Array.isArray(raw.days) ? raw.days : DEFAULT_SCHEDULE.days).map((day) => String(day).slice(0, 3).toLowerCase()).filter((day) => DAYS.includes(day));
  const time = /^\d{1,2}:\d{2}$/.test(String(raw.time)) ? String(raw.time) : DEFAULT_SCHEDULE.time;
  const timezone = typeof raw.timezone === 'string' && raw.timezone ? raw.timezone : DEFAULT_SCHEDULE.timezone;
  new Intl.DateTimeFormat('en', { timeZone: timezone }); // throws on an unknown zone
  return { days: days.length ? [...new Set(days)] : DEFAULT_SCHEDULE.days, time, timezone };
}

function offsetMs(instant, timezone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(instant)).map((part) => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(instant / 1000) * 1000;
}

/** The instant at which the wall clock in `timezone` reads year-month-day hour:minute. */
export function zonedInstant(year, month, day, hour, minute, timezone) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let instant = guess - offsetMs(guess, timezone);
  instant = guess - offsetMs(instant, timezone);
  return new Date(instant);
}

/**
 * The next `count` free slots after `from`. `taken` are Dates (or ISO strings) that other videos already use:
 * a slot within 12 hours of one is not free, so two videos never go out together.
 */
export function nextSlots(scheduleInput, { from = new Date(), count = 1, taken = [], minLeadMinutes = 60 } = {}) {
  const schedule = normalizeSchedule(scheduleInput);
  const [hour, minute] = schedule.time.split(':').map(Number);
  const busy = taken.map((value) => new Date(value).getTime()).filter(Number.isFinite);
  const earliest = from.getTime() + minLeadMinutes * 60_000;
  const slots = [];
  const startLocal = new Date(earliest + offsetMs(earliest, schedule.timezone));
  for (let offset = 0; slots.length < count && offset < 400; offset += 1) {
    const local = new Date(Date.UTC(startLocal.getUTCFullYear(), startLocal.getUTCMonth(), startLocal.getUTCDate() + offset));
    if (!schedule.days.includes(DAYS[local.getUTCDay()])) continue;
    const instant = zonedInstant(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate(), hour, minute, schedule.timezone);
    if (instant.getTime() < earliest) continue;
    if (busy.some((time) => Math.abs(time - instant.getTime()) < 12 * 3_600_000)) continue;
    busy.push(instant.getTime());
    slots.push(instant);
  }
  return { schedule, slots };
}
