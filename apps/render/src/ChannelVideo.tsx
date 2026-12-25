import React from 'react';
import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CaptionStyle, EndScreen, Grade, Motion, Music, Scene, Transition, VideoProps } from './types';
import { packRegistry } from './packs/registry';

/** Frames a scene takes to come in. The scene before it stays underneath for the same time. */
const TRANSITION_FRAMES = 14;
const isVideo = (file: string) => /\.(mp4|mov|webm|m4v)$/i.test(file);

const GRADES: Record<Grade, string> = {
  none: 'none',
  warm: 'sepia(0.25) saturate(1.1) brightness(1.02)',
  cool: 'hue-rotate(-12deg) saturate(1.05) brightness(1.02)',
  mono: 'grayscale(1) contrast(1.08)',
  contrast: 'contrast(1.15) saturate(1.12)',
  faded: 'contrast(0.92) saturate(0.82) brightness(1.04)',
};

/** Scale and shift of the picture for a given progress (0 to 1) of the scene. */
function motionStyle(motion: Motion, progress: number): React.CSSProperties {
  const slide = (from: number, to: number) => interpolate(progress, [0, 1], [from, to]);
  switch (motion) {
    case 'zoom-in': return { transform: `scale(${slide(1, 1.12)})` };
    case 'zoom-out': return { transform: `scale(${slide(1.12, 1)})` };
    case 'pan-left': return { transform: `scale(1.12) translateX(${slide(3, -3)}%)` };
    case 'pan-right': return { transform: `scale(1.12) translateX(${slide(-3, 3)}%)` };
    case 'pan-up': return { transform: `scale(1.12) translateY(${slide(3, -3)}%)` };
    case 'pan-down': return { transform: `scale(1.12) translateY(${slide(-3, 3)}%)` };
    case 'drift': return { transform: `scale(${slide(1.06, 1.14)}) translate(${slide(-2, 2)}%, ${slide(1.5, -1.5)}%)` };
    default: return { transform: 'scale(1)' };
  }
}

function SingleVisual({ file, motion, durationInFrames, playbackRate = 1 }: { file?: string; motion: Motion; durationInFrames: number; playbackRate?: number }) {
  const frame = useCurrentFrame();
  const progress = Math.min(1, frame / Math.max(1, durationInFrames));
  if (!file) return <AbsoluteFill style={{ backgroundColor: '#10282f' }} />;
  const style: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', ...motionStyle(motion, progress) };
  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#000' }}>
      {isVideo(file)
        ? <OffthreadVideo src={staticFile(file)} muted style={style} playbackRate={playbackRate} />
        : <Img src={staticFile(file)} style={style} />}
    </AbsoluteFill>
  );
}

