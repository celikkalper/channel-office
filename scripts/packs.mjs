// Template packs: ready-made Remotion components (title cards, charts, lower thirds, transitions...).
//   npm run packs -- list                      packs that are installed and components that are enabled
//   npm run packs -- add <pack>                download a pack and write its searchable index (rendercomp | rve | remocn)
//   npm run packs -- find <words> [pack]       search the indexes
//   npm run packs -- info <pack>/<id>          show a component's props
//   npm run packs -- use <pack>/<id> [--install]   enable a component so a scene's "template" can use it
//   npm run packs -- remove <pack>/<id>        disable it
//   npm run packs -- update <pack>             pull the newest version of a pack
// All three packs are MIT licensed; the licence files stay inside the downloaded folders.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const render = process.env.PACKS_RENDER_DIR ?? path.join(root, 'apps', 'render');
const packsDir = path.join(render, 'packs');
const indexDir = process.env.PACKS_INDEX_DIR ?? path.join(root, 'workspace', 'packs');
const enabledFile = path.join(packsDir, 'enabled.json');
const generatedFile = path.join(render, 'src', 'packs', 'registry.generated.ts');

export const SOURCES = {
  rendercomp: { url: 'https://github.com/RenderComp/free-remotion-templates.git', title: 'RenderComp Free (50 templates)' },
  rve: { url: 'https://github.com/reactvideoeditor/remotion-templates.git', title: 'React Video Editor Templates (81 templates)' },
  remocn: { url: 'https://github.com/remocn/remocn.git', title: 'Remocn (700+ components)' },
};

const fail = (text) => { console.error(text); process.exit(1); };
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const identifier = (text) => text.replace(/[^A-Za-z0-9]/g, '_');

// ---- reading the packs -------------------------------------------------------------------------------------------

