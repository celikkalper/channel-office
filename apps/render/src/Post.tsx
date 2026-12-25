import '@fontsource-variable/onest/wght.css';
import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/fraunces/standard.css';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, Img, staticFile } from 'remotion';

/**
 * Instagram pictures drawn by the office: carousels, single pictures, stories and Reel covers.
 * The writing is real type, so letters are never garbled and every language keeps its own characters.
 */
export const POST_SIZES = {
  portrait: { width: 1080, height: 1350 },
  tall: { width: 1080, height: 1440 },
  story: { width: 1080, height: 1920 },
} as const;
export type PostSize = keyof typeof POST_SIZES;

export interface PostSlide {
  layout: 'cover' | 'picture' | 'fact' | 'text' | 'list' | 'compare' | 'quote' | 'end';
  title?: string; body?: string; number?: string; by?: string;
  items?: string[]; ordered?: boolean;
  left?: { title: string; items: string[] }; right?: { title: string; items: string[] };
  image?: string; focus?: string; zoom?: number;
  /** Which colour the slide stands on. */
  ground?: 'bg' | 'ink' | 'accent';
}
export interface PostProps {
  slide: PostSlide; index: number; count: number; size: PostSize; reelCover?: boolean;
  font: 'clean' | 'bold' | 'wide' | 'book'; handle?: string;
  colors: { bg: string; ink: string; accent: string; accent2: string; highlight: string };
  [key: string]: unknown;
}

const fonts: Record<PostProps['font'], { head: React.CSSProperties; text: string }> = {
  clean: { head: { fontFamily: '"Onest Variable"', fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.04 }, text: '"Onest Variable"' },
  bold: { head: { fontFamily: '"Bricolage Grotesque Variable"', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 0.98 }, text: '"Bricolage Grotesque Variable"' },
  wide: { head: { fontFamily: '"Archivo Variable"', fontWeight: 800, fontStretch: '118%', letterSpacing: '-0.03em', lineHeight: 1 }, text: '"Archivo Variable"' },
  book: { head: { fontFamily: '"Fraunces Variable"', fontWeight: 600, letterSpacing: '-0.025em', lineHeight: 1.06 }, text: '"Onest Variable"' },
};

const luminance = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0);
const contrast = (a: string, b: string) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high! + 0.05) / (low! + 0.05); };
/** The first of the colours that can be read on the ground. */
const readable = (ground: string, wanted: string[], least = 4.5) => wanted.find((color) => contrast(ground, color) >= least) ?? [...wanted].sort((a, b) => contrast(ground, b) - contrast(ground, a))[0]!;

const SMALLEST = 0.62;

/** Makes the writing smaller, step by step, until it fits into its box, and says how far it had to go. */
function Fit({ slide, style, children }: { slide: number; style?: React.CSSProperties; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('fonts'));
  useLayoutEffect(() => {
    document.fonts.ready.then(() => Promise.all([...document.fonts].map((face) => face.load().catch(() => null)))).then(() => setReady(true));
  }, []);
  useLayoutEffect(() => {
    if (!ready || !box.current) return;
    const { scrollHeight, clientHeight, scrollWidth, clientWidth } = box.current;
    const over = scrollHeight > clientHeight + 2 || scrollWidth > clientWidth + 2;
    if (over && scale > SMALLEST) { setScale(Math.max(SMALLEST, scale - 0.03)); return; }
    console.log(`POSTFIT ${JSON.stringify({ slide, scale: Math.round(scale * 100) / 100, over })}`);
    requestAnimationFrame(() => continueRender(handle));
  }, [ready, scale]);
  return <div ref={box} style={{ minHeight: 0, minWidth: 0, display: 'flex', flexDirection: 'column', ...style, ['--k' as string]: scale }}>{children}</div>;
}
const px = (size: number) => `calc(${size}px * var(--k))`;

