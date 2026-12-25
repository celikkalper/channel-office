import { agents, agentsOf, departments } from '../domain/catalog';
import type { AgentId, DepartmentId } from '../domain/types';

export const rooms = { founder: 2.9, inner: 4.3, outer: 10.6, halfAngle: ((180 / departments.length - 2.2) * Math.PI) / 180 };

export interface Placement {
  angle: number;
  radius: number;
  position: [number, number, number];
  /** Local -z faces the centre of the office. */
  rotationY: number;
}

export function place(angle: number, radius: number, y = 0): Placement {
  return { angle, radius, position: [Math.cos(angle) * radius, y, Math.sin(angle) * radius], rotationY: Math.PI / 2 - angle };
}

/** Seen from above, departments run clockwise in the order work moves through them. */
export const departmentAngle = (id: DepartmentId) => ((-120 + departments.findIndex((item) => item.id === id) * (360 / departments.length)) * Math.PI) / 180;

const deskSpots: Record<number, { radius: number; offset: number }[]> = {
  1: [{ radius: 7, offset: 0 }],
  2: [{ radius: 7.1, offset: -12 }, { radius: 7.1, offset: 12 }],
  3: [{ radius: 5.9, offset: 0 }, { radius: 8.1, offset: -13 }, { radius: 8.1, offset: 13 }],
  4: [{ radius: 6.2, offset: -11 }, { radius: 6.2, offset: 11 }, { radius: 8.5, offset: -13.5 }, { radius: 8.5, offset: 13.5 }],
};

export const deskPlacement = Object.fromEntries(
  agents.map((agent) => {
    const team = agentsOf(agent.departmentId);
    const spot = deskSpots[team.length]![team.indexOf(agent)]!;
    return [agent.id, place(departmentAngle(agent.departmentId) + (spot.offset * Math.PI) / 180, spot.radius)];
  }),
) as Record<AgentId, Placement>;
