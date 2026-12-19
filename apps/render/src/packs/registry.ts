import type { ComponentType } from 'react';
// registry.generated.ts is written by `npm run packs -- use <pack>/<component>`; render.mjs creates an empty one when it is missing.
import { generated } from './registry.generated';

export interface PackEntry {
  component: ComponentType<any>;
  defaults?: Record<string, unknown>;
  /** The component's own length in frames, when the pack states one (RenderComp: DURATION_FRAMES). */
  durationInFrames?: number;
}

export const packRegistry: Record<string, PackEntry> = generated;
