import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'packs.mjs');

function fakeSetup() {
  const render = mkdtempSync(path.join(os.tmpdir(), 'packs-render-'));
  const index = mkdtempSync(path.join(os.tmpdir(), 'packs-index-'));
  writeFileSync(path.join(render, 'package.json'), '{"name":"x"}');
  const pack = path.join(render, 'packs', 'rendercomp');
  mkdirSync(path.join(pack, 'src', 'components', 'big-title'), { recursive: true });
  writeFileSync(path.join(pack, 'README.md'), '### Text & Titles (1)\n\n| Preview | Template | What it does | Render |\n|---|---|---|---|\n| <img> | **Big Title**<br>1920×1080 · 4s | A huge title slams in. | `npm run render -- big-title` |\n');
  writeFileSync(path.join(pack, 'src', 'components', 'big-title', 'BigTitle.tsx'), 'import React from "react";\nexport type BigTitleProps = { title: string };\nexport const defaultBigTitleProps: BigTitleProps = { title: "Hi" };\nexport const BigTitle = (props: BigTitleProps) => <div>{props.title}</div>;\nexport default BigTitle;\n');
  const next = path.join(render, 'packs', 'rve', 'templates');
  mkdirSync(next, { recursive: true });
  writeFileSync(path.join(render, 'packs', 'rve', 'README.md'), '### Text (1)\n| Template | File | Description |\n|---|---|---|\n| Needs Next | `uses-next.tsx` | x |\n');
  writeFileSync(path.join(next, 'uses-next.tsx'), 'import Image from "next/image";\nexport default function A() { return <Image src="a" alt="" />; }\n');
  return { render, index, env: { ...process.env, PACKS_RENDER_DIR: render, PACKS_INDEX_DIR: index } };
}
const run = (env, ...args) => execFileSync('node', [script, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

test('the pack index can be searched', () => {
  const { env, index } = fakeSetup();
  run(env, 'add', 'rendercomp'); // the pack is already in place, so this only writes the index
  assert.match(readFileSync(path.join(index, 'rendercomp.md'), 'utf8'), /rendercomp\/big-title.*A huge title slams in/);
  assert.match(run(env, 'find', 'huge', 'title'), /big-title/);
});

test('using a component writes the registry with its defaults', () => {
  const { env, render } = fakeSetup();
  run(env, 'use', 'rendercomp/big-title');
  const generated = readFileSync(path.join(render, 'src', 'packs', 'registry.generated.ts'), 'utf8');
  assert.match(generated, /'rendercomp\/big-title'/);
  assert.match(generated, /defaultBigTitleProps/);
  assert.match(generated, /\.BigTitle/);
  run(env, 'remove', 'rendercomp/big-title');
  assert.doesNotMatch(readFileSync(path.join(render, 'src', 'packs', 'registry.generated.ts'), 'utf8'), /big-title/);
});

test('a component that needs Next.js is refused', () => {
  const { env } = fakeSetup();
  assert.throws(() => run(env, 'use', 'rve/uses-next'), (error) => /Next\.js/.test(error.stderr));
});

function fakeRemocn() {
  const render = mkdtempSync(path.join(os.tmpdir(), 'packs-remocn-'));
  const index = mkdtempSync(path.join(os.tmpdir(), 'packs-index-'));
  writeFileSync(path.join(render, 'package.json'), '{"name":"x"}');
  const registry = path.join(render, 'packs', 'remocn', 'registry', 'remocn');
  const add = (dir, file, code) => { mkdirSync(path.join(registry, dir), { recursive: true }); writeFileSync(path.join(registry, dir, file), code); };
  add('folder-comp', 'index.tsx', 'export function FolderComp() { return null; }\n');
  add('flat-comp', 'index.tsx', 'export const FLAT_COMP_DURATION = 30;\nexport const RGBFlat = () => null;\n');
  add('swirl-fade', 'index.tsx', 'export function swirlFade() { return {}; }\n');
  const item = (name, target) => ({ name, type: 'registry:component', title: name, description: `${name} desc`, files: [{ path: `${name === 'folder-comp' ? 'folder-comp' : name}/index.tsx`, type: 'registry:component', target }] });
  writeFileSync(path.join(registry, 'registry.json'), JSON.stringify({ items: [
    item('folder-comp', 'components/remocn/folder-comp/index.tsx'),
    item('flat-comp', 'components/remocn/flat-comp.tsx'),
    item('swirl-fade', 'components/remocn/swirl-fade.tsx'),
  ] }));
  return { render, index, env: { ...process.env, PACKS_RENDER_DIR: render, PACKS_INDEX_DIR: index } };
}

test('Remocn components with a flat file layout are enabled and use the right export', () => {
  const { env, render } = fakeRemocn();
  run(env, 'use', 'remocn/flat-comp');
  run(env, 'use', 'remocn/folder-comp');
  const generated = readFileSync(path.join(render, 'src', 'packs', 'registry.generated.ts'), 'utf8');
  assert.match(generated, /from '\.\.\/components\/remocn\/flat-comp'/);
  assert.match(generated, /flat_comp as any\)\.RGBFlat/); // not the ALL_CAPS constant
  assert.match(generated, /from '\.\.\/components\/remocn\/folder-comp'/);
});

test('a Remocn transition effect is refused and does not break later commands', () => {
  const { env, render } = fakeRemocn();
  assert.throws(() => run(env, 'use', 'remocn/swirl-fade'), (error) => /sahne bileşeni değil|not a scene component/.test(error.stderr));
  run(env, 'use', 'remocn/folder-comp');
  assert.match(readFileSync(path.join(render, 'src', 'packs', 'registry.generated.ts'), 'utf8'), /folder-comp/);
});

test('an enabled entry whose files are gone is skipped, not fatal', () => {
  const { env, render } = fakeRemocn();
  run(env, 'use', 'remocn/folder-comp');
  writeFileSync(path.join(render, 'packs', 'enabled.json'), '["remocn/folder-comp","remocn/gone"]');
  run(env, 'use', 'remocn/flat-comp');
  assert.deepEqual(JSON.parse(readFileSync(path.join(render, 'packs', 'enabled.json'), 'utf8')), ['remocn/flat-comp', 'remocn/folder-comp']);
});
