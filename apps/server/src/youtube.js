import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * YouTube uploads with the user's own Google Cloud OAuth client (a "Desktop app" client).
 * Secrets stay outside the project: ~/.channel-office/google-client.json and youtube-token.json (old single connection)
 * and tokens/<channel folder>.json (one connection per channel).
 */
export const secretsDir = process.env.CHANNEL_OFFICE_SECRETS || path.join(os.homedir(), '.channel-office');
const clientFile = () => path.join(secretsDir, 'google-client.json');
const legacyTokenFile = () => path.join(secretsDir, 'youtube-token.json');
const tokensDir = () => path.join(secretsDir, 'tokens');

/** One connection per channel folder; the folder name (slug) is the key. Only safe file-name characters are allowed. */
export function connectionSlug(value) {
  const slug = String(value ?? '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(slug)) throw new Error('Invalid channel name for a YouTube connection');
  return slug;
}
export const tokenFileFor = (slug) => path.join(tokensDir(), `${connectionSlug(slug)}.json`);
const tokenFile = (slug) => (slug ? tokenFileFor(slug) : legacyTokenFile());
const scopes = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.force-ssl'];
const chunkSize = 8 * 1024 * 1024;

export function readClient(file = clientFile()) {
  if (!existsSync(file)) return null;
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const client = data.installed ?? data.web ?? data;
  if (!client.client_id || !client.client_secret) throw new Error('google-client.json has no client_id / client_secret');
  return { id: client.client_id, secret: client.client_secret };
}

const saveToken = (token, slug) => {
  mkdirSync(slug ? tokensDir() : secretsDir, { recursive: true });
  writeFileSync(tokenFile(slug), JSON.stringify(token, null, 2), { mode: 0o600 });
};

/** Keeps the connected channel's id and title next to its token, so a later run can check it is the right channel. */
export function rememberChannel(slug, channel) {
  const file = tokenFile(slug);
  const token = JSON.parse(readFileSync(file, 'utf8'));
  saveToken({ ...token, channel: { id: channel.id, title: channel.title }, connectedAt: new Date().toISOString() }, slug);
}

/** Copies the old single connection to a channel (for users who connected before there was one connection per channel). */
export function adoptLegacyConnection(slug) {
  if (!existsSync(legacyTokenFile())) throw new Error('There is no earlier YouTube connection to reuse');
  saveToken(JSON.parse(readFileSync(legacyTokenFile(), 'utf8')), slug);
}

export const hasLegacyConnection = () => existsSync(legacyTokenFile());

/** Every channel that has its own connection: [{ slug, channelId, title, connectedAt }]. No secrets. */
export function listConnections() {
  if (!existsSync(tokensDir())) return [];
  return readdirSync(tokensDir()).filter((name) => name.endsWith('.json')).sort().map((name) => {
    const token = JSON.parse(readFileSync(path.join(tokensDir(), name), 'utf8'));
    return { slug: name.slice(0, -5), channelId: token.channel?.id ?? null, title: token.channel?.title ?? null, connectedAt: token.connectedAt ?? null };
  });
}

/** Opens Google's consent page in the browser and waits for the redirect on a local port. */
export async function authorize({ open, log = console.log, fetchImpl = fetch, slug = null }) {
  const client = readClient();
  if (!client) throw new Error(`Missing ${clientFile()}`);
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const state = randomBytes(16).toString('hex');
  const { code, redirectUri } = await new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const url = new URL(request.url, 'http://127.0.0.1');
      if (url.pathname !== '/callback') { response.writeHead(404).end(); return; }
      const ok = url.searchParams.get('state') === state && url.searchParams.get('code');
      response.writeHead(ok ? 200 : 400, { 'content-type': 'text/html; charset=utf-8' })
        .end(ok ? '<p>Channel Office: YouTube connected. You can close this tab.</p>' : '<p>Channel Office: authorization failed.</p>');
      server.close();
      if (ok) resolve({ code: url.searchParams.get('code'), redirectUri });
      else reject(new Error(url.searchParams.get('error') ?? 'Authorization failed'));
    });
    let redirectUri = '';
    server.listen(0, '127.0.0.1', () => {
      redirectUri = `http://127.0.0.1:${server.address().port}/callback`;
      const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      auth.search = new URLSearchParams({
        client_id: client.id, redirect_uri: redirectUri, response_type: 'code', scope: scopes.join(' '),
        access_type: 'offline', prompt: 'consent', state, code_challenge: challenge, code_challenge_method: 'S256',
      }).toString();
      log(auth.toString());
      open?.(auth.toString());
    });
    setTimeout(() => { server.close(); reject(new Error('Timed out waiting for Google')); }, 10 * 60 * 1000).unref();
  });
  const token = await exchange({ code, code_verifier: verifier, redirect_uri: redirectUri, grant_type: 'authorization_code' }, client, fetchImpl);
  saveToken(token, slug);
  return token;
}

