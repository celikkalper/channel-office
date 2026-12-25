import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apartScript, startApart } from '../../../scripts/startApart.mjs';

test('on Windows the office is started by Windows itself, with quotes and spaces kept', () => {
  const folder = "C:\\Users\\a b\\O'Neil & co";
  const calls = [];
  const run = (...args) => { calls.push(args); return { status: 0 }; };
  assert.equal(startApart(`${folder}\\scripts\\dev.mjs`, folder, { platform: 'win32', env: {}, run }), true);
  const text = Buffer.from(calls[0][1].at(-1), 'base64').toString('utf16le');
  assert.equal(text, apartScript(process.execPath, `${folder}\\scripts\\dev.mjs`, folder));
  assert.ok(text.includes(`"C:\\Users\\a b\\O''Neil & co\\scripts\\dev.mjs" --log'`));
});

test('elsewhere, with settings of its own, or when Windows refuses, the ordinary way is used', () => {
  const never = () => { throw new Error('not here'); };
  assert.equal(startApart('x', 'y', { platform: 'linux', env: {}, run: never }), false);
  assert.equal(startApart('x', 'y', { platform: 'win32', env: { OFFICE_PORT: '6000' }, run: never }), false);
  assert.equal(startApart('x', 'y', { platform: 'win32', env: {}, run: () => ({ status: null }) }), false);
});
