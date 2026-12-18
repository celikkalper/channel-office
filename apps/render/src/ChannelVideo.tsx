import React from 'react';
import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Music, Scene, VideoProps } from './types';

const fade = 12;
const isVideo = (file: string) => /\.(mp4|mov|webm|m4v)$/i.test(file);

function Visual({ scene, index }: { scene: Scene; index: number }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = { durationInFrames: scene.durationInFrames };
  const opacity = interpolate(frame, [0, fade], [index === 0 ? 1 : 0, 1], { extrapolateRight: 'clamp' });
  // A slight zoom that alternates direction between scenes.
  const scale = interpolate(frame, [0, durationInFrames], index % 2 ? [1.08, 1] : [1, 1.08]);
  if (!scene.visual) return <AbsoluteFill style={{ backgroundColor: '#10282f', opacity }} />;
  const style: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})` };
  return (
    <AbsoluteFill style={{ opacity, overflow: 'hidden', backgroundColor: '#000' }}>
      {isVideo(scene.visual)
        ? <OffthreadVideo src={staticFile(scene.visual)} muted style={style} />
        : <Img src={staticFile(scene.visual)} style={style} />}
    </AbsoluteFill>
  );
}

function Caption({ text }: { text: string }) {
  const { width } = useVideoConfig();
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: width * 0.05 }}>
      <div style={{
        maxWidth: '80%', padding: '0.4em 0.8em', borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', color: '#fff',
        fontFamily: 'Arial, Helvetica, sans-serif', fontSize: width * 0.026, lineHeight: 1.3, textAlign: 'center', fontWeight: 600,
      }}>
        {text}
      </div>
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

export function ChannelVideo({ scenes, music, captions }: VideoProps) {
  const total = scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0);
  let start = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {scenes.map((scene, index) => {
        const from = start;
        start += scene.durationInFrames;
        return (
          <Sequence key={scene.id} from={from} durationInFrames={scene.durationInFrames} name={`Scene ${scene.id}`}>
            <Visual scene={scene} index={index} />
            {scene.audio && <Audio src={staticFile(scene.audio)} />}
            {scene.sfx?.map((effect, effectIndex) => (
              <Sequence key={effectIndex} from={effect.from} name={`SFX ${effectIndex + 1}`}>
                <Audio src={staticFile(effect.src)} volume={effect.volume} />
              </Sequence>
            ))}
            {captions && scene.text && <Caption text={scene.text} />}
          </Sequence>
        );
      })}
      {music && <BackgroundMusic music={music} total={total} />}
    </AbsoluteFill>
  );
}
