import test from 'node:test';
import assert from 'node:assert/strict';
import { assignRoles, contrast, readColors } from '../../../scripts/palette.mjs';

test('a Color Hunt link holds its colours; plain colours work too, other links do not', () => {
  const colors = ['#222831', '#393e46', '#ffd369', '#eeeeee'];
  assert.deepEqual(readColors('https://colorhunt.co/palette/222831393e46ffd369eeeeee'), colors);
  assert.deepEqual(readColors('#222831, 393E46 #ffd369 #eeeeee'), colors);
  assert.deepEqual(readColors('https://colorhunt.co/palettes/dark'), []);
  assert.deepEqual(readColors('https://example.com/a/222831'), []);
});

test('roles: dark or light ground, the strongest colour is the accent', () => {
  const colors = readColors('222831393e46ffd369eeeeee'.match(/.{6}/g).join(' '));
  assert.deepEqual(assignRoles(colors), { bg: '#222831', ink: '#eeeeee', accent: '#ffd369', accent2: '#393e46', highlight: '#ffe7ad' });
  assert.equal(assignRoles(colors, { light: true }).bg, '#eeeeee');
  assert.equal(assignRoles(['#222831']), null);
});

test('roles: writing can be read even in a palette of pastel tones', () => {
  for (const light of [true, false]) {
    const roles = assignRoles(['#f7cfd8', '#f4f8d3', '#a6d6d6', '#8e7dbe'], { light });
    assert.ok(contrast(roles.bg, roles.ink) >= 7);
  }
});
