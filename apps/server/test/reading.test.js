import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { models } from '../../../scripts/explainer.mjs';
import { neededSeconds, readPieces, tooShort } from '../../../scripts/readingTime.mjs';
import { shortWriting } from '../../render/quality.mjs';

const box = (text, more = {}) => ({ text, role: 'body', alpha: 1, x0: 100, x1: 600, y0: 100, y1: 150, ...more });
const film = (count, texts) => Array.from({ length: count }, (_, index) => ({ width: 1920, height: 1080, texts: texts(index) }));

test('a sentence that is gone too soon is found, the same sentence held longer is fine', () => {
  const text = 'Bread goes stale because its starch changes';
  const quick = readPieces(film(20, (index) => (index >= 5 && index < 10 ? [box(text)] : [])));
  assert.deepEqual(quick, [{ text, from: 1, to: 2, open: false }]);
  assert.equal(tooShort(quick).length, 1);
  assert.equal(tooShort(readPieces(film(30, () => [box(text)]))).length, 0);
  assert.ok(neededSeconds(text) > 3 && neededSeconds('Yes') === 1);
});

test('counters, typed text and moving labels are one piece; captions, faint and off-screen text are left out', () => {
  const counter = readPieces(film(15, (index) => [box(`${(index * 1234).toLocaleString('en-US')} km`)]));
  assert.equal(counter.length, 1);
  const typed = readPieces(film(20, (index) => [box('Water leaves'.slice(0, index + 1))]));
  assert.deepEqual(typed.map(({ text, from }) => [text, from]), [['Water leaves', 0]]);
  assert.equal(readPieces(film(15, (index) => [box('Paris', { x0: index * 10, x1: index * 10 + 90 })])).length, 1);
  assert.deepEqual(readPieces(film(5, () => [box('spoken words', { role: 'caption' }), box('ghost', { alpha: 0.3 }), box('outside', { x0: 2000, x1: 2300 })])), []);
});

test('the lines of a paragraph are read one after the other', () => {
  const lines = ['The first line of the text here', 'and the second line of the text', 'and then one more line of text'];
  const pieces = readPieces(film(15, () => lines.map((text, index) => box(text, { y0: 100 + index * 60, y1: 150 + index * 60 }))));
  assert.equal(pieces.length, 1);
  assert.equal(tooShort(pieces).length, 1);
});

test('the render check uses the length of the scene: writing after the cut is never seen', () => {
  const videoDir = mkdtempSync(path.join(os.tmpdir(), 'reading-'));
  try {
    mkdirSync(path.join(videoDir, 'explainer', 'map'), { recursive: true });
    const pieces = [{ text: 'Paris', from: 0.4, to: 6, open: true }, { text: 'Two days later', from: 5, to: 6, open: true }];
    writeFileSync(path.join(videoDir, 'explainer', 'map', 'reading.json'), JSON.stringify({ clip: '../../assets/02.mp4', aspect: '16:9', pieces }));
    const scenes = [{ id: 1, visual: 'assets/01.png' }, { id: 2, visual: 'assets/02.mp4' }];
    const found = shortWriting(videoDir, scenes, [{ start: 0, end: 5 }, { start: 5, end: 9 }]);
    assert.deepEqual(found.map(({ index, at, text, shown }) => [index, at, text, shown]), [[1, 10, 'Two days later', 0]]);
    assert.deepEqual(shortWriting(videoDir, scenes, [{ start: 0, end: 5 }, { start: 5, end: 13 }]), []);
  } finally { rmSync(videoDir, { recursive: true, force: true }); }
});

test('every ready model says what it is', () => {
  assert.deepEqual(models().map(({ id }) => id), ['car', 'cat', 'person', 'plane', 'robot']);
  for (const { about } of models()) assert.match(about, /^\S.+\d.* (m|tall|long)/);
});
