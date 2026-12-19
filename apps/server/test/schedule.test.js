import test from 'node:test';
import assert from 'node:assert/strict';
import { nextSlots, zonedInstant } from '../src/schedule.js';
import { videoResource } from '../src/youtube.js';

test('a wall-clock time in a zone becomes the right instant', () => {
  assert.equal(zonedInstant(2026, 12, 22, 18, 0, 'Europe/Istanbul').toISOString(), '2026-12-22T15:00:00.000Z');
  assert.equal(zonedInstant(2026, 7, 1, 9, 30, 'America/New_York').toISOString(), '2026-07-01T13:30:00.000Z');
});

test('slots follow the weekly rhythm in the channel time zone', () => {
  const { slots } = nextSlots({ days: ['tue', 'fri'], time: '18:00', timezone: 'Europe/Istanbul' }, { from: new Date('2026-12-19T10:19:00Z'), count: 3 });
  assert.deepEqual(slots.map((slot) => slot.toISOString()), ['2026-12-22T15:00:00.000Z', '2026-12-25T15:00:00.000Z', '2026-12-29T15:00:00.000Z']);
});

test('a slot another video already uses is skipped', () => {
  const { slots } = nextSlots({ days: ['tue', 'fri'], time: '18:00', timezone: 'Europe/Istanbul' }, { from: new Date('2026-12-19T10:19:00Z'), count: 1, taken: ['2026-12-22T15:00:00Z'] });
  assert.equal(slots[0].toISOString(), '2026-12-25T15:00:00.000Z');
});

test('a slot that is too soon is skipped', () => {
  const { slots } = nextSlots({ days: ['sat'], time: '18:00', timezone: 'UTC' }, { from: new Date('2026-12-19T17:30:00Z') });
  assert.equal(slots[0].toISOString(), '2026-12-26T18:00:00.000Z');
});

test('upload refuses a publish time in the past', () => {
  assert.throws(() => videoResource({ title: 'x', publishAt: '2020-01-01T10:00:00Z' }), /future/);
  assert.throws(() => videoResource({ title: 'x', publishAt: 'nonsense' }), /valid date/);
});
