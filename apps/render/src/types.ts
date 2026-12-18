export interface Scene {
  id: string;
  /** Path under public/: an image or a video */
  visual?: string;
  audio?: string;
  text?: string;
  durationInFrames: number;
}

export interface VideoProps {
  scenes: Scene[];
  music?: string;
  captions: boolean;
  [key: string]: unknown;
}
