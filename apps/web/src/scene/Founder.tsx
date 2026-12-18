import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, ExtrudeGeometry, Path, Shape, Vector3, type Group, type MeshStandardMaterial } from 'three';
import type { AgentId } from '../domain/types';
import { deskPlacement, rooms } from './layout';
import { glowTexture } from './textures';
import { founderColor, sceneTheme, type TimeOfDay } from './theme';

interface FounderRoomProps {
  waiting: boolean;
  time: TimeOfDay;
  calm: boolean;
  onOpen: () => void;
}

export function FounderRoom({ waiting, time, calm, onOpen }: FounderRoomProps) {
  const theme = sceneTheme[time];
  const lamp = useRef<MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    if (!lamp.current) return;
    lamp.current.emissiveIntensity = waiting ? (calm ? 1.6 : 1.5 + Math.sin(clock.elapsedTime * 3.4) * 0.7) : 0.08;
  });

  return (
    <group onClick={(event) => { event.stopPropagation(); onOpen(); }}>
      <mesh position-y={0.02} receiveShadow>
        <cylinderGeometry args={[rooms.founder, rooms.founder, 0.3, 64]} />
        <meshStandardMaterial color={theme.wood} roughness={0.8} />
      </mesh>
      <mesh position-y={0.18} receiveShadow>
        <cylinderGeometry args={[rooms.founder - 0.45, rooms.founder - 0.45, 0.02, 64]} />
        <meshStandardMaterial color={time === 'day' ? '#37565e' : '#24444d'} roughness={1} />
      </mesh>
      {waiting && (
        <mesh position-y={0.22} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[7, 7]} />
          <meshBasicMaterial map={glowTexture()} color={founderColor} transparent opacity={time === 'night' ? 0.85 : 0.55} depthWrite={false} blending={time === 'night' ? AdditiveBlending : undefined} />
        </mesh>
      )}

      <mesh position={[0, 0.95, -0.15]} castShadow receiveShadow>
        <cylinderGeometry args={[1.15, 1.15, 0.1, 48]} />
        <meshStandardMaterial color={theme.desk} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.55, -0.15]} castShadow>
        <cylinderGeometry args={[0.14, 0.5, 0.74, 24]} />
        <meshStandardMaterial color="#2a3c42" />
      </mesh>
      {[-0.4, 0, 0.4].map((x, n) => (
        <mesh key={x} position={[x, 1.02, -0.2 + Math.abs(x) * 0.3]} rotation-y={-x * 0.8} castShadow>
          <boxGeometry args={[0.3, 0.02 + n * 0.015, 0.42]} />
          <meshStandardMaterial color={['#fff8ea', '#f0ab2e', '#fff8ea'][n]} />
        </mesh>
      ))}

      <group position={[0, 0.18, 1.5]}>
        <mesh position-y={0.5} castShadow><boxGeometry args={[0.85, 0.16, 0.75]} /><meshStandardMaterial color={founderColor} roughness={0.85} /></mesh>
        <mesh position={[0, 0.98, 0.36]} rotation-x={0.12} castShadow><boxGeometry args={[0.85, 0.95, 0.14]} /><meshStandardMaterial color={founderColor} roughness={0.85} /></mesh>
        <mesh position-y={0.22}><cylinderGeometry args={[0.06, 0.32, 0.42, 16]} /><meshStandardMaterial color="#2a3c42" /></mesh>
      </group>

      <mesh position-y={3.1} rotation-x={Math.PI / 2}>
        <torusGeometry args={[1.15, 0.085, 16, 64]} />
        <meshStandardMaterial ref={lamp} color={waiting ? founderColor : theme.wall} emissive={founderColor} emissiveIntensity={0} />
      </mesh>
      {[0, 1, 2].map((n) => {
        const angle = (n / 3) * Math.PI * 2 + 0.5;
        return (
          <mesh key={n} position={[Math.cos(angle) * 1.15, 1.65, Math.sin(angle) * 1.15 - 0.02]}>
            <cylinderGeometry args={[0.02, 0.02, 2.95]} />
            <meshStandardMaterial color="#2a3c42" />
          </mesh>
        );
      })}

    </group>
  );
}

function reelGeometry() {
  const shape = new Shape();
  shape.absarc(0, 0, 0.52, 0, Math.PI * 2, false);
  for (let n = 0; n < 5; n += 1) {
    const hole = new Path();
    const angle = (n / 5) * Math.PI * 2;
    hole.absarc(Math.cos(angle) * 0.3, Math.sin(angle) * 0.3, 0.12, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const geometry = new ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 28 });
  geometry.translate(0, 0, -0.08);
  return geometry;
}

/** The job itself: floats over the active agent, and in the Founder's Room while waiting for approval. */
export function JobReel({ agentIds, calm }: { agentIds: AgentId[]; calm: boolean }) {
  const reel = useRef<Group>(null);
  const geometry = useMemo(reelGeometry, []);
  const target = useMemo(() => new Vector3(), []);

  useFrame(({ clock }, delta) => {
    if (!reel.current) return;
    if (agentIds.length) {
      target.set(0, 0, 0);
      for (const id of agentIds) target.add(new Vector3(...deskPlacement[id].position));
      target.divideScalar(agentIds.length);
      target.y = 2.75;
    } else {
      target.set(0, 2.05, -0.15);
    }
    const distance = Math.hypot(target.x - reel.current.position.x, target.z - reel.current.position.z);
    const lift = Math.min(distance * 0.22, 1.4);
    const step = calm ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * 2.6);
    reel.current.position.x += (target.x - reel.current.position.x) * step;
    reel.current.position.z += (target.z - reel.current.position.z) * step;
    reel.current.position.y += (target.y + lift - reel.current.position.y) * step;
    if (!calm) {
      reel.current.rotation.y = clock.elapsedTime * 0.7;
      reel.current.rotation.z = -clock.elapsedTime * 1.3;
    }
  });

  return (
    <group ref={reel} position={[0, 2.05, -0.15]}>
      <mesh geometry={geometry} castShadow>
        <meshStandardMaterial color="#fff8ea" metalness={0.15} roughness={0.35} emissive="#ffd27a" emissiveIntensity={0.35} />
      </mesh>
    </group>
  );
}
