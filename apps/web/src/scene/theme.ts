import type { AgentStatus } from '../domain/types';

export type TimeOfDay = 'day' | 'night';

export const sceneTheme = {
  day: { background: '#a9d5d8', wood: '#dcb98a', corridor: '#f3ead9', wall: '#ffffff', desk: '#fffaf0', sky: '#ffffff', ground: '#c9a878', hemisphere: 1.5, sun: 2.4, sunColor: '#fff3dc', carpet: 0.62, glow: 0.95 },
  night: { background: '#0d2a33', wood: '#a08468', corridor: '#5d7f88', wall: '#7fa3ac', desk: '#eadfce', sky: '#a9d2e2', ground: '#4a6a74', hemisphere: 1.55, sun: 1.25, sunColor: '#bfe0f2', carpet: 0.62, glow: 0.8 },
} as const;

export const statusColor: Record<AgentStatus, string> = {
  idle: '#8fa3a6',
  working: '#ffd27a',
  waiting: '#ff4d3d',
  error: '#ff8a1f',
  limit: '#b7a4ff',
};

export const founderColor = '#ff4d3d';