export function Post({ slide, index, count, size, reelCover = false, font, handle, colors }: PostProps) {
  const { width, height } = POST_SIZES[size];
  const type = fonts[font];
  const ground = colors[slide.ground ?? 'bg'];
  const ink = readable(ground, slide.ground === 'ink' ? [colors.bg, colors.ink] : [colors.ink, colors.bg]);
  const strong = readable(ground, [colors.accent, colors.highlight, colors.accent2, ink], 3);
  // Stories: Instagram's own buttons lie over the top and the bottom. A Reel cover shows only its middle on the profile.
  const story = size === 'story';
  const pad = story ? { top: reelCover ? 330 : 270, bottom: reelCover ? 330 : 360 } : { top: 92, bottom: 84 };
  const side = 92;
  const head = (base: number): React.CSSProperties => ({ ...type.head, fontSize: px(base), margin: 0, textWrap: 'balance' });
  const text = (base: number): React.CSSProperties => ({ fontFamily: type.text, fontSize: px(base), lineHeight: 1.36, fontWeight: 450, margin: 0, textWrap: 'pretty', whiteSpace: 'pre-line' });
  const picture = (style: React.CSSProperties) => slide.image && (
    <div style={{ overflow: 'hidden', position: 'relative', ...style }}>
      <Img src={slide.image.startsWith('data:') ? slide.image : staticFile(slide.image)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: slide.focus ?? '50% 50%', transform: `scale(${slide.zoom ?? 1})`, transformOrigin: slide.focus ?? '50% 50%' }} />
    </div>
  );
  const sign = handle && !reelCover && !(slide.layout === 'fact' && slide.image) && (
    <div style={{ position: 'absolute', left: side, right: side, bottom: story ? pad.bottom - 70 : 50, fontFamily: type.text, fontSize: 28, fontWeight: 600, color: ink, opacity: 0.72 }}>{handle}</div>
  );
  const room = { padding: `${pad.top}px ${side}px ${pad.bottom + (handle && !reelCover ? 44 : 0)}px` };
  const rows = (items: string[] = [], base = 44) => items.map((item, at) => (
    <div key={at} style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 28, alignItems: 'baseline', padding: `${px(22)} 0`, borderTop: `2px solid color-mix(in srgb, ${ink} 22%, transparent)` }}>
      <span style={{ ...type.head, fontSize: px(base), color: strong, minWidth: slide.ordered ? '1.1em' : undefined }}>{slide.ordered ? at + 1 : <i style={{ display: 'inline-block', width: '0.36em', height: '0.36em', borderRadius: '0.09em', background: strong, transform: 'translateY(-0.14em)' }} />}</span>
      <span style={text(base)}>{item}</span>
    </div>
  ));

  let inside: React.ReactNode;
  if (slide.layout === 'cover' || (slide.layout === 'picture' && slide.ground === undefined && story)) {
    const over = slide.image ? readable(colors.bg, [colors.ink, '#ffffff']) : ink;
    inside = (
      <>
        {picture({ position: 'absolute', inset: 0 })}
        {slide.image && <AbsoluteFill style={{ background: `linear-gradient(to top, ${colors.bg} ${story ? 20 : 8}%, color-mix(in srgb, ${colors.bg} 88%, transparent) ${story ? 38 : 30}%, transparent ${story ? 62 : 60}%)` }} />}
        <Fit slide={index} style={{ position: 'absolute', inset: 0, ...room, justifyContent: slide.image ? 'flex-end' : 'center', gap: px(30), color: over }}>
          <h1 style={head(slide.image ? 118 : 138)}>{slide.title}</h1>
          {slide.body && <p style={{ ...text(48), color: over }}>{slide.body}</p>}
        </Fit>
      </>
    );
  } else if (slide.layout === 'picture' || (slide.layout === 'end' && slide.image)) {
    // The writing takes the room it needs, the picture gets the rest.
    inside = (
      <AbsoluteFill style={{ display: 'flex', flexDirection: 'column' }}>
        {picture({ flex: 1, minHeight: 0 })}
        <Fit slide={index} style={{ flex: 'none', maxHeight: Math.round(height * 0.52), padding: `54px ${side}px ${pad.bottom + (handle ? 46 : 0)}px`, gap: px(22) }}>
          <div style={{ display: 'flex', alignItems: 'baseline', columnGap: 36, flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <h2 style={head(slide.layout === 'end' ? 98 : 88)}>{slide.title}</h2>
            {slide.number && <span style={{ ...head(88), color: strong, whiteSpace: 'nowrap' }}>{slide.number}</span>}
          </div>
          {slide.body && <p style={text(48)}>{slide.body}</p>}
        </Fit>
      </AbsoluteFill>
    );
  } else if (slide.layout === 'fact') {
    inside = (
      <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <Fit slide={index} style={{ flex: 'none', maxHeight: slide.image ? Math.round(height * 0.64) : height, ...room, ...(slide.image ? { paddingBottom: 60 } : {}), gap: px(26) }}>
          <div style={{ ...head(Math.min(320, Math.floor(1560 / Math.max(4, (slide.number ?? '').length)))), color: strong, lineHeight: 0.9, whiteSpace: 'nowrap' }}>{slide.number}</div>
          {slide.title && <h2 style={head(74)}>{slide.title}</h2>}
          {slide.body && <p style={text(48)}>{slide.body}</p>}
        </Fit>
        {picture({ flex: 1, minHeight: 0 })}
      </AbsoluteFill>
    );
  } else if (slide.layout === 'compare') {
    const half = (part: PostSlide['left'], on: string) => {
      const writing = readable(on, [colors.ink, colors.bg]);
      return part && (
        <div style={{ background: on, color: writing, borderRadius: 28, padding: `${px(44)} 48px`, flex: 1, minHeight: 'min-content', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <h3 style={{ ...head(80), marginBottom: px(20) }}>{part.title}</h3>
          {part.items.map((item) => <p key={item} style={{ ...text(47), padding: `${px(8)} 0` }}>{item}</p>)}
        </div>
      );
    };
    inside = (
      <Fit slide={index} style={{ position: 'absolute', inset: 0, ...room, gap: 26 }}>
        {slide.title && <h2 style={{ ...head(84), marginBottom: px(18) }}>{slide.title}</h2>}
        {half(slide.left, mix(ground, ink, 0.12))}
        {half(slide.right, colors.accent)}
      </Fit>
    );
  } else if (slide.layout === 'quote') {
    inside = (
      <Fit slide={index} style={{ position: 'absolute', inset: 0, ...room, justifyContent: 'center', gap: px(44) }}>
        <p style={{ ...head(94), lineHeight: 1.1 }}>{slide.title}</p>
        {slide.by && <p style={{ ...text(40), color: strong, fontWeight: 600 }}>{slide.by}</p>}
      </Fit>
    );
  } else if (slide.layout === 'end') {
    inside = (
      <Fit slide={index} style={{ position: 'absolute', inset: 0, ...room, justifyContent: 'center', gap: px(32) }}>
        <h2 style={head(124)}>{slide.title}</h2>
        {slide.body && <p style={text(50)}>{slide.body}</p>}
      </Fit>
    );
  } else {
    const long = (slide.items ?? []).length > 5;
    inside = (
      <Fit slide={index} style={{ position: 'absolute', inset: 0, ...room, justifyContent: slide.layout === 'text' ? 'center' : 'flex-start', gap: px(34) }}>
        {slide.title && <h2 style={head(slide.layout === 'text' ? 104 : 98)}>{slide.title}</h2>}
        {slide.body && <p style={text(slide.layout === 'text' ? 54 : 46)}>{slide.body}</p>}
        {slide.layout === 'list' && <div style={{ marginTop: px(10) }}>{rows(slide.items, long ? 44 : 54)}</div>}
      </Fit>
    );
  }
  return <AbsoluteFill data-count={count} style={{ width, height, background: ground, color: ink, overflow: 'hidden' }}>{inside}{sign}</AbsoluteFill>;
}

const mix = (color: string, other: string, share: number) => `#${[1, 3, 5].map((at) => { const [a, b] = [color, other].map((value) => parseInt(value.slice(at, at + 2), 16)); return Math.round(a! + (b! - a!) * share).toString(16).padStart(2, '0'); }).join('')}`;

export interface SheetProps { tiles: { image: string; ratio: number }[]; columns: number; width: number; crop: boolean; background: string; [key: string]: unknown }

/** Several finished pictures on one page: a post beside each other, or the profile with its 3:4 tiles. */
export function PostSheet({ tiles, columns, width, crop, background }: SheetProps) {
  const gap = crop ? 4 : 20;
  const tile = Math.floor((width - gap * (columns + 1)) / columns);
  return (
    <AbsoluteFill style={{ background, display: 'flex', flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap, padding: gap }}>
      {tiles.map(({ image, ratio }, at) => <Img key={at} src={image} style={{ width: tile, height: Math.round(crop ? (tile * 4) / 3 : tile * ratio), objectFit: 'cover' }} />)}
    </AbsoluteFill>
  );
}
export const sheetHeight = ({ tiles, columns, width, crop }: SheetProps) => {
  const gap = crop ? 4 : 20;
  const tile = Math.floor((width - gap * (columns + 1)) / columns);
  const row = Math.round(crop ? (tile * 4) / 3 : tile * Math.max(...tiles.map((item) => item.ratio)));
  return Math.ceil(tiles.length / columns) * (row + gap) + gap;
};