async function exchange(params, client, fetchImpl) {
  const response = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: client.id, client_secret: client.secret }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error_description ?? data.error ?? `Token request failed: ${response.status}`);
  return { ...data, expires_at: Date.now() + (data.expires_in ?? 3600) * 1000 };
}

export async function accessToken({ fetchImpl = fetch, slug = null } = {}) {
  const where = slug ? ` "workspace/channels/${slug}"` : '';
  if (!existsSync(tokenFile(slug))) throw new Error(`YouTube is not connected for this channel yet. Run: npm run youtube -- connect${where}`);
  const token = JSON.parse(readFileSync(tokenFile(slug), 'utf8'));
  if (token.access_token && token.expires_at > Date.now() + 60_000) return token.access_token;
  if (!token.refresh_token) throw new Error(`The YouTube connection expired. Run: npm run youtube -- connect${where}`);
  const fresh = await exchange({ refresh_token: token.refresh_token, grant_type: 'refresh_token' }, readClient(), fetchImpl);
  saveToken({ ...token, ...fresh }, slug);
  return fresh.access_token;
}

/** Builds the video resource from publish.json, keeping only fields the API accepts. */
export function videoResource(meta) {
  const privacy = ['private', 'unlisted', 'public'].includes(meta.privacy) ? meta.privacy : 'private';
  const tags = Array.isArray(meta.tags) ? meta.tags.map(String).map((tag) => tag.trim()).filter(Boolean) : [];
  // YouTube allows about 500 characters of tags in total.
  const kept = [];
  for (const tag of tags) if ([...kept, tag].join(',').length <= 480) kept.push(tag);
  const title = String(meta.title ?? '').trim().slice(0, 100);
  if (!title) throw new Error('publish.json needs a title');
  if (meta.publishAt) {
    const when = new Date(meta.publishAt).getTime();
    if (!Number.isFinite(when)) throw new Error('publish.json: publishAt is not a valid date');
    if (when < Date.now() + 10 * 60_000) throw new Error('publish.json: publishAt must be at least 10 minutes in the future; run "npm run schedule -- set" again');
  }
  return {
    snippet: {
      title,
      description: String(meta.description ?? '').slice(0, 5000),
      tags: kept,
      categoryId: String(meta.categoryId ?? '27'),
      ...(meta.language ? { defaultLanguage: meta.language, defaultAudioLanguage: meta.language } : {}),
    },
    status: {
      privacyStatus: meta.publishAt ? 'private' : privacy,
      ...(meta.publishAt ? { publishAt: new Date(meta.publishAt).toISOString() } : {}),
      selfDeclaredMadeForKids: meta.madeForKids === true,
      containsSyntheticMedia: meta.containsSyntheticMedia !== false,
      embeddable: true,
    },
  };
}

async function api(url, init, token, fetchImpl) {
  const response = await fetchImpl(url, { ...init, headers: { authorization: `Bearer ${token}`, ...(init?.headers ?? {}) } });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const error = new Error(data.error?.message ?? `YouTube returned ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response;
}

/** Resumable upload in 8 MB pieces; a failed piece is retried a few times. */
export async function uploadVideo({ file, resource, token, fetchImpl = fetch, onProgress = () => {} }) {
  const size = statSync(file).size;
  const start = await api('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'video/*', 'x-upload-content-length': String(size) },
    body: JSON.stringify(resource),
  }, token, fetchImpl);
  const session = start.headers.get('location');
  if (!session) throw new Error('YouTube did not return an upload address');
  const handle = openSync(file, 'r');
  try {
    let offset = 0;
    while (offset < size) {
      const length = Math.min(chunkSize, size - offset);
      const buffer = Buffer.alloc(length);
      readSync(handle, buffer, 0, length, offset);
      let response;
      for (let attempt = 1; ; attempt += 1) {
        response = await fetchImpl(session, {
          method: 'PUT',
          headers: { authorization: `Bearer ${token}`, 'content-length': String(length), 'content-range': `bytes ${offset}-${offset + length - 1}/${size}` },
          body: buffer,
        }).catch((error) => ({ ok: false, status: 0, error }));
        if (response.status !== 0 && response.status < 500) break;
        if (attempt >= 4) throw new Error('Upload kept failing; try again later');
        await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
      }
      if (response.status === 308) {
        const range = response.headers.get('range');
        offset = range ? Number(range.split('-')[1]) + 1 : offset + length;
        onProgress(offset / size);
        continue;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error?.message ?? `Upload failed: ${response.status}`);
      }
      onProgress(1);
      return response.json();
    }
    throw new Error('Upload ended without a video id');
  } finally {
    closeSync(handle);
  }
}

export async function setThumbnail({ videoId, file, token, fetchImpl = fetch }) {
  const type = /\.png$/i.test(file) ? 'image/png' : 'image/jpeg';
  await api(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`, {
    method: 'POST', headers: { 'content-type': type }, body: readFileSync(file),
  }, token, fetchImpl);
}

