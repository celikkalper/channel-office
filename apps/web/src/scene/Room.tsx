import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { Color, ExtrudeGeometry, Shape } from 'three';
import type { Department, DepartmentId } from '../domain/types';
import { departmentAngle, place, rooms } from './layout';
import { sceneTheme, type TimeOfDay } from './theme';

function ringSector(inner: number, outer: number, center: number, half: number, height: number) {
  const shape = new Shape();
  shape.absarc(0, 0, outer, center - half, center + half, false);
  shape.absarc(0, 0, inner, center + half, center - half, true);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 40 });
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

interface RoomProps {
  department: Department;
  time: TimeOfDay;
  onFocus: () => void;
}

export function Room({ department, time, onFocus }: RoomProps) {
  const theme = sceneTheme[time];
  const angle = departmentAngle(department.id);
  const floor = useMemo(() => ringSector(rooms.inner, rooms.outer, angle, rooms.halfAngle, 0.5), [angle]);
  const carpet = useMemo(() => ringSector(rooms.inner + 0.45, rooms.outer - 0.55, angle, rooms.halfAngle * 0.91, 0.02), [angle]);
  const wall = useMemo(() => ringSector(rooms.outer - 0.16, rooms.outer, angle, rooms.halfAngle, 1.05), [angle]);
  const carpetColor = useMemo(() => `#${new Color(theme.wood).lerp(new Color(department.color), theme.carpet).getHexString()}`, [theme, department.color]);
  const trim = useMemo(() => ringSector(rooms.outer - 0.24, rooms.outer + 0.06, angle, rooms.halfAngle, 0.12), [angle]);
  const focus = (event: ThreeEvent<MouseEvent>) => { event.stopPropagation(); onFocus(); };

  return (
    <group>
      <mesh geometry={floor} receiveShadow onClick={focus}>
        <meshStandardMaterial color={theme.wood} roughness={0.85} />
      </mesh>
      <mesh geometry={carpet} position-y={0.025} receiveShadow onClick={focus}>
        <meshStandardMaterial color={carpetColor} roughness={1} />
      </mesh>
      <mesh geometry={wall} position-y={1.05} castShadow receiveShadow>
        <meshStandardMaterial color={theme.wall} roughness={0.9} transparent opacity={time === 'day' ? 0.92 : 0.8} />
      </mesh>
      <mesh geometry={trim} position-y={1.16}>
        <meshStandardMaterial color={department.color} emissive={department.color} emissiveIntensity={time === 'night' ? 0.55 : 0.1} />
      </mesh>
      <Props id={department.id} color={department.color} angle={angle} />
    </group>
  );
}

const dark = '#2a3c42';
const paper = '#fff8ea';

function Box({ at, size, color, glow = 0, turn = 0 }: { at: [number, number, number]; size: [number, number, number]; color: string; glow?: number; turn?: number }) {
  return (
    <mesh position={at} rotation-z={turn} castShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} roughness={0.8} />
    </mesh>
  );
}

