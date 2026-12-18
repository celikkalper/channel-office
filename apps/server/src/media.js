import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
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
    return createReadStream(file, { start, end }).pipe(response);
  }
  response.writeHead(200, { ...headers, 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size });
  return createReadStream(file).pipe(response);
}
