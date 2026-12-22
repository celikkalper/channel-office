import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { normalizeRenderProgress, resetRenderProgress } from '../src/renderProgress.js';

beforeEach(resetRenderProgress);

test('a frames update becomes an event with whole numbers', () => {
  const event = normalizeRenderProgress({ phase: 'frames', percent: 41.7, etaSeconds: 83.4, elapsedSeconds: 59.9, draft: true, video: 'my-video' });
  assert.deepEqual(event, { type: 'render.progress', phase: 'frames', percent: 42, draft: true, video: 'my-video', etaSeconds: 83, elapsedSeconds: 60 });
});

test('the same percent twice is only reported once', () => {
  assert.ok(normalizeRenderProgress({ phase: 'frames', percent: 10 }));
  assert.equal(normalizeRenderProgress({ phase: 'frames', percent: 10 }), null);
  assert.ok(normalizeRenderProgress({ phase: 'frames', percent: 11 }));
});

test('unknown phases and nonsense are ignored; the percent stays within 0-100', () => {
  assert.equal(normalizeRenderProgress({ phase: 'hack', percent: 5 }), null);
  assert.equal(normalizeRenderProgress(null), null);
  assert.equal(normalizeRenderProgress({ phase: 'frames', percent: 400 }).percent, 100);
  assert.equal(normalizeRenderProgress({ phase: 'frames', percent: -3 }).percent, 0);
});

test('done is always 100 percent and failed keeps where it stopped', () => {
  assert.equal(normalizeRenderProgress({ phase: 'done', percent: 3, elapsedSeconds: 12 }).percent, 100);
  assert.equal(normalizeRenderProgress({ phase: 'failed', percent: 57 }).percent, 57);
});
