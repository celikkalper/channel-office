import React from 'react';
import { Composition } from 'remotion';
import { ChannelVideo } from './ChannelVideo';
import type { VideoProps } from './types';
import { Post, POST_SIZES, PostSheet, sheetHeight, type PostProps, type SheetProps } from './Post';
import { BANNER, BannerPreview, ChannelBanner, DEVICES } from './Banner';

const fallback: VideoProps = { scenes: [{ id: '01', text: 'Sample scene', durationInFrames: 90 }], captions: true };

const previewOf = (device: keyof typeof DEVICES) => ({ image }: { image: string }) => <BannerPreview image={image} device={device} />;

export function Root() {
  return (
    <>
    <Composition id="ChannelBanner" component={ChannelBanner} width={BANNER.width} height={BANNER.height} fps={30} durationInFrames={1}
      defaultProps={{ name: 'Channel', background: '#0f2027', text: '#ffffff', accent: '#ffb703' }} />
    {(Object.keys(DEVICES) as (keyof typeof DEVICES)[]).map((device) => (
      <Composition key={device} id={`BannerPreview-${device}`} component={previewOf(device)} width={DEVICES[device].width} height={DEVICES[device].height} fps={30} durationInFrames={1}
        defaultProps={{ image: 'job/banner.png' }} />
    ))}
    <Composition id="Post" component={Post} fps={30} durationInFrames={1} width={1080} height={1350}
      defaultProps={{ slide: { layout: 'text', title: 'Post' }, index: 0, count: 1, size: 'portrait', font: 'clean', colors: { bg: '#10282f', ink: '#ffffff', accent: '#ffb703', accent2: '#8ecae6', highlight: '#ffe08a' } } as PostProps}
      calculateMetadata={({ props }) => POST_SIZES[props.size]} />
    <Composition id="PostSheet" component={PostSheet} fps={30} durationInFrames={1} width={1600} height={900}
      defaultProps={{ tiles: [], columns: 4, width: 1600, crop: false, background: '#ffffff' } as SheetProps}
      calculateMetadata={({ props }) => ({ width: props.width, height: Math.max(10, sheetHeight(props)) })} />
    <Composition
      id="ChannelVideo"
      component={ChannelVideo}
      defaultProps={fallback}
      fps={30}
      width={1920}
      height={1080}
      durationInFrames={90}
      calculateMetadata={({ props }) => ({
        durationInFrames: Math.max(1, props.scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0) + (props.endScreen?.durationInFrames ?? 0)),
        width: Number(props.width ?? 1920),
        height: Number(props.height ?? 1080),
      })}
    />
    </>
  );
}
