export interface Scene {
  id: string;
  /** Path under public/: an image or a video */
  visual?: string;
  audio?: string;
  text?: string;
  durationInFrames: number;
  /** Sound effects in this scene: from = frames after the scene starts. */
  sfx?: { src: string; from: number; volume: number }[];
}

export interface Music {
  src: string;
  /** 0–1, under the voice. */
  volume: number;
  fadeInFrames: number;
  fadeOutFrames: number;
}

export interface VideoProps {
  scenes: Scene[];
  music?: Music;
  captions: boolean;
  [key: string]: unknown;
}
