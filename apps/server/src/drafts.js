// The half-size draft (output/video-draft.mp4) is only for checking. Once the video is public it is removed; the final video stays.
import { existsSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { readCalendar, videoPath } from './calendar.js';
import { channelsDir } from './channels.js';

/** Returns the bytes freed. */
export function removeDrafts(root = channelsDir, now = Date.now()) {
  let freed = 0;
  for (const item of readCalendar(root, { now }).items) {
    if (!item.video || item.status !== 'published') continue;
    const output = path.join(root, item.channel, videoPath(item.video), 'output');
    const draft = path.join(output, 'video-draft.mp4');
    if (!existsSync(draft) || !existsSync(path.join(output, 'video.mp4'))) continue;
    try { const { size } = statSync(draft); rmSync(draft); freed += size; } catch { /* open in a player: next time */ }
  }
  return freed;
}
