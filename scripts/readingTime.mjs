// Reading time: does every piece of writing in a drawn clip stay long enough to be read?
// `npm run explainer -- check` and `build` look at the clip every fifth of a second; `build` keeps the result as reading.json in the project,
// and the render's own check (apps/render/quality.mjs) compares it with the length of the scene the clip is used in.
// Captions that follow the voice are read while they are heard: give them role "caption" in st.drawText and they are left out.
// The idea comes from motionforge (MIT, see THIRD_PARTY_NOTICES.md); the code is our own.

export const STEP = 0.2; // seconds between two looks
const LEAD = 0.5;        // the eye has to find the writing
const LETTERS = 15;      // letters a second, a comfortable pace
const SIGNS = 5;         // Chinese, Japanese and Korean signs a second
const LEAST = 1;         // even one word needs this long

export function neededSeconds(text) {
  const signs = (text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) ?? []).length;
  return Math.max(LEAST, LEAD + signs / SIGNS + (text.length - signs) / LETTERS);
}

// A counter shows a new number in every frame, but it is one thing to read.
const keyOf = (text) => text.replace(/\d[\d.,]*/g, '#').replace(/\s+/g, ' ').trim();
const inside = (box, { width, height }) => box.x1 > 0 && box.x0 < width && box.y1 > 0 && box.y0 < height;
const sameRow = (a, b) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0;

/** Lines of one paragraph come and go together and are read one after the other. */
function joinLines(pieces) {
  const joined = [];
  for (const piece of [...pieces].sort((a, b) => a.box.y0 - b.box.y0)) {
    const above = joined.find(({ first, last, box }) => {
      const height = piece.box.y1 - piece.box.y0;
      return Math.abs(first - piece.first) <= 1 && Math.abs(last - piece.last) <= 1 && !sameRow(box, piece.box)
        && piece.box.y0 - box.y1 < height && Math.min(box.x1, piece.box.x1) > Math.max(box.x0, piece.box.x0);
    });
    if (above) Object.assign(above, { text: `${above.text} ${piece.text}`, box: { x0: Math.min(above.box.x0, piece.box.x0), x1: Math.max(above.box.x1, piece.box.x1), y0: above.box.y0, y1: piece.box.y1 } });
    else joined.push({ ...piece });
  }
  return joined;
}

/**
 * `samples` are the looks in order: { width, height, texts: [{ text, role, alpha, x0, y0, x1, y1 }] }.
 * Returns [{ text, from, to, open }] in seconds; `open` means it is still there at the end of the clip.
 */
export function readPieces(samples, step = STEP) {
  const done = [];
  let active = new Map();
  samples.forEach((sample, index) => {
    const next = new Map();
    for (const box of sample.texts) {
      if (box.role === 'caption' || box.alpha < 0.5 || !/[\p{L}\p{N}]/u.test(box.text) || !inside(box, sample)) continue;
      const key = keyOf(box.text);
      if (next.has(key)) continue;
      // Typed letter by letter: the longer text goes on from the shorter one.
      const typed = active.has(key) ? null : [...active.entries()].find(([old, piece]) => key.startsWith(old) && sameRow(piece.box, box) && !sample.texts.some(({ text }) => keyOf(text) === old));
      const piece = active.get(key) ?? typed?.[1] ?? { first: index };
      active.delete(typed ? typed[0] : key);
      next.set(key, Object.assign(piece, { text: box.text, last: index, box }));
    }
    done.push(...active.values());
    active = next;
  });
  done.push(...active.values());
  return joinLines(done).sort((a, b) => a.first - b.first)
    .map(({ text, first, last }) => ({ text, from: Number((first * step).toFixed(2)), to: Number(((last + 1) * step).toFixed(2)), open: last === samples.length - 1 }));
}

/** The pieces that are gone too soon. `sceneSeconds` is the length of the scene the clip plays in (the clip is cut there). */
export function tooShort(pieces, { sceneSeconds = Infinity, step = STEP } = {}) {
  return pieces.flatMap(({ text, from, to, open }) => {
    const end = open && Number.isFinite(sceneSeconds) ? Math.max(to, sceneSeconds) : to;
    const shown = Math.max(0, Math.min(end, sceneSeconds) - from);
    const needed = neededSeconds(text);
    return shown < needed - step ? [{ text, from, shown: Number(shown.toFixed(1)), needed: Number(needed.toFixed(1)) }] : [];
  });
}
