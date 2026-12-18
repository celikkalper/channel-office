import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';

/**
 * YouTube channel banner. The file is 2560 x 1440 (what TV screens show), but phones, tablets and
 * desktops show only a strip across the middle. Everything that matters (logo, name, tagline) sits
 * inside the central 1546 x 423 safe area, so it is visible on every device with one design.
 */
export const BANNER = { width: 2560, height: 1440 } as const;
export const SAFE = { width: 1546, height: 423 } as const;
export const SAFE_BOX = { left: (BANNER.width - SAFE.width) / 2, top: (BANNER.height - SAFE.height) / 2 } as const;
export const DEVICES = {
  tv: { width: 2560, height: 1440 },
  desktop: { width: 2560, height: 423 },
  tablet: { width: 1855, height: 423 },
  mobile: { width: 1546, height: 423 },
} as const;

export interface BannerProps {
  name: string;
  tagline?: string;
  art?: string;
  logo?: string;
  background: string;
  text: string;
  accent: string;
  [key: string]: unknown;
}

export function ChannelBanner({ name, tagline, art, logo, background, text, accent }: BannerProps) {
  const logoSize = tagline ? 300 : 260;
  const gap = logo ? 48 : 0;
  const textWidth = SAFE.width - (logo ? logoSize + gap : 0) - 40;
  // About 0.56 em per letter in a bold sans face; the name shrinks until it fits on one line.
  const nameSize = Math.min(168, Math.floor(textWidth / (Math.max(name.length, 4) * 0.56)));
  const taglineSize = Math.min(64, Math.max(36, Math.floor(nameSize * 0.4)));
  return (
    <AbsoluteFill style={{ background, fontFamily: 'Inter, "Segoe UI", Helvetica, Arial, sans-serif', overflow: 'hidden' }}>
      {art && <Img src={staticFile(art)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
      {art && <AbsoluteFill style={{ background: `radial-gradient(ellipse 1300px 380px at 50% 50%, ${background}cc, ${background}00)` }} />}
      <div style={{ position: 'absolute', left: SAFE_BOX.left, top: SAFE_BOX.top, width: SAFE.width, height: SAFE.height, display: 'flex', alignItems: 'center', justifyContent: 'center', gap }}>
        {logo && <Img src={staticFile(logo)} style={{ width: logoSize, height: logoSize, objectFit: 'contain', borderRadius: 40 }} />}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: logo ? 'flex-start' : 'center', minWidth: 0 }}>
          <div style={{ color: text, fontSize: nameSize, fontWeight: 800, lineHeight: 1.05, whiteSpace: 'nowrap', letterSpacing: -2 }}>{name}</div>
          {tagline && <div style={{ color: accent, fontSize: taglineSize, fontWeight: 600, marginTop: 14, whiteSpace: 'nowrap' }}>{tagline}</div>}
        </div>
      </div>
    </AbsoluteFill>
  );
}

/** What one device shows: the middle of the banner, cropped to that device's size. */
export function BannerPreview({ image, device }: { image: string; device: keyof typeof DEVICES }) {
  const { width, height } = DEVICES[device];
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#000' }}>
      <Img src={image.startsWith('data:') ? image : staticFile(image)} style={{ position: 'absolute', left: -(BANNER.width - width) / 2, top: -(BANNER.height - height) / 2, width: BANNER.width, height: BANNER.height }} />
    </AbsoluteFill>
  );
}
