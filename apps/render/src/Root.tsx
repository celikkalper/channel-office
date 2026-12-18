import React from 'react';
import { Composition } from 'remotion';
import { ChannelVideo } from './ChannelVideo';
import type { VideoProps } from './types';

const fallback: VideoProps = { scenes: [{ id: '01', text: 'Sample scene', durationInFrames: 90 }], captions: true };

export function Root() {
  return (
    <Composition
      id="ChannelVideo"
      component={ChannelVideo}
      defaultProps={fallback}
      fps={30}
      width={1920}
      height={1080}
      durationInFrames={90}
      calculateMetadata={({ props }) => ({
        durationInFrames: Math.max(1, props.scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0)),
        width: Number(props.width ?? 1920),
        height: Number(props.height ?? 1080),
      })}
    />
  );
}
