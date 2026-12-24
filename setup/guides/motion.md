# Motion, charts and numbers

For the visual director (and any agent that draws a clip or picks a template). Short rules for everything that moves on screen. They hold for Canvas, Three.js, Explainer styles and template packs. A style's own rules, the palette and the channel's `style.md` win where they say something else.

## Decide first, one line each

Write these at the top of the project's `index.html` as comments:

1. **Point:** what the viewer understands after this clip that they did not before.
2. **Energy:** pick one row and keep to it in the whole clip.
3. **Lead:** the one thing that moves the most. Everything else supports it or stands still.

| Energy | A move takes | Overshoot | Suits |
| --- | --- | --- | --- |
| calm | 0.6 to 1.0 s | none | history, nature, mourning, money, health |
| precise | 0.35 to 0.6 s | none | technology, science, business, news |
| lively | 0.25 to 0.45 s | up to 5% | everyday topics, food, travel, lists |
| playful | 0.2 to 0.4 s | 10 to 15% | children, games, humour |

## The look that says "made by a machine"

Don't make this clip: a dark navy ground, a blue or purple glow, a small diagram in the middle, a sentence under it, a step number in the corner. Instead:

- **Ground and colour come from the subject** (bread, sea, paper, steel) and from `palette.json`. One accent.
- **The subject fills the frame:** about 80% of the width or 65% of the height. Labels sit next to it, not under it.
- **No furniture:** no "Step 2", corner tags, progress bars or frames around frames.
- **Few words:** about six on screen at a time. The narrator says the sentence, the picture shows the thing.
- **Nothing dies after it arrives:** the first thing goes on working (turns, fills, drifts) while the next one enters.
- **Carry one thing across:** the last shape of one beat becomes the first of the next, instead of a fade to a new layout.

## Moving

- In: fast, then settle (`easeOutCubic`, `easeOutQuart`). Out: slow, then fast (`easeInCubic`), in about half the time. From place to place: `easeInOutCubic`. Constant speed only for things that really run evenly: a clock, a belt, a globe.
- A group enters one after another, 0.05 to 0.12 s apart, all within 0.8 s.
- Heavy things start late and stop slowly; light things may swing a little past their place.
- Something big happens at most once in a clip. Before it, half a second of quiet.
- Put the change on the word that names it, not on the start of the sentence.

## Showing numbers

The shape of the numbers picks the chart. The viewer should see the point before reading a label.

| What the numbers say | Draw |
| --- | --- |
| it speeds up or slows down | a line or staircase whose steps get narrower or wider |
| a part of a whole | one whole thing that is cut, poured or eaten, not a ring |
| who is ahead, and since when | bars that change places; slow down when the lead changes |
| one very big or small number | the counted things themselves, next to something known (people, houses, coins) |
| before and after | the same thing twice, same scale, same camera |
| where | a map with one lit place, then the next |

- Bars start at zero. A cut axis is a wrong picture; if the differences are small, say so and show the difference itself.
- Move the **value**, not the picture: work the number out from `t` (`lerp(from, to, Easing.easeOutCubic(p))`), then draw bar and label from it.
- Round before writing, with the separators of the video's language (`Math.round(n).toLocaleString('tr-TR')`), in digits of equal width so the number does not shake.
- The last value stands still for at least a second. Only numbers from `research.md`; the source goes small in a corner when the script names it.
- At most five series; one in the accent colour, the rest quiet.

## Writing

- Write with `st.drawText`: only then the checks see it. Words that follow the voice one by one get `role: "caption"`; they are read while heard.
- Reading time: half a second to find it plus a second for every 15 letters, never under one second. `npm run explainer -- check` measures it, and the render measures it again against the length of the scene.
- Writing stands still while it is read. It never sits on the lower fifth of the picture (captions).

## Before building

Look at three stills (start, middle, end) and ask: without the voice, what is this clip about? If the answer is "a chart" or "some boxes", start again from the point.
