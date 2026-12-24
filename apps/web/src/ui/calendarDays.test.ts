import { channelColours } from './channelColours';
import { describe, expect, it } from 'vitest';
import type { CalendarData, CalendarItem, CalendarNotice } from '../live/liveConnection';
import { dayKey, entriesByDay, groupNotices, monthDays } from './calendarDays';

const item = (channel: string, at: Date | null, short = false): CalendarItem => ({ id: `${channel}${at?.getTime()}`, channel, video: 'v', title: 'T', status: 'scheduled', at: at?.toISOString() ?? null, short, url: null, studio: null, cover: null, views: null, checkedAt: null });

describe('calendar', () => {
  it('shows whole weeks from Monday', () => {
    for (const [year, month] of [[2026, 11], [2027, 1], [2027, 7]] as const) {
      const days = monthDays(year, month);
      expect(days.length % 7).toBe(0);
      expect(days[0]!.getDay()).toBe(1);
      expect(days.filter((day) => day.getMonth() === month)).toHaveLength(new Date(year, month + 1, 0).getDate());
    }
    expect(monthDays(2027, 1)).toHaveLength(28); // February 2027 starts on a Monday
  });

  it('puts a late evening on the viewer\'s own day, in order, and hides what is switched off', () => {
    const data: CalendarData = {
      channels: [], attention: [], slots: [{ channel: 'b', at: new Date(2026, 11, 26, 19, 30).toISOString() }],
      items: [item('a', new Date(2026, 11, 26, 23, 45)), item('a', new Date(2026, 11, 26, 17, 0)), item('a', new Date(2026, 11, 26, 20, 0), true), item('a', null)],
    };
    const day = (hidden: string[], shorts: boolean) => (entriesByDay(data, new Set(hidden), new Set(shorts ? [] : ['shorts'])).get(dayKey(new Date(2026, 11, 26))) ?? []).map((entry) => new Date(entry.at).getHours());
    expect(day([], true)).toEqual([17, 19, 20, 23]);
    expect(day([], false)).toEqual([17, 19, 23]);
    expect(day(['a'], true)).toEqual([19]);
  });

  it('puts the nearest unfinished video first and says the same thing once for all channels', () => {
    const notices: CalendarNotice[] = [
      { kind: 'overdue', channel: 'a', at: '2026-12-01' }, { kind: 'soon', channel: 'a', at: '2026-12-27' }, { kind: 'soon', channel: 'b', at: '2026-12-26' },
      { kind: 'noRhythm', channel: 'a' }, { kind: 'unconfirmed', channel: 'a', count: 1 }, { kind: 'noRhythm', channel: 'b' }, { kind: 'noDate', channel: 'a' },
    ];
    const { urgent, groups } = groupNotices(notices);
    expect(urgent.map((notice) => `${notice.kind} ${notice.channel}`)).toEqual(['soon b', 'soon a', 'overdue a']);
    expect(groups.map((group) => [group.kind, group.notices.length])).toEqual([['unconfirmed', 1], ['noRhythm', 2]]);
  });

  it('gives a channel the same colour whatever order the list comes in', () => {
    const [bread, trains] = [{ slug: 'x', name: 'Bread' }, { slug: 'a', name: 'Trains' }];
    expect(channelColours([trains, bread])).toEqual(channelColours([bread, trains]));
    expect(channelColours([bread, trains]).x).not.toEqual(channelColours([bread, trains]).a);
  });
});