export async function addCaptions({ videoId, file, language, name, token, fetchImpl = fetch }) {
  const boundary = `co${randomBytes(8).toString('hex')}`;
  const metadata = JSON.stringify({ snippet: { videoId, language, name, isDraft: false } });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\ncontent-type: application/octet-stream\r\n\r\n`),
    readFileSync(file),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  await api('https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet', {
    method: 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body,
  }, token, fetchImpl);
}

export async function whoAmI({ token, fetchImpl = fetch }) {
  const response = await api('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true', {}, token, fetchImpl);
  const { items = [] } = await response.json();
  return items.map((item) => ({ id: item.id, title: item.snippet?.title, subscribers: item.statistics?.subscriberCount, videos: item.statistics?.videoCount }));
}

/** The connected channel's uploads (newest first) with views, likes, comments and length. */
export async function myVideos({ token, limit = 200, fetchImpl = fetch }) {
  const channel = await (await api('https://www.googleapis.com/youtube/v3/channels?part=contentDetails,snippet&mine=true', {}, token, fetchImpl)).json();
  const uploads = channel.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) return { channel: null, videos: [] };
  const ids = [];
  let page = '';
  while (ids.length < limit) {
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${uploads}${page ? `&pageToken=${page}` : ''}`;
    const data = await (await api(url, {}, token, fetchImpl)).json();
    ids.push(...(data.items ?? []).map((item) => item.contentDetails.videoId));
    if (!data.nextPageToken) break;
    page = data.nextPageToken;
  }
  const videos = [];
  for (let index = 0; index < Math.min(ids.length, limit); index += 50) {
    const batch = ids.slice(index, index + 50).join(',');
    const data = await (await api(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${batch}`, {}, token, fetchImpl)).json();
    for (const item of data.items ?? []) {
      videos.push({
        id: item.id, title: item.snippet.title, publishedAt: item.snippet.publishedAt, duration: item.contentDetails.duration,
        views: Number(item.statistics.viewCount ?? 0), likes: Number(item.statistics.likeCount ?? 0), comments: Number(item.statistics.commentCount ?? 0),
        tags: item.snippet.tags ?? [], description: (item.snippet.description ?? '').slice(0, 500),
      });
    }
  }
  return { channel: { id: channel.items[0].id, title: channel.items[0].snippet.title }, videos };
}

/** Channel banner (and description/keywords) on the connected channel. The profile picture has no API; the user sets it in Studio. */
export async function applyChannelBranding({ banner, watermark, description, keywords, country, token, fetchImpl = fetch }) {
  const current = (await (await api('https://www.googleapis.com/youtube/v3/channels?part=brandingSettings&mine=true', {}, token, fetchImpl)).json()).items?.[0];
  if (!current) throw new Error('No YouTube channel found on this account');
  const done = [];
  const branding = { channel: { ...(current.brandingSettings?.channel ?? {}) }, image: { ...(current.brandingSettings?.image ?? {}) } };
  if (description) branding.channel.description = description.slice(0, 1000);
  if (keywords) branding.channel.keywords = keywords.map((word) => (/\s/.test(word) ? `"${word}"` : word)).join(' ').slice(0, 500);
  if (country) branding.channel.country = country;
  if (banner) {
    const type = /\.png$/i.test(banner) ? 'image/png' : 'image/jpeg';
    const uploaded = await (await api('https://www.googleapis.com/upload/youtube/v3/channelBanners/insert?uploadType=media', {
      method: 'POST', headers: { 'content-type': type }, body: readFileSync(banner),
    }, token, fetchImpl)).json();
    branding.image.bannerExternalUrl = uploaded.url;
    done.push('banner');
  }
  if (description || keywords || country) done.push('description');
  await api('https://www.googleapis.com/youtube/v3/channels?part=brandingSettings', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: current.id, brandingSettings: branding }),
  }, token, fetchImpl);
  if (watermark) {
    const boundary = `co${randomBytes(8).toString('hex')}`;
    const metadata = JSON.stringify({ timing: { type: 'offsetFromStart', offsetMs: 0 }, position: { type: 'corner', cornerPosition: 'topRight' } });
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\ncontent-type: image/png\r\n\r\n`),
      readFileSync(watermark),
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    await api(`https://www.googleapis.com/upload/youtube/v3/watermarks/set?channelId=${encodeURIComponent(current.id)}&uploadType=multipart`, {
      method: 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body,
    }, token, fetchImpl);
    done.push('watermark');
  }
  return { channelId: current.id, done };
}
