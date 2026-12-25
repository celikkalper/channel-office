// What an Instagram post has to keep to before it is drawn and before it is posted. Only reads; used by post.mjs and the tests.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { contrast } from '../../scripts/palette.mjs';

export const formats = ['carousel', 'image', 'story', 'reel-cover'];
export const layouts = ['cover', 'picture', 'fact', 'text', 'list', 'compare', 'quote', 'end'];
export const fonts = ['clean', 'bold', 'wide', 'book'];
/** Instagram's limits. More pictures than 10 go only through its app, not through any scheduler. */
export const limits = { slides: [2, 10], hashtags: 5, caption: 2200 };

const count = (text) => String(text ?? '').trim().split(/\s+/).filter(Boolean).length;
const writing = (slide) => [slide.title, slide.body, slide.number, slide.by, ...(slide.items ?? []), ...[slide.left, slide.right].flatMap((part) => (part ? [part.title, ...(part.items ?? [])] : []))].filter(Boolean).join(' ');
export const hashtagsOf = (publish) => [...new Set([...(Array.isArray(publish?.hashtags) ? publish.hashtags : []), ...(String(publish?.caption ?? '').match(/#[\p{L}\p{N}_]+/gu) ?? [])].map((tag) => `#${String(tag).replace(/^#+/, '').toLocaleLowerCase('en')}`))];

/** Problems of post.json: [{ level: 'FAIL' | 'WARN', slide?, text: [tr, en] }] */
export function checkPost(post, dir) {
  const found = [];
  const add = (level, slide, tr, en) => found.push({ level, ...(slide ? { slide } : {}), text: [tr, en] });
  const slides = Array.isArray(post?.slides) ? post.slides : [];
  if (!formats.includes(post?.format)) add('FAIL', 0, `"format" şunlardan biri olmalı: ${formats.join(', ')}`, `"format" must be one of: ${formats.join(', ')}`);
  if (post?.font && !fonts.includes(post.font)) add('FAIL', 0, `"font" şunlardan biri olmalı: ${fonts.join(', ')}`, `"font" must be one of: ${fonts.join(', ')}`);
  const [least, most] = limits.slides;
  if (post?.format === 'carousel' && (slides.length < least || slides.length > most)) add('FAIL', 0, `Carousel ${least}-${most} kare olmalı, burada ${slides.length} var`, `A carousel has ${least} to ${most} slides, this one has ${slides.length}`);
  if (['image', 'reel-cover'].includes(post?.format) && slides.length !== 1) add('FAIL', 0, 'Bu türde tek kare olmalı', 'This kind has exactly one slide');
  if (post?.format === 'story' && !slides.length) add('FAIL', 0, 'Hikâyede en az bir kare olmalı', 'A story needs at least one slide');
  slides.forEach((slide, at) => {
    const n = at + 1;
    if (!layouts.includes(slide?.layout)) { add('FAIL', n, `"layout" şunlardan biri olmalı: ${layouts.join(', ')}`, `"layout" must be one of: ${layouts.join(', ')}`); return; }
    if (slide.image) {
      const file = path.resolve(dir, slide.image);
      if (/\.\.[\\/]\.\.[\\/]\.\.[\\/]\.\./.test(slide.image) || !existsSync(file)) add('FAIL', n, `Görsel yok: ${slide.image}`, `Picture not found: ${slide.image}`);
      if (!slide.alt) add('WARN', n, 'Alternatif metin ("alt") yok; görmeyenler bu kareyi anlayamaz', 'No alternative text ("alt"); people who cannot see will miss this slide');
    } else if (slide.layout === 'picture') add('FAIL', n, 'Bu düzen bir görsel ister', 'This layout needs a picture');
    if (slide.layout === 'fact' && !slide.number) add('FAIL', n, 'Bu düzen "number" ister', 'This layout needs "number"');
    if (slide.layout === 'compare' && !(slide.left && slide.right)) add('FAIL', n, 'Bu düzen "left" ve "right" ister', 'This layout needs "left" and "right"');
    if (slide.layout === 'list' && !slide.items?.length) add('FAIL', n, 'Bu düzen "items" ister', 'This layout needs "items"');
    if (slide.layout === 'cover' && count(slide.title) > 12) add('WARN', n, 'Kapak başlığı uzun; 12 kelimenin altında tut', 'The cover title is long; keep it under 12 words');
    const words = count(writing(slide));
    const enough = post.format === 'story' || post.format === 'reel-cover' ? 30 : 55;
    if (words > enough) add('WARN', n, `${words} kelime var; ${enough} kelimeyi geçmesin ya da ikiye böl`, `${words} words; stay under ${enough} or split it`);
  });
  if (post?.format === 'carousel' && slides[0] && slides[0].layout !== 'cover') add('WARN', 1, 'İlk kare kapak değil; akışta durduran odur', 'The first slide is not a cover; it is what stops people in the feed');
  return found;
}

/** Problems of publish.json: the text and what has to be said when posting. */
export function checkPublish(publish, post) {
  if (!publish) return [{ level: 'WARN', text: ['publish.json henüz yok; metni metin yazarı yazar', 'publish.json is not there yet; the copywriter writes the text'] }];
  const found = [];
  const add = (level, tr, en) => found.push({ level, text: [tr, en] });
  const tags = hashtagsOf(publish);
  const caption = String(publish.caption ?? '');
  if (tags.length > limits.hashtags) add('FAIL', `${tags.length} hashtag var; Instagram en fazla ${limits.hashtags} kabul ediyor`, `${tags.length} hashtags; Instagram takes at most ${limits.hashtags}`);
  if (caption.length > limits.caption) add('FAIL', `Açıklama ${caption.length} karakter; sınır ${limits.caption}`, `The caption has ${caption.length} characters; the limit is ${limits.caption}`);
  if (post?.format !== 'story' && post?.format !== 'reel-cover') {
    if (!caption.trim()) add('FAIL', 'Açıklama ("caption") boş', 'The caption is empty');
    else if (caption.split('\n')[0].length > 125) add('WARN', 'Açıklamanın ilk satırı uzun; akışta yarıda kesilir', 'The first line of the caption is long; the feed cuts it off');
  }
  if (typeof publish.aiLabel !== 'boolean') add('FAIL', '"aiLabel" yazılmamış: gerçek sanılabilecek yapay zekâ görseli varsa true, yoksa false', '"aiLabel" is missing: true when an AI-made picture could be taken for real, else false');
  return found;
}

export function checkColors(colors) {
  const value = contrast(colors.bg, colors.ink);
  return value < 4.5 ? [{ level: 'FAIL', text: [`Yazı zeminde zor okunuyor (${value.toFixed(1)}:1); palete bak`, `The writing is hard to read on its ground (${value.toFixed(1)}:1); look at the palette`] }] : [];
}
