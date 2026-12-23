import test from 'node:test';
import assert from 'node:assert/strict';
import { candidates, isNewer, readOptions, versionOf } from '../../../scripts/blender.mjs';
import { findCuts, mainColors, plainCaptions, slugOf } from '../../../scripts/reference.mjs';

test('blender: the newest installed version comes first on Windows, a path from the settings before it', () => {
  const list = (dir) => (dir.endsWith('Blender Foundation') && dir.startsWith('C:\\Program Files\\') ? ['Blender 4.2', 'Blender 4.10', 'notes'] : []);
  const found = candidates({ platform: 'win32', env: { PROGRAMFILES: 'C:\\Program Files' }, configured: 'D:\\b.exe', list });
  assert.equal(found[0], 'D:\\b.exe');
  assert.match(found[1], /Blender 4\.10\\blender\.exe$/);
  assert.equal(found.at(-1), 'blender');
  assert.equal(isNewer(versionOf('Blender 5.3.1'), [4, 2]), true);
});

test('blender: options give an even size for both formats, unknown values are refused', () => {
  const wide = readOptions([]);
  assert.deepEqual([wide.width, wide.height, wide.engine], [1920, 1080, 'eevee']);
  const tall = readOptions(['--aspect', '9:16', '--size', '540']);
  assert.deepEqual([tall.width, tall.height], [540, 960]);
  assert.equal(readOptions(['--engine', 'other']), null);
});

test('reference: hard cuts are found, a slow change is not a cut', () => {
  const frame = (value) => new Uint8Array(64).fill(value);
  const shots = [...Array(24).fill(frame(40)), ...Array(24).fill(frame(160)), ...Array(24).fill(frame(80))];
  assert.deepEqual(findCuts(shots, 12), [2, 4]);
  assert.deepEqual(findCuts(Array.from({ length: 48 }, (_, index) => frame(20 + index * 4)), 12), []);
});

test('reference: captions become plain text, colours are ordered, names are safe folders', () => {
  assert.equal(plainCaptions('WEBVTT\nKind: captions\n\n00:00.000 --> 00:01.000\nHello <c>there</c>\n\n00:01.000 --> 00:02.000\nHello there\nnext [Music]\n'), 'Hello there next');
  assert.deepEqual(mainColors([Buffer.from([255, 0, 0, 255, 0, 0, 0, 0, 255])], 2), ['#ff0000', '#0000ff']);
  assert.equal(slugOf('Işık & Ağaç: Bölüm 2'), 'isik-agac-bolum-2');
});
