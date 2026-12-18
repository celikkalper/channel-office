// Usage: npm run banner -- <channel folder>
// Builds brand/banner.png (2560 x 1440) from brand/brand.json (+ optional brand/banner-art.png and brand/logo.png).
// The name, logo and tagline are always placed inside the central 1546 x 423 safe area that phones show,
// so the same file looks right on TV, desktop, tablet and mobile. Also writes brand/previews/{tv,desktop,tablet,mobile}.png.
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const channelDir = path.resolve(process.argv[2] ?? '');
const fail = (message) => { console.error(message); process.exit(1); };
const brandDir = path.join(channelDir, 'brand');
const metaFile = path.join(brandDir, 'brand.json');
if (!process.argv[2] || !existsSync(metaFile)) fail(`brand/brand.json not found: ${brandDir}`);
const meta = JSON.parse(readFileSync(metaFile, 'utf8'));
if (!meta.name) fail('brand/brand.json needs "name" (the channel name written on the banner).');

const colors = meta.colors ?? {};
const hex = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value ?? '') ? value : fallback);
const publicDir = path.join(here, 'public');
const jobDir = path.join(publicDir, 'banner-job');
rmSync(jobDir, { recursive: true, force: true });
mkdirSync(jobDir, { recursive: true });
const stage = (...names) => {
  const found = names.map((name) => path.join(brandDir, name)).find(existsSync);
  if (!found) return undefined;
  cpSync(found, path.join(jobDir, path.basename(found)));
  return `banner-job/${path.basename(found)}`;
};
const props = {
  name: String(meta.name), tagline: meta.tagline ? String(meta.tagline) : undefined,
  art: stage('banner-art.png', 'banner-art.jpg'), logo: stage('logo.png'),
  background: hex(colors.background, '#0f2027'), text: hex(colors.text, '#ffffff'), accent: hex(colors.accent, '#ffb703'),
};

const browserExecutable = process.env.REMOTION_BROWSER || null;
const serveUrl = await bundle({ entryPoint: path.join(here, 'src', 'index.ts'), publicDir });
const bannerFile = path.join(brandDir, 'banner.png');
const banner = await selectComposition({ serveUrl, id: 'ChannelBanner', inputProps: props, browserExecutable });
await renderStill({ composition: banner, serveUrl, output: bannerFile, inputProps: props, browserExecutable, imageFormat: 'png' });
console.log('brand/banner.png (2560 x 1440)');

// The finished banner goes in as a data URL: it did not exist yet when the pages were bundled.
const previewProps = { image: `data:image/png;base64,${readFileSync(bannerFile).toString('base64')}` };
mkdirSync(path.join(brandDir, 'previews'), { recursive: true });
for (const device of ['tv', 'desktop', 'tablet', 'mobile']) {
  const composition = await selectComposition({ serveUrl, id: `BannerPreview-${device}`, inputProps: previewProps, browserExecutable });
  await renderStill({ composition, serveUrl, output: path.join(brandDir, 'previews', `${device}.png`), inputProps: previewProps, browserExecutable, imageFormat: 'png' });
  console.log(`brand/previews/${device}.png (${composition.width} x ${composition.height})`);
}
rmSync(jobDir, { recursive: true, force: true });