/** Components of a pack as [{ id, title, category, description, file }], from its files and README. */
export function readPack(name, dir = path.join(packsDir, name)) {
  if (name === 'rendercomp') {
    const readme = readFileSync(path.join(dir, 'README.md'), 'utf8');
    const info = new Map();
    let category = '';
    for (const line of readme.split('\n')) {
      const heading = line.match(/^###\s+(.+?)\s*(\(\d+\))?\s*$/);
      if (heading) { category = heading[1]; continue; }
      const row = line.match(/\*\*(.+?)\*\*<br>([^|]+)\|\s*([^|]+?)\s*\|\s*`npm run render -- ([\w-]+)`/);
      if (row) info.set(row[4], { title: row[1], size: row[2].trim(), description: row[3], category });
    }
    const base = path.join(dir, 'src', 'components');
    return readdirSync(base, { withFileTypes: true }).filter((entry) => entry.isDirectory()).flatMap((entry) => {
      const file = readdirSync(path.join(base, entry.name)).find((name) => /^[A-Z].*\.tsx$/.test(name));
      if (!file) return [];
      const known = info.get(entry.name) ?? {};
      return [{ id: entry.name, title: known.title ?? entry.name, category: known.category ?? '', description: [known.description, known.size].filter(Boolean).join(' · '), file: path.join('src', 'components', entry.name, file) }];
    });
  }
  if (name === 'rve') {
    const readme = readFileSync(path.join(dir, 'README.md'), 'utf8');
    const info = new Map();
    let category = '';
    for (const line of readme.split('\n')) {
      const heading = line.match(/^###\s+(.+?)\s*(\(\d+\))?\s*$/);
      if (heading) { category = heading[1]; continue; }
      const row = line.match(/^\|\s*([^|]+?)\s*\|\s*`([\w-]+)\.tsx`\s*\|\s*([^|]*?)\s*\|/);
      if (row) info.set(row[2], { title: row[1], description: row[3], category });
    }
    return readdirSync(path.join(dir, 'templates')).filter((file) => file.endsWith('.tsx')).map((file) => {
      const id = file.replace(/\.tsx$/, '');
      const known = info.get(id) ?? {};
      return { id, title: known.title ?? id, category: known.category ?? '', description: known.description ?? '', file: path.join('templates', file) };
    });
  }
  if (name === 'remocn') {
    const registry = readJson(path.join(dir, 'registry', 'remocn', 'registry.json'), { items: [] });
    return registry.items.filter((item) => item.type === 'registry:component' && item.files?.some((file) => /^components\/remocn\/[^/]+(\/index)?\.tsx$/.test(file.target)))
      .filter((item) => remocnComponentName(path.join(dir, 'registry', 'remocn', item.files.find((file) => /^components\/remocn\/[^/]+(\/index)?\.tsx$/.test(file.target)).path), item.name))
      .map((item) => ({ id: item.name, title: item.title ?? item.name, category: 'remocn', description: item.description ?? '', file: path.join('registry', 'remocn', item.files.find((file) => /^components\/remocn\/[^/]+(\/index)?\.tsx$/.test(file.target)).path) }));
  }
  fail(msg(`Bilinmeyen paket: ${name} (rendercomp, rve, remocn)`, `Unknown pack: ${name} (rendercomp, rve, remocn)`));
}

function writeIndex(name) {
  const items = readPack(name);
  mkdirSync(indexDir, { recursive: true });
  const lines = [`# ${SOURCES[name].title}`, '', `Use one with: npm run packs -- use ${name}/<id>`, '', ...items.map((item) => `- \`${name}/${item.id}\` | ${item.title} | ${item.category} | ${item.description}`)];
  writeFileSync(path.join(indexDir, `${name}.md`), `${lines.join('\n')}\n`);
  return items.length;
}

// ---- enabling a component ----------------------------------------------------------------------------------------

function externalImports(files) {
  const found = new Set();
  for (const file of files) {
    for (const match of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      const spec = match[1];
      if (spec.startsWith('.') || spec.startsWith('@/')) continue;
      found.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
    }
  }
  return [...found];
}

function remocnItems() {
  const base = path.join(packsDir, 'remocn', 'registry');
  const items = new Map();
  for (const dir of ['remocn', 'remocn-ui', 'remocn-icons', 'remocn-templates']) {
    for (const item of readJson(path.join(base, dir, 'registry.json'), { items: [] }).items) items.set(item.name, { ...item, dir });
  }
  return items;
}

/** The component file of a Remocn item: either components/remocn/<id>/index.tsx or components/remocn/<id>.tsx. */
function remocnMain(item) {
  const file = item.files?.find((entry) => /^components\/remocn\/[^/]+(\/index)?\.tsx$/.test(entry.target));
  return file ? { source: path.join(packsDir, 'remocn', 'registry', item.dir, file.path), target: file.target, importPath: `../${file.target.replace(/\.tsx$/, '').replace(/\/index$/, '')}` } : null;
}

/** The scene component a Remocn item exports (a capitalised function or const), or null for transition effects and helpers. */
function remocnComponentName(sourceFile, id = '') {
  if (!existsSync(sourceFile)) return null;
  const source = readFileSync(sourceFile, 'utf8');
  // PascalCase only: ALL_CAPS constants (durations) and camelCase factories (transition effects) are not scene components.
  const names = [...source.matchAll(/export (function|const) ([A-Z]\w*)/g)].map((match) => ({ kind: match[1], name: match[2] })).filter((entry) => /[a-z]/.test(entry.name));
  const pascal = id.replace(/(^|-)(\w)/g, (_, __, letter) => letter.toUpperCase());
  return (names.find((entry) => entry.name === pascal) ?? names.find((entry) => entry.kind === 'function') ?? names[0])?.name ?? null;
}

/** Copies a Remocn component and the Remocn helpers it needs (frame rate, timeline...) into apps/render/src. */
function copyRemocn(id) {
  const base = path.join(packsDir, 'remocn', 'registry');
  const items = remocnItems();
  const copied = [];
  const visit = (name) => {
    const item = items.get(name);
    if (!item) fail(msg(`Remocn'da yok: ${name}`, `Not in Remocn: ${name}`));
    if (copied.some((entry) => entry.name === name)) return;
    copied.push(item);
    for (const dependency of item.registryDependencies ?? []) visit(dependency.replace(/^@remocn\//, ''));
  };
  visit(id);
  const written = [];
  for (const item of copied) {
    for (const file of item.files ?? []) {
      const target = path.join(render, 'src', file.target);
      mkdirSync(path.dirname(target), { recursive: true });
      cpSync(path.join(base, item.dir, file.path), target);
      written.push(target);
    }
    // config.ts is the website's customizer, not needed to render
  }
  return { written, packages: [...new Set(copied.flatMap((item) => item.dependencies ?? []))] };
}

function componentFiles(name, entry) {
  if (name === 'remocn') return null;
  return [path.join(packsDir, name, entry.file)];
}

function enable(spec, { install }) {
  const [name, id] = spec.split('/');
  if (!SOURCES[name] || !id) fail(msg('Biçim: <paket>/<bileşen>, örn. rendercomp/chapter-title', 'Use <pack>/<component>, e.g. rendercomp/chapter-title'));
  if (!existsSync(path.join(packsDir, name))) fail(msg(`Paket yok. Önce: npm run packs -- add ${name}`, `Pack not downloaded. Run: npm run packs -- add ${name}`));
  const entry = readPack(name).find((item) => item.id === id);
  if (!entry && name === 'remocn' && remocnItems().has(id)) {
    fail(msg(`${spec} bir sahne bileşeni değil (geçiş efekti ya da yardımcı). Başka bir tane seç.`, `${spec} is not a scene component (it is a transition effect or a helper). Pick another one.`));
  }
  if (!entry) fail(msg(`Bileşen bulunamadı: ${spec}. Aramak için: npm run packs -- find <kelime>`, `Component not found: ${spec}. Search with: npm run packs -- find <words>`));

  let packages;
  if (name === 'remocn') {
    const main = remocnMain(remocnItems().get(id) ?? { files: [] });
    if (!main || !remocnComponentName(main.source, id)) {
      fail(msg(`${spec} bir sahne bileşeni değil (geçiş efekti ya da yardımcı). Başka bir tane seç.`, `${spec} is not a scene component (it is a transition effect or a helper). Pick another one.`));
    }
    const copy = copyRemocn(id);
    packages = [...new Set([...externalImports(copy.written.filter((file) => /\.(tsx?|jsx?)$/.test(file))), ...copy.packages])];
  } else {
    packages = externalImports(componentFiles(name, entry));
  }
  const blocked = packages.filter((pkg) => pkg === 'next' || pkg.startsWith('next/'));
  if (blocked.length) fail(msg(`${spec} Next.js gerektiriyor (${blocked.join(', ')}); bu bileşen videoda kullanılamaz. Başka bir tane seç.`, `${spec} needs Next.js (${blocked.join(', ')}) and cannot be used in a video. Pick another one.`));
  const needed = packages.filter((pkg) => !['remotion', 'react', 'react-dom'].includes(pkg));
  const require = createRequire(path.join(render, 'package.json'));
  const missing = needed.filter((pkg) => { try { require.resolve(`${pkg}/package.json`); return false; } catch { try { require.resolve(pkg); return false; } catch { return true; } } });
  if (missing.length) {
    if (!install) fail(msg(`Eksik paketler: ${missing.join(', ')}\nKurmak için aynı komutu --install ile çalıştır.`, `Missing packages: ${missing.join(', ')}\nRun the same command with --install to add them.`));
    console.log(msg(`Kuruluyor: ${missing.join(', ')}`, `Installing: ${missing.join(', ')}`));
    execFileSync('npm', ['install', '--no-fund', '--no-audit', ...missing], { cwd: render, stdio: 'inherit', shell: process.platform === 'win32' });
  }
  const enabled = readJson(enabledFile, []);
  if (!enabled.includes(spec)) enabled.push(spec);
  mkdirSync(packsDir, { recursive: true });
  writeFileSync(enabledFile, `${JSON.stringify(enabled.sort(), null, 2)}\n`);
  regenerate();
  console.log(msg(`Açıldı: ${spec}. scenes.json'da: "template": { "id": "${spec}", "props": { ... }, "mode": "replace" }`, `Enabled: ${spec}. In scenes.json: "template": { "id": "${spec}", "props": { ... }, "mode": "replace" }`));
}

/** Writes src/packs/registry.generated.ts for every enabled component. An entry that cannot be built is dropped with a warning, so one bad entry never blocks the others. */
export function regenerate() {
  const enabled = readJson(enabledFile, []);
  const imports = [];
  const entries = [];
  const dropped = [];
  enabled.forEach((spec, index) => {
    const [name, id] = spec.split('/');
    try {
      const entry = SOURCES[name] && existsSync(path.join(packsDir, name)) ? readPack(name).find((item) => item.id === id) : null;
      if (!entry) throw new Error('not in the pack');
      const variable = `m${index}_${identifier(id)}`;
      if (name === 'remocn') {
        const main = remocnMain(remocnItems().get(id) ?? { files: [] });
        const component = main && remocnComponentName(main.source, id);
        if (!main || !component) throw new Error('not a scene component');
        if (!existsSync(path.join(render, 'src', main.target))) throw new Error('its files are not copied; run use again');
        imports.push(`import * as ${variable} from '${main.importPath}';`);
        entries.push(`  '${spec}': { component: (${variable} as any).${component} },`);
        return;
      }
      const file = path.join(packsDir, name, entry.file);
      const source = readFileSync(file, 'utf8');
      const target = `../../packs/${name}/${entry.file.replace(/\\/g, '/').replace(/\.tsx$/, '')}`;
      imports.push(`import * as ${variable} from '${target}';`);
      if (name === 'rendercomp') {
        const defaultsName = source.match(/export const (default\w+Props)\b/)?.[1];
        const component = defaultsName ? defaultsName.replace(/^default/, '').replace(/Props$/, '') : null;
        entries.push(`  '${spec}': { component: (${variable} as any).${component ?? 'default'} ?? (${variable} as any).default${defaultsName ? `, defaults: (${variable} as any).${defaultsName}` : ''}, durationInFrames: (${variable} as any).DURATION_FRAMES },`);
      } else {
        entries.push(`  '${spec}': { component: (${variable} as any).default },`);
      }
    } catch (error) {
      dropped.push(spec);
      console.warn(msg(`Atlandı: ${spec} (${error.message})`, `Skipped: ${spec} (${error.message})`));
    }
  });
  if (dropped.length) writeFileSync(enabledFile, `${JSON.stringify(enabled.filter((spec) => !dropped.includes(spec)), null, 2)}\n`);
  mkdirSync(path.dirname(generatedFile), { recursive: true });
  writeFileSync(generatedFile, `// Generated by scripts/packs.mjs. Do not edit.\n/* eslint-disable */\nimport type { PackEntry } from './registry';\n${imports.join('\n')}\n\nexport const generated: Record<string, PackEntry> = {\n${entries.join('\n')}\n};\n`);
}

// ---- commands ----------------------------------------------------------------------------------------------------

function info(spec) {
  const [name, id] = spec.split('/');
  const entry = readPack(name).find((item) => item.id === id);
  if (!entry) fail(msg(`Bulunamadı: ${spec}`, `Not found: ${spec}`));
  const source = readFileSync(path.join(packsDir, name, entry.file), 'utf8');
  console.log(`${spec}: ${entry.title}\n${entry.description}\n`);
  const props = source.match(/export (?:type|interface) \w*Props[^{=]*[={]?[\s\S]*?\n\}(;)?/);
  const defaults = source.match(/export const default\w+Props[\s\S]*?\n\};/);
  console.log(props ? props[0] : msg('Bu bileşen prop almıyor (metinler içinde sabit).', 'This component takes no props (its texts are fixed inside).'));
  if (defaults) console.log(`\n${defaults[0]}`);
}

function find(words, only) {
  if (!existsSync(indexDir)) fail(msg('Henüz paket yok: npm run packs -- add rendercomp', 'No pack yet: npm run packs -- add rendercomp'));
  const terms = words.map((word) => word.toLowerCase());
  let shown = 0;
  for (const file of readdirSync(indexDir).filter((name) => name.endsWith('.md') && (!only || name === `${only}.md`))) {
    for (const line of readFileSync(path.join(indexDir, file), 'utf8').split('\n')) {
      if (line.startsWith('- ') && terms.every((term) => line.toLowerCase().replace(/-/g, ' ').includes(term))) {
        console.log(line);
        if (++shown >= 40) return console.log(msg('... (40 sonuç; aramayı daralt)', '... (40 results; narrow the search)'));
      }
    }
  }
  if (!shown) console.log(msg('Sonuç yok.', 'No results.'));
}

function git(args, cwd) { execFileSync('git', args, { cwd, stdio: 'inherit' }); }

function main(argv) {
  const [command, ...rest] = argv;
  const flags = rest.filter((item) => item.startsWith('--'));
  const args = rest.filter((item) => !item.startsWith('--'));
  switch (command) {
    case 'add': {
      const name = args[0];
      if (!SOURCES[name]) fail(msg('Paketler: rendercomp, rve, remocn', 'Packs: rendercomp, rve, remocn'));
      if (!existsSync(path.join(packsDir, name))) {
        mkdirSync(packsDir, { recursive: true });
        git(['clone', '--depth', '1', SOURCES[name].url, path.join(packsDir, name)]);
      }
      console.log(msg(`${writeIndex(name)} bileşen dizinlendi: workspace/packs/${name}.md`, `${writeIndex(name)} components indexed: workspace/packs/${name}.md`));
      return;
    }
    case 'update': {
      const name = args[0];
      if (!existsSync(path.join(packsDir, name ?? ''))) fail(msg('Önce add ile indir.', 'Download it with add first.'));
      git(['pull', '--ff-only'], path.join(packsDir, name));
      console.log(msg(`${writeIndex(name)} bileşen dizinlendi.`, `${writeIndex(name)} components indexed.`));
      return;
    }
    case 'list': {
      const enabled = readJson(enabledFile, []);
      for (const name of Object.keys(SOURCES)) {
        const there = existsSync(path.join(packsDir, name));
        console.log(`${there ? '[x]' : '[ ]'} ${name} - ${SOURCES[name].title}`);
      }
      console.log(enabled.length ? `\n${msg('Açık bileşenler', 'Enabled components')}:\n${enabled.map((item) => `  ${item}`).join('\n')}` : `\n${msg('Açık bileşen yok.', 'No component enabled.')}`);
      return;
    }
    case 'find': return find(args.filter((word) => !SOURCES[word]), args.find((word) => SOURCES[word]));
    case 'info': return info(args[0] ?? '');
    case 'use': regenerate(); return enable(args[0] ?? '', { install: flags.includes('--install') });
    case 'remove': {
      const enabled = readJson(enabledFile, []).filter((item) => item !== args[0]);
      writeFileSync(enabledFile, `${JSON.stringify(enabled, null, 2)}\n`);
      regenerate();
      console.log(msg(`Kapatıldı: ${args[0]}`, `Disabled: ${args[0]}`));
      return;
    }
    default:
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 10).map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
