import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { projectRoot } from './config.js';

export const channelsDir = path.join(projectRoot, 'workspace', 'channels');

const types = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
};

/**
 * Returns a file's path relative to the channels folder for showing on screen; null if outside it or an unsupported type.
 */
export function toMediaPath(file, root = channelsDir) {
  if (typeof file !== 'string' || !file.trim()) return null;
  const absolute = path.isAbsolute(file) ? file : path.resolve(projectRoot, file);
  if (!existsSync(absolute) || !types[path.extname(absolute).toLowerCase()]) return null;
  const real = realpathSync(absolute);
  const base = existsSync(root) ? realpathSync(root) : root;
  const relative = path.relative(base, real);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return relative.split(path.sep).join('/');
}

const open = new Map(); // read streams by file

/** pipeline() closes the file when the browser goes away; a plain pipe() leaves it open, and Windows then refuses to replace it. */
function stream(file, options, response) {
  const source = createReadStream(file, options);
  open.set(file, (open.get(file) ?? new Set()).add(source));
  pipeline(source, response, () => {
    open.get(file)?.delete(source);
    if (!open.get(file)?.size) open.delete(file);
  });
}

/** Lets go of every file of a folder that is being shown, so a finished render can take the old one's place. The player asks again by itself. */
export function releaseMedia(folder) {
  for (const [file, sources] of open) if (file.startsWith(folder + path.sep)) for (const source of sources) source.destroy();
}

/** Sends a media file from the channels folder in ranges so video can be scrubbed. */
export function serveMedia(request, response, relative, headers, root = channelsDir) {
  const decoded = decodeURIComponent(relative);
  const resolved = toMediaPath(path.join(root, decoded), root);
  if (!resolved) {
    response.writeHead(404, headers);
    return response.end();
  }
  const file = path.join(root, resolved);
  const { size } = statSync(file);
  const type = types[path.extname(file).toLowerCase()];
  const range = request.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) {
      response.writeHead(416, { ...headers, 'content-range': `bytes */${size}` });
      return response.end();
    }
    response.writeHead(206, { ...headers, 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
    return stream(file, { start, end }, response);
  }
  response.writeHead(200, { ...headers, 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size });
  return stream(file, {}, response);
}
