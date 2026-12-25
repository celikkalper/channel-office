// Posting to Instagram through Meta's official API, with the user's own Meta app (unified login, Standard Access: only accounts the user manages).
//   ~/.channel-office/instagram/<channel folder>.json   the access token and which account it is for; outside the project, never shown
//   <channel>/instagram/account.json                    the account's id and name (no secret)
//   <post>/autopost.json                                the user approved this exact content for its time; the open office posts it then
//   <post>/posting.json                                 a post that is on its way; keeps an interrupted one from going out twice
//   <post>/posted.json                                  it is out
// Videos go straight from this computer to Meta. Pictures have to be fetched by Meta from a web address: see publicFiles.js.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, openAsBlob, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { connectionSlug, secretsDir } from './youtube.js';

const graph = 'https://graph.facebook.com/v26.0';
const uploads = 'https://rupload.facebook.com/ig-api-upload/v26.0';
const MINUTE = 60_000;
/** Later than this a planned post does not go out by itself any more: the user decides. */
export const latest = 3 * 60 * MINUTE;
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const writeJson = (file, value, options) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, options); };

/** An error the caller can explain: `reason` is a short word, `again` says that trying once more later can help. */
export class InstagramError extends Error {
  constructor(reason, message = reason, again = false) { super(message); this.reason = reason; this.again = again || reason === 'running'; }
}

const tokenFile = (slug) => path.join(secretsDir, 'instagram', `${connectionSlug(slug)}.json`);
export const saveConnection = (slug, { token, account }) => writeJson(tokenFile(slug), { token, account, connectedAt: new Date().toISOString() }, { mode: 0o600 });
export const removeConnection = (slug) => rmSync(tokenFile(slug), { force: true });
const readConnection = (slug) => { const saved = readJson(tokenFile(slug)); return saved?.token && saved.account?.id ? saved : null; };
/** Which channel is connected to which account. No secrets. */
export function listInstagram() {
  const dir = path.join(secretsDir, 'instagram');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => name.endsWith('.json')).sort().map((name) => ({ slug: name.slice(0, -5), account: readJson(path.join(dir, name))?.account ?? null }));
}

async function answer(response) {
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = {}; }
  if (response.ok && !body.error && body.success !== false) return body;
  const { code, message, error_user_msg: forUser, is_transient: transient } = body.error ?? {};
  const said = forUser ?? message ?? body.debug_info?.message ?? `HTTP ${response.status}`;
  const reason = code === 190 ? 'token' : [10, 200, 3].includes(code) ? 'permission' : code === 9 || code === 4 || code === 17 ? 'limit' : 'refused';
  throw new InstagramError(reason, said, Boolean(transient) || response.status >= 500);
}
const offline = (error) => { throw error instanceof InstagramError ? error : new InstagramError('offline', error.message, true); };

export function createApi(token, fetchImpl = fetch) {
  // The token travels in a header, so it is in no address and in no error message.
  const headers = { authorization: `Bearer ${token}` };
  const get = (place, fields = {}) => fetchImpl(`${graph}/${place}?${new URLSearchParams(fields)}`, { headers, signal: AbortSignal.timeout(30_000) }).then(answer).catch(offline);
  const post = (place, fields = {}) => fetchImpl(`${graph}/${place}`, { method: 'POST', headers, body: new URLSearchParams(fields), signal: AbortSignal.timeout(60_000) }).then(answer).catch(offline);
  const upload = async (container, file) => fetchImpl(`${uploads}/${container}`, {
    method: 'POST', headers: { authorization: `OAuth ${token}`, offset: '0', file_size: String(statSync(file).size) }, body: await openAsBlob(file), signal: AbortSignal.timeout(20 * MINUTE),
  }).then(answer).catch(offline);
  return { get, post, upload };
}

