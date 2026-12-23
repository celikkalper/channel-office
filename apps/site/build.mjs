// Builds framecrew.flagraph.com into apps/site/dist: the pages in English and Turkish, the live demo and the 3D office of the hero.
//   node apps/site/build.mjs [--pages]   (--pages: only the pages, for quick text changes)
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { content } from './content.mjs';
import { page } from './page.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '..', 'web');
const dist = path.join(here, 'dist');
const pagesOnly = process.argv.includes('--pages');

if (!pagesOnly) rmSync(dist, { recursive: true, force: true });
mkdirSync(path.join(dist, 'tr'), { recursive: true });
cpSync(path.join(here, 'public'), dist, { recursive: true });
writeFileSync(path.join(dist, 'index.html'), page('en', content.en));
writeFileSync(path.join(dist, 'tr', 'index.html'), page('tr', content.tr));
if (!pagesOnly) {
  for (const mode of ['demo', 'hero']) {
    const result = spawnSync(process.execPath, [path.join(web, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--config', 'vite.site.config.ts', '--mode', mode], { cwd: web, stdio: 'inherit' });
    if (result.status !== 0) process.exit(1);
  }
}
console.log(`Site: ${dist}`);
