import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Vector3, type PerspectiveCamera } from 'three';
import { agents, departments } from '../domain/catalog';
import type { OfficeState } from '../domain/officeState';
import type { AgentId, DepartmentId } from '../domain/types';
import { Desk } from './Desk';
import { FounderRoom, JobReel } from './Founder';
import { LabelProjector, Labels } from './Labels';
import { departmentAngle, place, rooms } from './layout';
import { Room } from './Room';
import { sceneTheme, type TimeOfDay } from './theme';

interface OfficeSceneProps {
  office: OfficeState;
  time: TimeOfDay;
  calm: boolean;
  /** Small screens: the page scrolls over the scene, so it is not turned by touch. */
  still: boolean;
  /** Stops drawing, e.g. while the scene is out of view. */
  paused?: boolean;
  focus: DepartmentId | null;
  selected: AgentId | null;
  onFocus: (id: DepartmentId | null) => void;
  onSelect: (id: AgentId) => void;
  onOpenApproval: () => void;
}

export function OfficeScene({ office, time, calm, still, paused = false, focus, selected, onFocus, onSelect, onOpenApproval }: OfficeSceneProps) {
  const theme = sceneTheme[time];
  const workingIds = agents.filter((agent) => office.agents[agent.id].status !== 'idle').map((agent) => agent.id);

  const layer = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<AgentId | null>(null);

  return (
    <>
    <Canvas frameloop={paused ? 'never' : 'always'} shadows="percentage" dpr={[1, 2]} camera={{ fov: 30, position: [0, 24, 30], near: 1, far: 140 }} onPointerMissed={() => onFocus(null)}>
      <color attach="background" args={[theme.background]} />
      <hemisphereLight args={[theme.sky, theme.ground, theme.hemisphere]} />
      <directionalLight
        position={[-11, 19, 9]} intensity={theme.sun} color={theme.sunColor} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
        shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={13} shadow-camera-bottom={-13} shadow-camera-far={50}
      />
      <CameraRig focus={focus} calm={calm} still={still} />
      <LabelProjector layer={layer} />

      <mesh position-y={-0.2} receiveShadow>
        <cylinderGeometry args={[rooms.inner + 0.12, rooms.inner + 0.12, 0.34, 72]} />
        <meshStandardMaterial color={theme.corridor} roughness={0.95} />
      </mesh>
      {departments.map((department) => (
        <Room
          key={department.id} department={department} time={time}
          onFocus={() => onFocus(focus === department.id ? null : department.id)}
        />
      ))}
      {agents.map((agent) => (
        <Desk
          key={agent.id} agent={agent} status={office.agents[agent.id].status} time={time} calm={calm}
          selected={selected === agent.id}
          onSelect={() => onSelect(agent.id)} onHover={(on) => setHovered(on ? agent.id : null)}
        />
      ))}
      <FounderRoom waiting={office.approval !== null} time={time} calm={calm} onOpen={onOpenApproval} />
      {office.jobTitle && <JobReel agentIds={workingIds} calm={calm} />}
    </Canvas>
    <Labels layer={layer} office={office} focus={focus} selected={selected} hovered={hovered} onFocus={onFocus} onOpenApproval={onOpenApproval} />
    </>
  );
}

function CameraRig({ focus, calm, still }: { focus: DepartmentId | null; calm: boolean; still: boolean }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const moving = useRef(true);
  const { camera, size } = useThree();
  // Room for the labels at the edges.
  const top = 22;
  const bottom = 36;
  const usable = Math.max(size.height - top - bottom, 160) / size.height;
  const aspect = size.width / size.height;

  useEffect(() => {
    const perspective = camera as PerspectiveCamera;
    perspective.setViewOffset(size.width, size.height, 0, (bottom - top) / 2, size.width, size.height);
    return () => perspective.clearViewOffset();
  }, [camera, size, top]);

  const goal = useMemo(() => {
    const far = Math.max(0.8 / usable, 1.28 / aspect);
    if (!focus) return { target: new Vector3(0, 0, 0.4), position: new Vector3(0, 27 * far, 30 * far) };
    const room = place(departmentAngle(focus), 7.4);
    const target = new Vector3(room.position[0], 0.7, room.position[2]);
    const near = Math.max(0.85 / usable, 1.25 / aspect);
    return { target, position: target.clone().add(new Vector3(room.position[0] * 0.25, 11 * near, 15.5 * near)) };
  }, [focus, aspect, usable]);

  useEffect(() => { moving.current = true; }, [goal]);

  useFrame((_, delta) => {
    if (!moving.current || !controls.current) return;
    const step = calm ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * 3.6);
    camera.position.lerp(goal.position, step);
    controls.current.target.lerp(goal.target, step);
    controls.current.update();
    if (camera.position.distanceTo(goal.position) < 0.05) moving.current = false;
  });

  return (
    <OrbitControls
      ref={controls} enabled={!still} enablePan={false} minDistance={9} maxDistance={90} minPolarAngle={0.25} maxPolarAngle={1.3}
      onStart={() => { moving.current = false; }}
    />
  );
}
