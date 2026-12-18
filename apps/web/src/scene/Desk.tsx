import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, Color, type Group } from 'three';
import { agents, getDepartment } from '../domain/catalog';
import type { Agent, AgentStatus } from '../domain/types';
import { deskPlacement } from './layout';
import { glowTexture } from './textures';
import { sceneTheme, statusColor, type TimeOfDay } from './theme';

const skins = ['#f0c9a4', '#c98f65', '#8a5a3c', '#e3b088', '#a8734d'];
const hairs = ['#2b211d', '#5b3a26', '#171717', '#a5672f', '#3b3b46'];

interface DeskProps {
  agent: Agent;
  status: AgentStatus;
  selected: boolean;
  time: TimeOfDay;
  calm: boolean;
  onSelect: () => void;
  onHover: (hovered: boolean) => void;
}

export function Desk({ agent, status, selected, time, calm, onSelect, onHover }: DeskProps) {
  const placement = deskPlacement[agent.id];
  const index = agents.indexOf(agent);
  const theme = sceneTheme[time];
  const person = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const shirt = useMemo(() => {
    const color = new Color(getDepartment(agent.departmentId).color);
    return `#${color.offsetHSL(0, 0, [0, 0.1, -0.1][index % 3]!).getHexString()}`;
  }, [agent.departmentId, index]);
  const active = status !== 'idle';
  const light = statusColor[status];

  useFrame(({ clock }) => {
    if (!person.current || !leftArm.current || !rightArm.current) return;
    const t = calm ? 0 : clock.elapsedTime + index * 1.7;
    const typing = status === 'working' && !calm;
    person.current.position.y = Math.sin(t * 1.6) * 0.012;
    person.current.rotation.y = typing ? 0 : Math.sin(t * 0.45) * 0.28;
    leftArm.current.rotation.x = typing ? Math.sin(t * 13) * 0.1 : 0;
    rightArm.current.rotation.x = typing ? Math.cos(t * 11) * 0.1 : 0;
  });

  const select = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect();
  };

  return (
    <group
      position={placement.position}
      rotation-y={placement.rotationY}
      onClick={select}
      onPointerOver={(event) => { event.stopPropagation(); onHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { onHover(false); document.body.style.cursor = ''; }}
    >
      {(active || selected) && (
        <mesh position={[0, 0.035, 0.2]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[4.1, 4.1]} />
          <meshBasicMaterial map={glowTexture()} color={active ? light : '#ffffff'} transparent opacity={active ? theme.glow : 0.35} depthWrite={false} blending={time === 'night' ? AdditiveBlending : undefined} />
        </mesh>
      )}

      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.75, 0.08, 0.85]} />
        <meshStandardMaterial color={theme.desk} roughness={0.7} />
      </mesh>
      {[-0.78, 0.78].map((x) => (
        <mesh key={x} position={[x, 0.36, 0]} castShadow>
          <boxGeometry args={[0.07, 0.72, 0.72]} />
          <meshStandardMaterial color="#3a4a4e" />
        </mesh>
      ))}

      <mesh position={[-0.12, 1.17, -0.22]} castShadow>
        <boxGeometry args={[0.86, 0.54, 0.05]} />
        <meshStandardMaterial color="#22343a" roughness={0.5} />
      </mesh>
      <mesh position={[-0.12, 1.17, -0.19]}>
        <planeGeometry args={[0.78, 0.46]} />
        <meshStandardMaterial color={active ? '#eafcff' : '#35505a'} emissive={active ? '#bfeeff' : '#000000'} emissiveIntensity={active ? 0.9 : 0} />
      </mesh>
      <mesh position={[-0.12, 0.85, -0.22]}>
        <boxGeometry args={[0.1, 0.16, 0.06]} />
        <meshStandardMaterial color="#22343a" />
      </mesh>
      <mesh position={[-0.12, 0.79, 0.17]}>
        <boxGeometry args={[0.6, 0.03, 0.2]} />
        <meshStandardMaterial color="#53686d" />
      </mesh>

      <mesh position={[0.66, 1, -0.22]}>
        <cylinderGeometry args={[0.02, 0.02, 0.45]} />
        <meshStandardMaterial color="#3a4a4e" />
      </mesh>
      <mesh position={[0.66, 1.28, -0.22]}>
        <sphereGeometry args={[0.15, 20, 14]} />
        <meshStandardMaterial color={light} emissive={light} emissiveIntensity={active ? 1.5 : 0.05} />
      </mesh>

      <group ref={person}>
        <mesh position={[0, 0.48, 0.92]} castShadow>
          <cylinderGeometry args={[0.31, 0.27, 0.1, 20]} />
          <meshStandardMaterial color="#33474d" />
        </mesh>
        <mesh position={[0, 0.24, 0.92]}>
          <cylinderGeometry args={[0.04, 0.2, 0.44, 12]} />
          <meshStandardMaterial color="#33474d" />
        </mesh>
        <mesh position={[0, 0.87, 0.9]} castShadow>
          <capsuleGeometry args={[0.24, 0.36, 6, 16]} />
          <meshStandardMaterial color={shirt} roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.42, 0.88]} castShadow>
          <sphereGeometry args={[0.215, 24, 18]} />
          <meshStandardMaterial color={skins[index % skins.length]} roughness={0.8} />
        </mesh>
        <mesh position={[0, 1.475, 0.915]} rotation-x={0.42} castShadow>
          <sphereGeometry args={[0.235, 24, 14, 0, Math.PI * 2, 0, Math.PI / (index % 2 ? 1.75 : 2.1)]} />
          <meshStandardMaterial color={hairs[(index * 3) % hairs.length]} roughness={0.9} />
        </mesh>
        {([[-0.27, leftArm], [0.27, rightArm]] as const).map(([x, arm]) => (
          <group key={x} ref={arm} position={[x, 1.02, 0.86]}>
            <mesh position={[x * -0.16, -0.13, -0.25]} rotation-x={1.12} castShadow>
              <capsuleGeometry args={[0.07, 0.46, 4, 10]} />
              <meshStandardMaterial color={shirt} roughness={0.85} />
            </mesh>
          </group>
        ))}
      </group>

    </group>
  );
}
