// How a scene's narration is shared out among its pictures and clips. A clip is never looped or played backwards:
// it may play a little slower, and what is still missing is reported so that one more shot is made.
export const SLOWEST = 0.85;
/** Seconds a shot stays underneath while the next one comes in. */
export const OVERLAP = 14 / 30;

/** The end screen of a long video in seconds: 12 unless scenes.json says otherwise (YouTube allows 5 to 20, in videos of at least 25 seconds). */
export function endScreenSeconds(plan, spokenSeconds) {
  if (plan?.format === 'vertical' || plan?.endScreen === false) return 0;
  const seconds = Math.min(20, Math.max(5, Number(plan?.endScreen?.seconds) || 12));
  return spokenSeconds + seconds >= 25 ? seconds : 0;
}

/** The pictures of a scene: `shots` when it has several, else its one `visual`. */
export const shotsOf = (scene) => (Array.isArray(scene?.shots) && scene.shots.some((shot) => shot?.visual) ? scene.shots.filter((shot) => shot?.visual) : scene?.visual ? [{ visual: scene.visual }] : []);

/**
 * shots: [{ seconds?: wanted length, clip?: length of the clip, nothing for a picture }]. total: length of the scene in seconds.
 * Returns { shots: [{ seconds, rate }], missing }: `missing` seconds would show a frozen picture at the end.
 */
export function shareTime(shots, total) {
  if (!shots.length) return { shots: [], missing: 0 };
  const most = shots.map(({ clip }) => (clip > 0 ? Math.max(0.5, clip / SLOWEST - OVERLAP) : Infinity));
  const named = shots.reduce((sum, { seconds }) => sum + (seconds > 0 ? seconds : 0), 0);
  const open = shots.filter(({ seconds }) => !(seconds > 0)).length;
  const even = open ? Math.max(total * 0.1, total - named) / open : 0;
  const wanted = shots.map(({ seconds }) => (seconds > 0 ? seconds : even));
  const scale = total / wanted.reduce((sum, value) => sum + value, 0);
  const lengths = wanted.map((value, index) => Math.min(most[index], value * scale));
  // What the short clips leave over goes to the shots that can still take it.
  for (let round = 0; round < shots.length; round += 1) {
    const left = total - lengths.reduce((sum, value) => sum + value, 0);
    const free = lengths.map((value, index) => index).filter((index) => lengths[index] < most[index] - 1e-6);
    if (left < 1e-6 || !free.length) break;
    for (const index of free) lengths[index] = Math.min(most[index], lengths[index] + left / free.length);
  }
  const missing = Math.max(0, total - lengths.reduce((sum, value) => sum + value, 0));
  lengths[lengths.length - 1] += missing;
  return {
    shots: lengths.map((seconds, index) => { const { clip } = shots[index]; return { seconds, rate: clip > 0 ? Math.max(SLOWEST, Math.min(1, clip / (seconds + OVERLAP))) : 1 }; }),
    missing: missing < 0.05 ? 0 : missing,
  };
}