/** The picture of a scene, or its shots one after another under the same narration. */
function Visual({ scene, overlap }: { scene: Scene; overlap: number }) {
  if (!scene.shots?.length) return <SingleVisual file={scene.visual} motion={scene.motion ?? 'zoom-in'} durationInFrames={scene.durationInFrames} playbackRate={scene.playbackRate} />;
  let cursor = 0;
  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#000' }}>
      {scene.shots.map((shot, index) => {
        const from = cursor;
        cursor += shot.durationInFrames;
        const length = shot.durationInFrames + (index < scene.shots!.length - 1 ? TRANSITION_FRAMES : overlap);
        return (
          <Sequence key={index} from={from} durationInFrames={length} layout="none">
            <Enter transition={index === 0 ? 'cut' : shot.transition ?? 'fade'}>
              <SingleVisual file={shot.visual} motion={shot.motion ?? scene.motion ?? 'zoom-in'} durationInFrames={length} playbackRate={shot.playbackRate} />
            </Enter>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}

/** Plays a scene's picture in with its own transition; the first scene (and "cut") just appears. */
function Enter({ transition, children }: { transition: Transition; children: React.ReactNode }) {
  const frame = useCurrentFrame();
  if (transition === 'cut') return <AbsoluteFill>{children}</AbsoluteFill>;
  const t = interpolate(frame, [0, TRANSITION_FRAMES], [0, 1], { extrapolateRight: 'clamp' });
  const eased = 1 - (1 - t) * (1 - t);
  const style: React.CSSProperties = {};
  switch (transition) {
    case 'fade': style.opacity = eased; break;
    case 'slide-left': style.transform = `translateX(${(1 - eased) * 100}%)`; break;
    case 'slide-right': style.transform = `translateX(${-(1 - eased) * 100}%)`; break;
    case 'slide-up': style.transform = `translateY(${(1 - eased) * 100}%)`; break;
    case 'zoom-in': style.opacity = eased; style.transform = `scale(${1.25 - 0.25 * eased})`; break;
    case 'wipe-right': style.clipPath = `inset(0 ${(1 - eased) * 100}% 0 0)`; break;
    case 'blur': style.opacity = eased; style.filter = `blur(${(1 - eased) * 26}px)`; break;
    default: break;
  }
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
}

/** Short-video captions: two or three words at a time, big and in the middle, each group popping in. */
function WordCaption({ text, duration }: { text: string; duration: number }) {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const words = text.split(/\s+/).filter(Boolean);
  const groups: string[] = [];
  for (let index = 0; index < words.length; index += 3) groups.push(words.slice(index, index + 3).join(' '));
  if (!groups.length) return null;
  // No word timings are known, so each group gets a share of the scene in proportion to its length.
  const weights = groups.map((group) => group.length + 2);
  const sum = weights.reduce((total, weight) => total + weight, 0);
  let start = 0;
  let current = 0;
  let from = 0;
  for (let index = 0; index < groups.length; index += 1) {
    const length = (weights[index] / sum) * duration;
    if (frame >= start) { current = index; from = start; }
    start += length;
  }
  const pop = interpolate(frame - from, [0, 4], [0.85, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingTop: '35%' }}>
      <div style={{
        fontFamily: 'Arial Black, Arial, Helvetica, sans-serif', fontWeight: 900, fontSize: width * 0.085, lineHeight: 1.1,
        textAlign: 'center', color: '#fff', maxWidth: '86%', transform: `scale(${pop})`,
        WebkitTextStroke: `${Math.max(2, width * 0.004)}px #000`, textShadow: '0 4px 12px rgba(0,0,0,0.8)',
      }}>{groups[current]}</div>
    </AbsoluteFill>
  );
}

function Caption({ text, style: captionStyle, duration }: { text: string; style: CaptionStyle; duration: number }) {
  const { width, height } = useVideoConfig();
  if (captionStyle === 'words') return <WordCaption text={text} duration={duration} />;
  const unit = Math.min(width, height);
  const base: React.CSSProperties = { fontFamily: 'Arial, Helvetica, sans-serif', fontSize: unit * (height > width ? 0.05 : 0.046), lineHeight: 1.3, textAlign: 'center', fontWeight: 600, color: '#fff', maxWidth: '80%' };
  const place: React.CSSProperties = { justifyContent: 'flex-end', alignItems: 'center', paddingBottom: height > width ? height * 0.14 : width * 0.05 };
  const look: Record<Exclude<CaptionStyle, 'words'>, { place?: React.CSSProperties; text: React.CSSProperties }> = {
    box: { text: { padding: '0.4em 0.8em', borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)' } },
    shadow: { text: { fontWeight: 800, textShadow: '0 2px 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)' } },
    'top-box': { place: { justifyContent: 'flex-start', alignItems: 'center', paddingTop: unit * 0.07, paddingBottom: 0 }, text: { padding: '0.35em 0.9em', borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.55)' } },
    bar: { place: { paddingBottom: 0 }, text: { maxWidth: '100%', width: '100%', padding: '0.5em 1em', backgroundColor: 'rgba(0,0,0,0.7)' } },
    pill: { text: { padding: '0.3em 1.1em', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.92)', color: '#111' } },
  };
  const chosen = look[captionStyle as Exclude<CaptionStyle, 'words'>] ?? look.box;
  return (
    <AbsoluteFill style={{ ...place, ...chosen.place }}>
      <div style={{ ...base, ...chosen.text }}>{text}</div>
    </AbsoluteFill>
  );
}

function BackgroundMusic({ music, total }: { music: Music; total: number }) {
  // Fades in at the start and out at the end; stays low under the narration in between.
  const volume = (frame: number) => music.volume * interpolate(
    frame,
    [0, Math.max(1, music.fadeInFrames), Math.max(2, total - music.fadeOutFrames), total],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  return <Audio src={staticFile(music.src)} volume={volume} loop />;
}

const TEMPLATE_FADE_FRAMES = 10;

/** Fades its children out over the last frames of the sequence it sits in, so a template never vanishes in one frame. */
function FadeOut({ children, fadeOut }: { children: React.ReactNode; fadeOut: boolean }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const opacity = fadeOut ? interpolate(frame, [durationInFrames - TEMPLATE_FADE_FRAMES, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
}

/**
 * A pack component on top of the scene. "replace" covers the picture with a solid backdrop while it plays and,
 * if it ends before the scene does (a template's own length is shorter than the narration), fades out to the picture
 * instead of cutting to black. "overlay" draws on the picture.
 */
function TemplateLayer({ scene, available }: { scene: Scene; available: number }) {
  const template = scene.template;
  if (!template) return null;
  const entry = packRegistry[template.id];
  if (!entry) {
    throw new Error(`Template "${template.id}" is not enabled. Run: npm run packs -- use ${template.id}`);
  }
  const Component = entry.component as React.ComponentType<Record<string, unknown>>;
  const left = Math.max(1, available - template.from);
  const own = template.durationInFrames ?? (template.mode === 'replace' ? entry.durationInFrames : undefined);
  const length = Math.min(left, Math.max(1, own ?? left));
  const endsEarly = length < left;
  return (
    <Sequence from={template.from} durationInFrames={length} name={`Template ${template.id}`}>
      <FadeOut fadeOut={endsEarly}>
        {template.mode === 'replace' && <AbsoluteFill style={{ backgroundColor: '#0b0b0f' }} />}
        <AbsoluteFill><Component {...(entry.defaults ?? {})} {...(template.props ?? {})} /></AbsoluteFill>
      </FadeOut>
    </Sequence>
  );
}

/**
 * Plain ground with an empty frame on the left (the next video) and a circle on the right (subscribe).
 * YouTube Studio lays its own elements over them; nothing else in the picture asks for attention.
 */
function EndScreenView({ endScreen }: { endScreen: EndScreen }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { bg, ink, accent, accent2 } = endScreen.colors;
  const enter = interpolate(frame, [0, 18], [0, 1], { extrapolateRight: 'clamp' });
  const glide = (speed: number, phase: number) => Math.sin(frame * speed + phase);
  const glow = (colour: string, x: number, y: number, size: number): React.CSSProperties => ({ position: 'absolute', left: width * x - size / 2, top: height * y - size / 2, width: size, height: size, borderRadius: '50%', background: `radial-gradient(circle, ${colour} 0%, transparent 68%)`, opacity: 0.34 });
  const line = Math.max(3, width * 0.0022);
  return (
    <AbsoluteFill style={{ backgroundColor: bg, opacity: enter, overflow: 'hidden' }}>
      <div style={glow(accent, 0.2 + glide(0.022, 0) * 0.16, 0.85 + glide(0.017, 1) * 0.14, width * 0.8)} />
      <div style={glow(accent2, 0.85 + glide(0.019, 2) * 0.14, 0.15 + glide(0.024, 3) * 0.16, width * 0.7)} />
      {endScreen.text && <div style={{ position: 'absolute', left: width * 0.07, right: width * 0.07, top: height * 0.09, fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: 700, fontSize: height * 0.058, lineHeight: 1.2, color: ink }}>{endScreen.text}</div>}
      <div style={{ position: 'absolute', left: width * 0.07, top: height * 0.3, width: width * 0.5, height: width * 0.5 * 9 / 16, border: `${line}px solid ${ink}`, borderRadius: height * 0.018, opacity: 0.55, boxSizing: 'border-box' }} />
      <div style={{ position: 'absolute', left: width * 0.69, top: height * 0.38, width: height * 0.34, height: height * 0.34, border: `${line}px solid ${ink}`, borderRadius: '50%', opacity: 0.55, boxSizing: 'border-box' }} />
    </AbsoluteFill>
  );
}

export function ChannelVideo({ scenes, music, captions, captionStyle = 'box', grade = 'none', endScreen }: VideoProps) {
  const spoken = scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0);
  const total = spoken + (endScreen?.durationInFrames ?? 0);
  let start = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <AbsoluteFill style={{ filter: GRADES[grade] ?? 'none' }}>
        {scenes.map((scene, index) => {
          const from = start;
          start += scene.durationInFrames;
          // The scene stays a little longer under the next one so slides and wipes have something to cover.
          const overlap = index < scenes.length - 1 || endScreen ? TRANSITION_FRAMES : 0;
          return (
            <Sequence key={scene.id} from={from} durationInFrames={scene.durationInFrames + overlap} name={`Scene ${scene.id}`} layout="none">
              <AbsoluteFill>
                <Enter transition={scene.transition ?? (index === 0 ? 'cut' : 'fade')}>
                  <Visual scene={scene} overlap={overlap} />
                  <TemplateLayer scene={scene} available={scene.durationInFrames + overlap} />
                </Enter>
              </AbsoluteFill>
            </Sequence>
          );
        })}
      </AbsoluteFill>
      {scenes.map((scene, index) => {
        const from = scenes.slice(0, index).reduce((sum, item) => sum + item.durationInFrames, 0);
        return (
          <Sequence key={`sound-${scene.id}`} from={from} durationInFrames={scene.durationInFrames} name={`Sound ${scene.id}`}>
            {scene.audio && <Audio src={staticFile(scene.audio)} />}
            {scene.sfx?.map((effect, effectIndex) => (
              <Sequence key={effectIndex} from={effect.from} name={`SFX ${effectIndex + 1}`}>
                <Audio src={staticFile(effect.src)} volume={effect.volume} />
              </Sequence>
            ))}
            {captions && scene.text && <Caption text={scene.text} style={captionStyle} duration={scene.durationInFrames} />}
          </Sequence>
        );
      })}
      {endScreen && <Sequence from={spoken} durationInFrames={endScreen.durationInFrames} name="End screen"><EndScreenView endScreen={endScreen} /></Sequence>}
      {music && <BackgroundMusic music={music} total={total} />}
    </AbsoluteFill>
  );
}
