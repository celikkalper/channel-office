import test from 'node:test';
import assert from 'node:assert/strict';
import { checkWords, figures, paragraphs } from '../../../scripts/words.mjs';
import { SAMPLE_FPS, encodePng, isMetronome, measureFrames, readSceneTimes } from '../../render/quality.mjs';

const frame = (value) => new Uint8Array(64 * 36).fill(value);
const ids = (findings) => findings.map(({ level, id }) => `${level} ${id}`);

test('words check: copied sentences, missing sources, figures and worn-out phrases', () => {
  const findings = checkWords({
    script: '# Opening\n\nThe bridge fell on a cold morning in 1907.\n\nIt cost 1,200 lives [source needed]. Little did they know.\n',
    research: 'The bridge fell in 1907.',
    others: [{ name: 'old-video', script: 'The bridge fell on a cold morning in 1907.' }],
    scenes: [{ id: 1, prompt: 'A sign that says HELLO' }, { id: 2, prompt: 'A street, no text, no captions' }],
  });
  assert.deepEqual(ids(findings).sort(), ['FAIL copied', 'FAIL source', 'WARN figure', 'WARN prompt-writing', 'WARN worn-out']);
  assert.equal(findings.find(({ id }) => id === 'copied').line, 3);
});

test('words check: Turkish phrases with capitals, and no research file means no figure findings', () => {
  assert.deepEqual(ids(checkWords({ script: 'Nefes kesici bir gün. 1453 yılında oldu.' })), ['WARN worn-out']);
  assert.deepEqual(checkWords({ script: 'Köprü sabah açıldı. İlk araba saat onda geçti.' }), []);
});

test('figures are compared without their separators', () => {
  assert.deepEqual(figures('1,200 and 1.200 and 3,5').map(({ value }) => value), ['1200', '1200', '3.5']);
  assert.equal(paragraphs('# Title\n\n| a | b |\n\nText *one*\ngoes on.')[0].text, 'Text one goes on.');
});

test('picture: black, unmoving and flashing stretches are found, a moving picture is not', () => {
  const second = (value) => Array.from({ length: SAMPLE_FPS }, () => frame(value));
  const moving = Array.from({ length: SAMPLE_FPS * 6 }, (_, index) => frame(100 + index));
  assert.deepEqual({ ...measureFrames(moving), steps: 0 }, { black: [], still: [], flashAt: null, hookChange: 3, steps: 0 });
  assert.deepEqual(measureFrames([...moving, ...second(0), ...moving]).black, [{ start: 6, end: 7 }]);
  assert.equal(measureFrames([...second(90), ...second(90), ...second(90), ...second(90), ...second(90)]).still.length, 1);
  assert.equal(measureFrames(Array.from({ length: 24 }, (_, index) => frame(index % 2 ? 200 : 20))).flashAt, 0);
});

test('rhythm: scene times come from the captions, equal lengths are a metronome', () => {
  const times = readSceneTimes('1\n00:00:00,000 --> 00:00:03,500\nHello\n\n2\n00:00:03,500 --> 00:01:00,000\nThere\n');
  assert.deepEqual(times, [{ start: 0, end: 3.5 }, { start: 3.5, end: 60 }]);
  const row = (lengths) => { let at = 0; return lengths.map((length) => ({ start: at, end: (at += length) })); };
  assert.equal(isMetronome(row([5, 5, 5, 5, 5, 5])), true);
  assert.equal(isMetronome(row([3, 8, 5, 11, 4, 6])), false);
});

test('the contact sheet is a valid PNG', () => {
  const png = encodePng(Buffer.alloc(2 * 2 * 3, 255), 2, 2);
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 2);
});
