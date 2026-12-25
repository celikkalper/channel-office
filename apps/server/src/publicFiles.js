// Gives a few finished pictures a web address for a minute, because Instagram only takes pictures that it can fetch itself.
// The files stay on this computer: a small server shows exactly these files under a name nobody can guess, and Cloudflare's
// free quick tunnel (cloudflared, no account) makes it reachable until they are fetched. Turned on once with `npm run instagram -- pictures on`.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, createReadStream, existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { projectRoot } from './config.js';

const tools = path.join(projectRoot, 'workspace', 'tools');
export const tunnelProgram = path.join(tools, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
export const picturesOn = () => existsSync(process.env.OFFICE_TUNNEL || tunnelProgram);
const releases = 'https://api.github.com/repos/cloudflare/cloudflared/releases/latest';

/** Downloads Cloudflare's program from its GitHub releases and compares it with the checksum published there. */
export async function installTunnel(fetchImpl = fetch) {
  const arch = process.arch === 'arm64' ? 'arm64' : 'amd64';
  // Cloudflare has no Windows build for ARM; Windows runs the ordinary one.
  const name = process.platform === 'win32' ? 'cloudflared-windows-amd64.exe' : process.platform === 'darwin' ? `cloudflared-darwin-${arch}.tgz` : `cloudflared-linux-${arch}`;
  const release = await fetchImpl(releases, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'framecrew' }, signal: AbortSignal.timeout(30_000) }).then((response) => { if (!response.ok) throw new Error(`GitHub ${response.status}`); return response.json(); });
  const asset = release.assets?.find((item) => item.name === name);
  const wanted = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? '')?.[1];
  if (!asset || !wanted) throw new Error(`${name}: no file with a checksum`);
  const data = Buffer.from(await fetchImpl(asset.browser_download_url, { signal: AbortSignal.timeout(300_000) }).then((response) => { if (!response.ok) throw new Error(`GitHub ${response.status}`); return response.arrayBuffer(); }));
  if (createHash('sha256').update(data).digest('hex') !== wanted) throw new Error(`${name}: the checksum does not match`);
  mkdirSync(tools, { recursive: true });
  const part = `${tunnelProgram}.part`;
  writeFileSync(part, data);
  if (name.endsWith('.tgz')) {
    await new Promise((resolve, reject) => { spawn('tar', ['-xzf', part, '-C', tools]).on('error', reject).on('exit', (code) => (code ? reject(new Error('tar failed')) : resolve())); });
    rmSync(part);
  } else renameSync(part, tunnelProgram);
  chmodSync(tunnelProgram, 0o755);
  return release.tag_name;
}

/** Asks Cloudflare's public name service, because this computer would remember a "does not exist" for minutes if it asked too early. */
const known = (host, fetchImpl) => fetchImpl(`https://cloudflare-dns.com/dns-query?name=${host}&type=A`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(10_000) })
  .then((response) => response.json()).then((value) => Boolean(value.Answer?.length)).catch(() => null);

/** { urls, close }: the web addresses of the files, reachable until close(). */
export async function openFiles(files, { fetchImpl = fetch, program = process.env.OFFICE_TUNNEL || tunnelProgram, seconds = 60 } = {}) {
  if (!existsSync(program)) throw Object.assign(new Error('pictures are not turned on'), { reason: 'picturesOff' });
  const key = randomBytes(18).toString('base64url');
  const names = new Map(files.map((file, at) => [`/${key}/${at + 1}.jpg`, file]));
  const server = createServer((request, response) => {
    // Meta's fetcher asks for the rules first; without an answer it may refuse to read.
    if (request.url === '/robots.txt') { response.writeHead(200, { 'content-type': 'text/plain' }).end('User-agent: *\nAllow: /\n'); return; }
    const file = ['GET', 'HEAD'].includes(request.method) ? names.get(request.url.split('?')[0]) : null;
    if (!file) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': statSync(file).size, 'cache-control': 'no-store' });
    if (request.method === 'HEAD') response.end(); else createReadStream(file).pipe(response);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  // Quick tunnels do not start beside a settings file of the user's own tunnels, so an empty one is named.
  const settings = path.join(tools, 'cloudflared-empty.yml');
  mkdirSync(tools, { recursive: true });
  writeFileSync(settings, '');
  const child = spawn(program, ['tunnel', '--config', settings, '--no-autoupdate', '--url', `http://127.0.0.1:${server.address().port}`], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const close = async () => { child.kill(); server.closeAllConnections(); await new Promise((resolve) => { server.close(resolve); }); };
  const stop = () => child.kill();
  process.once('exit', stop);
  try {
    const base = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('the tunnel gave no address')), seconds * 1000);
      let text = '';
      let found = null;
      const read = (chunk) => {
        text = (text + chunk).slice(-20_000);
        found ??= /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(text)?.[0] ?? null;
        if (found && text.includes('Registered tunnel connection')) { clearTimeout(timer); resolve(found); }
      };
      child.stdout.on('data', read); child.stderr.on('data', read);
      child.on('error', (error) => { clearTimeout(timer); reject(error); });
      child.on('exit', () => { clearTimeout(timer); reject(new Error('the tunnel stopped')); });
    });
    const urls = [...names.keys()].map((name) => base + name);
    // The address needs a few seconds until the world knows it.
    const until = Date.now() + seconds * 1000;
    for (;;) {
      await new Promise((resolve) => { setTimeout(resolve, 2000); });
      if (Date.now() < until && await known(new URL(base).hostname, fetchImpl) === false) continue;
      const seen = await fetchImpl(urls[0], { method: 'HEAD', signal: AbortSignal.timeout(10_000) }).then((response) => response.ok).catch(() => false);
      if (seen) break;
      if (Date.now() > until) throw new Error('the pictures could not be reached from the internet');
    }
    return { urls, close: async () => { process.off('exit', stop); await close(); } };
  } catch (error) { process.off('exit', stop); await close(); throw Object.assign(error, { reason: 'address', again: true }); }
}