/** The Instagram accounts a token may work with. */
export async function accountsOf(token, fetchImpl = fetch) {
  const api = createApi(token, fetchImpl);
  let failure = null;
  const direct = await api.get('me/assigned_instagram_accounts', { fields: 'id,username', limit: '50' }).catch((error) => { failure = error; return {}; });
  let found = direct.data ?? [];
  // An app with the older login lists them under its Facebook Pages.
  if (!found.length && failure?.reason !== 'token' && failure?.reason !== 'offline') found = ((await api.get('me/accounts', { fields: 'instagram_business_account{id,username}' }).catch(() => ({}))).data ?? []).map((page) => page.instagram_business_account);
  const accounts = found.filter((item) => item?.id).map(({ id, username }) => ({ id: String(id), username: String(username ?? '') }));
  if (!accounts.length && failure) throw failure;
  return accounts;
}

/** Asks Instagram whether the connection still works and how much was posted today. */
export async function checkConnection(slug, fetchImpl = fetch) {
  const connection = readConnection(slug);
  if (!connection) throw new InstagramError('notConnected');
  const { data } = await createApi(connection.token, fetchImpl).get(`${connection.account.id}/content_publishing_limit`, { fields: 'quota_usage,config' });
  return { account: connection.account, used: data?.[0]?.quota_usage ?? 0, total: data?.[0]?.config?.quota_total ?? null };
}

