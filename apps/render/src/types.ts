export type Motion = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'pan-up' | 'pan-down' | 'drift' | 'still';
export type Transition = 'fade' | 'slide-left' | 'slide-right' | 'slide-up' | 'zoom-in' | 'wipe-right' | 'blur' | 'cut';
export type CaptionStyle = 'box' | 'shadow' | 'top-box' | 'bar' | 'pill' | 'words';
export type Grade = 'none' | 'warm' | 'cool' | 'mono' | 'contrast' | 'faded';

/** A ready-made scene component from a template pack (see scripts/packs.mjs), e.g. a chapter card or a chart. */
export interface SceneTemplate {
  /** "<pack>/<component>", e.g. "rendercomp/chapter-title" */
  id: string;
  props?: Record<string, unknown>;
  /** "replace" hides the scene's visual (title cards, charts); "overlay" draws it on top (lower thirds). */
  mode: 'replace' | 'overlay';
  /** Frames after the scene starts, and how long it shows (default: the whole scene). */
  from: number;
  durationInFrames?: number;
}

export interface Scene {
  id: string;
  /** Path under public/: an image or a video */
  visual?: string;
  audio?: string;
  text?: string;
  durationInFrames: number;
  /** How the visual moves and how this scene comes in. Always set by render.mjs. */
  motion?: Motion;
  transition?: Transition;
  template?: SceneTemplate;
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
  captionStyle?: CaptionStyle;
  grade?: Grade;
  [key: string]: unknown;
}
