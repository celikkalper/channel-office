import type { CSSProperties } from 'react';

const colours = ['#7a4fd0', '#0b7a6c', '#b94a16', '#2465c7', '#b8337f', '#527210', '#8d6406', '#546a75'];

/** One colour per channel, the same in the tabs and in the calendar (Tailwind: bg-channel, border-channel). */
export function channelColours(channels: readonly { slug: string; name: string }[]): Record<string, CSSProperties> {
  const ordered = [...channels].sort((a, b) => a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug));
  return Object.fromEntries(ordered.map(({ slug }, index) => [slug, { '--channel': colours[index % colours.length] } as CSSProperties]));
}
