import { Text } from '@react-three/drei';
import { Suspense } from 'react';
import { useWarehouse } from '../store/useWarehouse';
import { DOCK_STATUS_COLOR } from './palette';
import { MapPin } from './Props';
import { Selectable } from './Selectable';
import { useSiteStyle } from './siteStyles';

const DOOR_W = 4;
const DOOR_H = 4.4;
const SLATS = 9;

/** Roll-up dock door on the east wall, with leveler, canopy and status light. */
export function Dock({ id }: { id: string }) {
  const dock = useWarehouse((s) => s.docks.find((d) => d.id === id)!);
  const color = DOCK_STATUS_COLOR[dock.status];
  // Frame and canopy follow the site's architecture.
  const style = useSiteStyle(dock.siteId);
  const [x, z] = dock.position;
  const open = dock.status === 'occupied';
  // Raised door shows only a band of slats at the top.
  const doorH = open ? 1.2 : DOOR_H - 0.2;
  const slats = Math.max(1, Math.round((doorH / DOOR_H) * SLATS));

  return (
    <group position={[x, 0, z]}>
      <Selectable kind="dock" id={id} label={`Dock ${dock.code}`} sublabel={dock.status === 'occupied' ? 'In use' : dock.status === 'available' ? 'Available' : 'Maintenance'} ringRadius={2.8} labelHeight={7.6}>
        {/* Dark opening behind the door */}
        <mesh position={[0.05, DOOR_H / 2, 0]}>
          <boxGeometry args={[0.1, DOOR_H, DOOR_W]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        {/* Slatted roll-up door */}
        <group position={[0.2, DOOR_H - doorH / 2, 0]}>
          <mesh>
            <boxGeometry args={[0.1, doorH, DOOR_W - 0.2]} />
            <meshStandardMaterial color="#dfe6f3" roughness={0.6} />
          </mesh>
          {Array.from({ length: slats }, (_, i) => (
            <mesh key={i} position={[0.06, doorH / 2 - (i + 0.5) * (doorH / slats), 0]}>
              <boxGeometry args={[0.02, 0.05, DOOR_W - 0.3]} />
              <meshStandardMaterial color="#b9c4d8" />
            </mesh>
          ))}
        </group>
        {/* Blue frame */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[0.25, DOOR_H / 2, side * (DOOR_W / 2 + 0.15)]} castShadow>
            <boxGeometry args={[0.3, DOOR_H, 0.3]} />
            <meshStandardMaterial color={style.trim} />
          </mesh>
        ))}
        <mesh position={[0.25, DOOR_H + 0.15, 0]} castShadow>
          <boxGeometry args={[0.3, 0.3, DOOR_W + 0.6]} />
          <meshStandardMaterial color={style.trim} />
        </mesh>
        {/* Canopy */}
        <mesh position={[1.1, DOOR_H + 0.9, 0]} rotation={[0, 0, -0.18]} castShadow>
          <boxGeometry args={[2.2, 0.14, DOOR_W + 1.2]} />
          <meshStandardMaterial color={style.roofColor} />
        </mesh>
        {/* Status light on the frame */}
        <mesh position={[0.45, DOOR_H + 0.15, DOOR_W / 2 + 0.6]}>
          <boxGeometry args={[0.15, 0.4, 0.4]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} />
        </mesh>
        {/* Dock leveler and bumpers */}
        <mesh position={[0.9, 0.55, 0]} receiveShadow castShadow>
          <boxGeometry args={[1.8, 1.1, DOOR_W]} />
          <meshStandardMaterial color="#cbd3e1" />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[1.85, 0.75, side * 1.5]}>
            <boxGeometry args={[0.2, 0.5, 0.35]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
        ))}
        <Suspense fallback={null}>
          <Text position={[0.42, DOOR_H + 0.15, 0]} rotation={[0, Math.PI / 2, 0]} fontSize={0.26} color="#ffffff" fontWeight={700}>
            {dock.code}
          </Text>
        </Suspense>
        {open && <MapPin position={[1.6, DOOR_H + 1.6, 0]} color={style.roofColor} />}
      </Selectable>
    </group>
  );
}
