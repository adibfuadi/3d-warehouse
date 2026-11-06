import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useWarehouse } from '../store/useWarehouse';
import { FORKLIFT_STATUS_COLOR, STATUS } from './palette';
import { titleCase } from '../ui/format';
import { Selectable } from './Selectable';

export function Forklift({ id }: { id: string }) {
  const f = useWarehouse((s) => s.forklifts.find((x) => x.id === id)!);
  const ref = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const forks = useRef<THREE.Group>(null);
  const initialised = useRef(false);

  useFrame((_, delta) => {
    const g = ref.current;
    if (!g || !body.current || !forks.current) return;
    const tx = f.position[0];
    const tz = f.position[1];
    if (!initialised.current) {
      g.position.set(tx, 0, tz);
      initialised.current = true;
    }
    // Data updates at 5 Hz; smooth between samples and face the direction of travel.
    const dx = tx - g.position.x;
    const dz = tz - g.position.z;
    const k = 1 - Math.exp(-delta * 10);
    g.position.x += dx * k;
    g.position.z += dz * k;
    if (Math.hypot(dx, dz) > 0.05) {
      const heading = Math.atan2(dx, dz);
      let diff = heading - body.current.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      body.current.rotation.y += diff * Math.min(1, delta * 8);
    }
    // Raise the forks while working at a rack.
    const forkY = f.status === 'working' ? 1.2 : 0.15;
    forks.current.position.y += (forkY - forks.current.position.y) * k;
  });

  const statusColor = FORKLIFT_STATUS_COLOR[f.status];
  const lowBattery = f.battery < 25;

  return (
    <group ref={ref}>
      <Selectable kind="forklift" id={id} label={f.code} sublabel={f.task?.label ?? titleCase(f.status)} ringRadius={1.3} labelHeight={3.2}>
        <group ref={body}>
          <mesh position={[0, 0.55, -0.2]} castShadow>
            <boxGeometry args={[1, 0.7, 1.4]} />
            <meshStandardMaterial color="#facc15" roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.15, -0.45]} castShadow>
            <boxGeometry args={[0.9, 0.5, 0.7]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
          {/* Overhead guard */}
          <mesh position={[0, 1.95, -0.2]}>
            <boxGeometry args={[1, 0.06, 1.1]} />
            <meshStandardMaterial color="#111827" />
          </mesh>
          {[-0.45, 0.45].map((x) =>
            [-0.7, 0.3].map((z) => (
              <mesh key={`${x}${z}`} position={[x, 1.25, z]}>
                <boxGeometry args={[0.06, 1.4, 0.06]} />
                <meshStandardMaterial color="#111827" />
              </mesh>
            )),
          )}
          {/* Mast */}
          <mesh position={[0, 1.1, 0.6]} castShadow>
            <boxGeometry args={[0.8, 2.2, 0.1]} />
            <meshStandardMaterial color="#374151" />
          </mesh>
          <group ref={forks} position={[0, 0.15, 0]}>
            {[-0.25, 0.25].map((x) => (
              <mesh key={x} position={[x, 0, 1.1]}>
                <boxGeometry args={[0.12, 0.05, 1]} />
                <meshStandardMaterial color="#9ca3af" metalness={0.7} />
              </mesh>
            ))}
            {f.task?.type === 'putaway' && f.status !== 'working' && (
              <mesh position={[0, 0.35, 1.1]} castShadow>
                <boxGeometry args={[0.8, 0.6, 0.8]} />
                <meshStandardMaterial color="#a16207" />
              </mesh>
            )}
          </group>
          {/* Beacon */}
          <mesh position={[0, 2.08, -0.5]}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshStandardMaterial
              color={lowBattery ? STATUS.bad : statusColor}
              emissive={lowBattery ? STATUS.bad : statusColor}
              emissiveIntensity={2}
            />
          </mesh>
        </group>
      </Selectable>
    </group>
  );
}
