import { useFrame } from '@react-three/fiber';
import { useMemo, type RefObject } from 'react';
import { Vector3 } from 'three';
import { t } from '../i18n/strings';
import { agents, agentsOf, departments, getAgent } from '../domain/catalog';
import type { OfficeState } from '../domain/officeState';
import type { AgentId, DepartmentId } from '../domain/types';
import { deskPlacement, departmentAngle, place, rooms } from './layout';

type Anchor = [number, number, number];

/** Labels are plain HTML over the scene; each is tied to one of these anchor points. */
const anchors: Record<string, Anchor> = {
  founder: [0, 0.3, 3.6],
  ...Object.fromEntries(departments.map(({ id }) => {
    const angle = departmentAngle(id);
    const isFront = Math.sin(angle) > 0.5;
    return [id, place(angle, rooms.outer + (isFront ? 0.5 : 0.1), isFront ? -0.3 : 2.5).position];
  })),
  ...Object.fromEntries(agents.map(({ id }) => [id, [deskPlacement[id].position[0], 2.15, deskPlacement[id].position[2]]])),
};

export function LabelProjector({ layer }: { layer: RefObject<HTMLDivElement | null> }) {
  const point = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const element of layer.current?.children ?? []) {
      if (!(element instanceof HTMLElement)) continue;
      point.set(...anchors[element.dataset.anchor!]!).project(camera);
      const visible = point.z < 1 && Math.abs(point.x) < 1.05 && Math.abs(point.y) < 1.05;
      element.style.visibility = visible ? 'visible' : 'hidden';
      const margin = element.offsetWidth / 2 + 6;
      const x = Math.min(Math.max((point.x * 0.5 + 0.5) * size.width, margin), size.width - margin);
      // The same above and below: the stage panel would cut a label at the lower edge.
      const high = element.offsetHeight / 2 + 8;
      const y = Math.min(Math.max((0.5 - point.y * 0.5) * size.height, high), size.height - high);
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  });
  return null;
}

interface LabelsProps {
  layer: RefObject<HTMLDivElement | null>;
  office: OfficeState;
  focus: DepartmentId | null;
  selected: AgentId | null;
  hovered: AgentId | null;
  onFocus: (id: DepartmentId | null) => void;
  onOpenApproval: () => void;
}

/** The room-label, desk-label and founder-label names are used by the website's own style sheet, which shows the same scene without Tailwind. */
const label = 'invisible absolute top-0 left-0 rounded-md border border-border bg-card whitespace-nowrap text-foreground';

export function Labels({ layer, office, focus, selected, hovered, onFocus, onOpenApproval }: LabelsProps) {
  const waiting = office.approval !== null;
  const named = agents.filter(({ id, departmentId }) => focus === departmentId || hovered === id || selected === id || office.agents[id].status !== 'idle');
  return (
    <div className="labels pointer-events-none absolute inset-0 overflow-hidden" ref={layer}>
      {departments.map((department) => {
        const busy = agentsOf(department.id).filter((agent) => office.agents[agent.id].status === 'working').length;
        const focused = focus === department.id;
        return (
          <button key={department.id} type="button" data-anchor={department.id} className={`room-label pointer-events-auto flex min-h-7 cursor-pointer items-center gap-1.5 px-2 text-xs font-bold hover:border-foreground aria-pressed:ring-2 aria-pressed:ring-dept lg:px-2.5 lg:text-[13px] ${label}`} aria-pressed={focused}
            onClick={() => onFocus(focused ? null : department.id)} style={{ '--dept': department.color } as React.CSSProperties}>
            <i aria-hidden="true" className="size-2.5 flex-none rounded-[3px] bg-dept" />{department.name}{busy > 0 && <b className="hidden font-semibold text-work sm:inline">{t().working(busy)}</b>}
          </button>
        );
      })}
      {named.map(({ id }) => (
        <span key={id} data-anchor={id} className={`desk-label is-${office.agents[id].status} z-1 px-2 py-0.5 text-xs font-semibold ${label} ${office.agents[id].status === 'working' ? 'border-transparent! bg-busy! text-busy-ink!' : ''}`}>{getAgent(id).name}</span>
      ))}
      <button type="button" data-anchor="founder" className={`founder-label pointer-events-auto z-2 min-h-8 cursor-pointer px-3 text-[13px] font-bold ${label} ${waiting ? 'border-transparent! bg-primary! text-primary-foreground!' : 'hover:border-foreground'}`} data-waiting={waiting} onClick={onOpenApproval}>
        {waiting ? t().waitingForYou : t().founderRoom}
      </button>
    </div>
  );
}
