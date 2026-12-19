import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTreatment, MOTIONS, CAPTION_STYLES } from '../../render/treatment.mjs';

const plan = { scenes: Array.from({ length: 12 }, (_, index) => ({ id: index + 1 })) };

test('the same video folder always gets the same look', () => {
  assert.deepEqual(resolveTreatment(plan, 'video-a'), resolveTreatment(plan, 'video-a'));
});

test('different videos get different looks', () => {
  const looks = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((name) => JSON.stringify(resolveTreatment(plan, `video-${name}`))));
  assert.ok(looks.size >= 5);
});

test('no scene repeats the previous scene motion or transition', () => {
  const { scenes } = resolveTreatment(plan, 'video-x');
  for (let index = 1; index < scenes.length; index += 1) {
    assert.notEqual(scenes[index].motion, scenes[index - 1].motion);
    if (index > 1) assert.notEqual(scenes[index].transition, scenes[index - 1].transition);
  }
  assert.equal(scenes[0].transition, 'cut');
});

test('values written in scenes.json win, and unknown values are ignored', () => {
  const result = resolveTreatment({ captionStyle: 'pill', grade: 'mono', scenes: [{ motion: 'pan-up' }, { motion: 'nonsense' }] }, 'v');
  assert.equal(result.captionStyle, 'pill');
  assert.equal(result.grade, 'mono');
  assert.equal(result.scenes[0].motion, 'pan-up');
  assert.ok(MOTIONS.includes(result.scenes[1].motion));
  assert.ok(CAPTION_STYLES.includes(result.captionStyle));
});

test('vertical videos get word-by-word captions, landscape videos never do by default', () => {
  assert.equal(resolveTreatment({ format: 'vertical', scenes: [{}] }, 'short-1').captionStyle, 'words');
  for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) assert.notEqual(resolveTreatment({ scenes: [{}] }, name).captionStyle, 'words');
});