/** One prop that tells what each room does. Local -z faces the centre. */
function Props({ id, color, angle }: { id: DepartmentId; color: string; angle: number }) {
  const spot = place(angle, 9.45);
  return (
    <group position={spot.position} rotation-y={spot.rotationY}>
      {id === 'strategy' && (
        <>
          <Box at={[0, 1.35, 0.3]} size={[2.5, 1.5, 0.08]} color="#c79a63" />
          {[[-0.85, 1.7, '#ffe08a'], [-0.25, 1.35, '#ff9d8c'], [0.4, 1.75, '#a6e3d0'], [0.9, 1.3, '#ffe08a'], [-0.8, 1.05, '#b9d4ff'], [0.35, 1, '#ffffff']].map(([x, y, tint]) => (
            <Box key={`${x}${y}`} at={[x as number, y as number, 0.23]} size={[0.38, 0.32, 0.03]} color={tint as string} turn={(x as number) * 0.12} />
          ))}
        </>
      )}
      {id === 'content' && (
        <>
          <Box at={[0, 1, 0.35]} size={[2.4, 2, 0.12]} color="#9a7049" />
          {[0.12, 0.72, 1.32, 1.94].map((y) => <Box key={y} at={[0, y, 0.12]} size={[2.4, 0.07, 0.42]} color="#b98957" />)}
          {Array.from({ length: 27 }, (_, n) => {
            const height = 0.32 + ((n * 7) % 5) * 0.035;
            return <Box key={n} at={[-1.04 + (n % 9) * 0.26, 0.16 + Math.floor(n / 9) * 0.6 + height / 2, 0.1]} size={[0.15, height, 0.28]} color={['#4a86e8', '#f5f1e6', '#e2725b', '#2f4f6b', '#f0ab2e'][(n * 3) % 5]!} />;
          })}
        </>
      )}
      {id === 'production' && (
        <>
          {[-0.28, 0.28].map((x) => <Box key={x} at={[x, 0.6, 0]} size={[0.06, 1.25, 0.06]} color={dark} turn={x * 0.7} />)}
          <Box at={[0, 1.42, 0]} size={[0.5, 0.44, 0.75]} color={dark} />
          <mesh position={[0, 1.42, -0.5]} rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.2, 0.15, 0.32, 20]} />
            <meshStandardMaterial color="#16242a" />
          </mesh>
          {[-0.17, 0.2].map((z) => (
            <mesh key={z} position={[0, 1.86, z]} rotation-z={Math.PI / 2} castShadow>
              <cylinderGeometry args={[0.22, 0.22, 0.1, 22]} />
              <meshStandardMaterial color={color} />
            </mesh>
          ))}
          {[-1.35, 1.35].map((x) => (
            <group key={x}>
              <Box at={[x, 0.8, 0.2]} size={[0.06, 1.6, 0.06]} color={dark} />
              <Box at={[x, 1.75, 0.15]} size={[0.75, 0.62, 0.14]} color="#fff3d0" glow={0.75} />
            </group>
          ))}
        </>
      )}
      {id === 'design' && (
        <>
          {[-0.5, 0.5].map((x) => <Box key={x} at={[x, 0.95, 0.15]} size={[0.07, 2, 0.07]} color="#9a7049" turn={x * -0.25} />)}
          <Box at={[0, 1.35, 0]} size={[1.9, 1.1, 0.08]} color={paper} />
          {[-0.06, 0.06].map((z) => (
            <group key={z}>
              <Box at={[-0.5, 1.38, z]} size={[0.6, 0.75, 0.03]} color={color} />
              <Box at={[0.35, 1.55, z]} size={[0.75, 0.2, 0.03]} color={dark} />
              <Box at={[0.22, 1.25, z]} size={[0.5, 0.14, 0.03]} color="#f0ab2e" />
            </group>
          ))}
          {['#f0ab2e', '#4a86e8', '#2fa583', '#ec7fb4'].map((tint, n) => (
            <mesh key={tint} position={[1.35 + (n % 2) * 0.38, 0.2, n > 1 ? 0.2 : -0.2]} castShadow>
              <cylinderGeometry args={[0.16, 0.16, 0.36, 16]} />
              <meshStandardMaterial color={tint} />
            </mesh>
          ))}
        </>
      )}
      {id === 'social' && (
        <>
          <Box at={[0, 1.35, 0]} size={[1.35, 2.5, 0.16]} color={dark} />
          {[-1, 1].map((side) => (
            <group key={side} rotation-y={side > 0 ? 0 : Math.PI}>
              {Array.from({ length: 9 }, (_, n) => <Box key={n} at={[-0.38 + (n % 3) * 0.38, 1.95 - Math.floor(n / 3) * 0.5, 0.1]} size={[0.34, 0.45, 0.03]} color={[color, paper, '#f0ab2e', '#4a86e8', color, '#ec7fb4', paper, '#2fa583', color][n]!} glow={0.2} />)}
            </group>
          ))}
        </>
      )}
      {id === 'publishing' && (
        <>
          <Box at={[0, 0.45, 0]} size={[0.14, 0.9, 0.14]} color={dark} />
          <Box at={[0, 1.5, 0]} size={[2.3, 1.3, 0.14]} color={dark} />
          {[-1, 1].map((side) => (
            <group key={side} rotation-y={side > 0 ? 0 : Math.PI}>
              <mesh position={[0, 1.5, 0.08]}>
                <planeGeometry args={[2.14, 1.14]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.45} />
              </mesh>
              <mesh position={[0, 1.5, 0.1]}>
                <circleGeometry args={[0.36, 3]} />
                <meshBasicMaterial color={paper} />
              </mesh>
            </group>
          ))}
        </>
      )}
      {id === 'analysis' && (
        <>
          <Box at={[0, 0.08, 0]} size={[2.5, 0.16, 0.6]} color={dark} />
          {[0.5, 0.85, 0.7, 1.25, 1.75].map((height, n) => <Box key={n} at={[-0.96 + n * 0.48, 0.16 + height / 2, 0]} size={[0.32, height, 0.32]} color={n === 4 ? '#f0ab2e' : color} glow={0.25} />)}
        </>
      )}
      <Plant x={-2.3} />
      <Plant x={2.3} />
    </group>
  );
}

function Plant({ x }: { x: number }) {
  return (
    <group position={[x, 0, -0.2]}>
      <mesh position-y={0.2} castShadow>
        <cylinderGeometry args={[0.22, 0.17, 0.4, 14]} />
        <meshStandardMaterial color="#e9ded0" />
      </mesh>
      {[[0, 0.75, 0, 0.3], [0.17, 0.58, 0.1, 0.22], [-0.16, 0.6, -0.08, 0.23]].map(([px, py, pz, size]) => (
        <mesh key={px} position={[px!, py!, pz!]} castShadow>
          <icosahedronGeometry args={[size!, 1]} />
          <meshStandardMaterial color="#3f8f5f" flatShading />
        </mesh>
      ))}
    </group>
  );
}
