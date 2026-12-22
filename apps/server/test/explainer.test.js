import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseIndex } from '../../../scripts/explainer.mjs';
import { choices } from '../src/officeConfig.js';

const sample = `# Style Index

## 01 · Product & App Showcases (产品揭幕与独立开发)

| # | Slug | Style (EN / 中文) | Demo Film | Best For | BGM | YouTube Benchmark |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| 01 | [\`macbook-3d-showcase\`](macbook-3d-showcase/STYLE.md) | **Titanium Laptop Reveal**<br>3D 笔记本实机揭幕 | *Titanium Laptop · Daylight Studio* | SaaS launches, Product Hunt videos | \`minimal_pad\` | - |

## 02 · Viral Shorts & Countdowns (爆款)

| 14 | [\`satire-punch-explainer\`](satire-punch-explainer/STYLE.md) | **Satire Punch Explainer**<br>高能 | *Why fixes break things* | Satirical explainers | \`editorial_pulse\` | @somechannel (350K) |
`;

test('the style index is read into styles with their category, without channel names', () => {
  const items = parseIndex(sample);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], { id: 'macbook-3d-showcase', title: 'Titanium Laptop Reveal', category: 'Product & App Showcases', demo: 'Titanium Laptop · Daylight Studio', bestFor: 'SaaS launches, Product Hunt videos', bgm: 'minimal_pad' });
  assert.equal(items[1].category, 'Viral Shorts & Countdowns');
  assert.ok(!JSON.stringify(items).includes('somechannel'));
});

test('canva is an allowed images provider', () => {
  assert.ok(choices.images.includes('canva'));
});