/** What a folder would post: kind, files, text. Throws an InstagramError with the reason when something is missing. */
export function readPost(folder) {
  const publish = readJson(path.join(folder, 'publish.json'));
  if (!publish) throw new InstagramError('noText');
  const post = readJson(path.join(folder, 'post.json'));
  const own = publish.text && typeof publish.text === 'object' ? publish.text : { caption: publish.text };
  const caption = String(publish.caption ?? own.caption ?? '').trim();
  const tags = publish.hashtags ?? own.hashtags ?? [];
  const words = (Array.isArray(tags) ? tags : String(tags).split(/[\s,]+/)).map((tag) => `#${String(tag).trim().replace(/^#+/, '')}`).filter((tag) => tag.length > 1);
  const present = new Set((caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((tag) => tag.toLowerCase()));
  const missing = [...new Set(words)].filter((tag) => !present.has(tag.toLowerCase()));
  const text = [caption, missing.join(' ')].filter(Boolean).join('\n\n');
  if (present.size + missing.length > 5) throw new InstagramError('hashtags');
  if (text.length > 2200) throw new InstagramError('longText');
  const aiLabel = publish.aiLabel ?? own.aiLabel;
  if (typeof aiLabel !== 'boolean') throw new InstagramError('aiLabel');
  const video = path.join(folder, 'output', 'video.mp4');
  const pictures = existsSync(path.join(folder, 'output')) ? readdirSync(path.join(folder, 'output')).filter((name) => /^\d{2}\.jpg$/.test(name)).sort().map((name) => path.join(folder, 'output', name)) : [];
  const drawn = post && post.format !== 'reel-cover' ? post.format : null;
  if (!drawn) {
    if (!existsSync(video)) throw new InstagramError('noVideo');
    const story = publish.format === 'story';
    if (!story && !text) throw new InstagramError('noText');
    const cover = [publish.cover, 'covers/output/01.jpg', publish.thumbnail].find((item) => typeof item === 'string' && /\.jpe?g$/i.test(item) && !item.includes('..') && existsSync(path.join(folder, item)));
    return { kind: story ? 'story' : 'reel', files: [video], cover: story || !cover ? null : path.join(folder, cover), text: story ? '' : text, aiLabel, alts: [], title: publish.title ?? path.basename(folder), at: publish.publishAt ?? null };
  }
  if (!pictures.length || (post.slides && pictures.length !== post.slides.length)) throw new InstagramError('notDrawn');
  if (drawn === 'carousel' && (pictures.length < 2 || pictures.length > 10)) throw new InstagramError('slides');
  if (drawn !== 'story' && !text) throw new InstagramError('noText');
  return { kind: drawn, files: pictures, cover: null, text: drawn === 'story' ? '' : text, aiLabel, alts: (post.slides ?? []).map((slide) => slide.alt ?? ''), title: publish.title ?? path.basename(folder), at: publish.publishAt ?? null };
}
export const needsAddress = (plan) => plan.kind !== 'reel' && plan.files.some((file) => /\.jpg$/.test(file));

/** Changes with every change of the files, the text or the label, so only what was approved goes out. */
export function fingerprint(plan) {
  const hash = createHash('sha256').update(JSON.stringify([plan.kind, plan.text, plan.aiLabel, plan.alts]));
  for (const file of [...plan.files, ...(plan.cover ? [plan.cover] : [])]) hash.update(readFileSync(file));
  return hash.digest('hex');
}

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/**
 * Posts a folder. `open(files)` gives pictures a web address for a moment: { urls, close }.
 * Returns { url, notes }. After an interruption it first asks Meta what became of the earlier try.
 */
export async function postFolder(folder, { slug, open, fetchImpl = fetch, say = () => {}, wait = pause, now = Date.now }) {
  if (existsSync(path.join(folder, 'posted.json')) || readJson(path.join(folder, 'marked.json'))?.status === 'published') throw new InstagramError('already');
  const connection = readConnection(slug);
  if (!connection) throw new InstagramError('notConnected');
  const plan = readPost(folder);
  const api = createApi(connection.token, fetchImpl);
  const { id } = connection.account;
  const journal = path.join(folder, 'posting.json');
  const notes = [];

  const finish = async (media) => {
    const seen = media ? await api.get(media, { fields: 'permalink' }).catch(() => ({})) : {};
    writeJson(path.join(folder, 'posted.json'), { postedAt: new Date(now()).toISOString(), ...(seen.permalink ? { url: seen.permalink } : {}), ...(media ? { mediaId: media } : {}), account: connection.account.username, by: 'office' });
    rmSync(journal, { force: true });
    rmSync(path.join(folder, 'autopost.json'), { force: true });
    return { url: seen.permalink ?? null, notes };
  };
  const statusOf = (container) => api.get(container, { fields: 'status_code,status' });
  const ready = async (container) => {
    for (let tries = 0; tries < 60; tries += 1) {
      const { status_code: code, status } = await statusOf(container);
      if (code === 'FINISHED' || code === 'PUBLISHED') return;
      if (code === 'ERROR' || code === 'EXPIRED') throw new InstagramError('refused', status ?? code);
      await wait(10_000);
    }
    throw new InstagramError('slow', 'Meta is still preparing the files', true);
  };

  const before = readJson(journal);
  if (before) {
    // Another window may be at it right now; after an unanswered publish Meta gets a moment before it is asked.
    if (now() - before.at < (before.step === 'unsure' ? 2 : 30) * MINUTE) throw new InstagramError('running');
    if (before.step === 'partial') throw new InstagramError('partial');
    if (before.step !== 'preparing') {
      // A set of stories of which only some may be out is the user's to finish.
      if (before.set) throw new InstagramError('partial');
      const { status_code: code } = await statusOf(before.container);
      if (code === 'PUBLISHED') { notes.push('found'); return finish(null); }
      // Neither out nor clearly failed: another try could post it twice.
      if (!['FINISHED', 'ERROR', 'EXPIRED'].includes(code)) throw new InstagramError('uncertain');
    }
  }
  let last = {};
  const note = (step, more = {}, options) => { last = more; writeJson(journal, { step, at: now(), ...more }, options); };
  if (before) note('preparing');
  else { try { note('preparing', {}, { flag: 'wx' }); } catch (error) { throw error.code === 'EEXIST' ? new InstagramError('running') : error; } }
  let address = null;
  let publishing = false;
  let out = 0;
  const set = plan.kind === 'story' && plan.files.length > 1;
  try {
    const { data } = await api.get(`${id}/content_publishing_limit`, { fields: 'quota_usage,config' }).catch((error) => { if (['token', 'permission', 'offline'].includes(error.reason)) throw error; return {}; });
    if (data?.[0]?.config?.quota_total && data[0].quota_usage >= data[0].config.quota_total) throw new InstagramError('limit');
    const label = plan.aiLabel ? { is_ai_generated: 'true' } : {};
    let published = null;
    const send = async (container) => {
      await ready(container);
      note('publishing', { container, ...(set ? { set } : {}) });
      publishing = true;
      published = (await api.post(`${id}/media_publish`, { creation_id: container })).id;
      publishing = false;
      out += 1;
    };
    if (/\.mp4$/.test(plan.files[0])) {
      if (plan.cover) address = await open([plan.cover]).catch(() => { notes.push('noCover'); return null; });
      say('uploading');
      const { id: container } = await api.post(`${id}/media`, { media_type: plan.kind === 'story' ? 'STORIES' : 'REELS', upload_type: 'resumable', ...(plan.text ? { caption: plan.text } : {}), ...(address ? { cover_url: address.urls[0] } : {}), ...label });
      await api.upload(container, plan.files[0]);
      say('processing');
      await send(container);
    } else {
      say('uploading');
      address = await open(plan.files);
      const { urls } = address;
      if (plan.kind === 'carousel') {
        const children = [];
        for (const [at, url] of urls.entries()) children.push((await api.post(`${id}/media`, { image_url: url, is_carousel_item: 'true', ...(plan.alts[at] ? { alt_text: plan.alts[at] } : {}) })).id);
        for (const child of children) await ready(child);
        say('processing');
        await send((await api.post(`${id}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption: plan.text, ...label })).id);
      } else if (plan.kind === 'story') {
        // Every picture is a story of its own. All are prepared first, so a refused one stops the rest.
        const containers = [];
        for (const url of urls) containers.push((await api.post(`${id}/media`, { media_type: 'STORIES', image_url: url, ...label })).id);
        for (const container of containers) await ready(container);
        if (containers.length > 1) notes.push('stories');
        for (const container of containers) await send(container);
      } else {
        await send((await api.post(`${id}/media`, { image_url: urls[0], caption: plan.text, ...(plan.alts[0] ? { alt_text: plan.alts[0] } : {}), ...label })).id);
      }
    }
    return await finish(published);
  } catch (error) {
    // While publishing nobody knows whether it went out: the journal stays and the next try asks Meta first.
    if (out) { note('partial'); throw new InstagramError('partial', error.message); }
    if (publishing) note('unsure', last); else rmSync(journal, { force: true });
    throw error;
  } finally { await address?.close(); }
}

/** The user has approved this content for its publish time. */
export function approvePost(folder, now = Date.now()) {
  const plan = readPost(folder);
  if (!plan.at || Number.isNaN(new Date(plan.at).getTime())) throw new InstagramError('noDate');
  if (new Date(plan.at).getTime() < now) throw new InstagramError('past');
  if (existsSync(path.join(folder, 'posted.json'))) throw new InstagramError('already');
  writeJson(path.join(folder, 'autopost.json'), { approvedAt: new Date(now).toISOString(), fingerprint: fingerprint(plan) });
  return plan;
}
export const withdrawPost = (folder) => rmSync(path.join(folder, 'autopost.json'), { force: true });

/** Posts what was approved and is due. `folders` are { slug, dir } of every Instagram post. Runs in the open office. */
export async function postDue(folders, { open, fetchImpl = fetch, now = Date.now, tell = async () => {}, wait }) {
  let count = 0;
  for (const { slug, dir } of folders) {
    const file = path.join(dir, 'autopost.json');
    const saved = readJson(file);
    if (!saved || saved.problem || existsSync(path.join(dir, 'posted.json'))) continue;
    const time = new Date(readJson(path.join(dir, 'publish.json'))?.publishAt ?? NaN).getTime();
    if (!(time <= now()) || (saved.next ?? 0) > now()) continue;
    const stop = async (reason) => { writeJson(file, { ...saved, problem: reason, problemAt: new Date(now()).toISOString() }); await tell({ slug, dir, reason }); };
    if (now() - time > latest) { await stop('late'); continue; }
    try {
      if (fingerprint(readPost(dir)) !== saved.fingerprint) { await stop('changed'); continue; }
      const { url } = await postFolder(dir, { slug, open, fetchImpl, now, ...(wait ? { wait } : {}) });
      count += 1;
      await tell({ slug, dir, url });
    } catch (error) {
      const tries = (saved.tries ?? 0) + 1;
      if (error.again && tries < 4) writeJson(file, { ...saved, tries, next: now() + tries * 5 * MINUTE }); else await stop(error.reason ?? error.message);
    }
  }
  return count;
}
