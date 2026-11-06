import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useWarehouse } from '../store/useWarehouse';
import { BRAND, CARRIER_COLOR, TRUCK_STATUS_COLOR } from './palette';
import { titleCase } from '../ui/format';
import { Selectable } from './Selectable';
import {
  headingOf,
  MODEL_OFFSET,
  navKey,
  navNodeFor,
  DESPAWN,
  OFF_MAP,
  SPAWN,
  restPose,
  route,
  TRAILER_LEN,
  type NavNode,
  type Waypoint,
} from './truckPlacement';

const DRIVE_SPEED = 11; // m/s, visual only
const REVERSE_SPEED = 3.5;
const TURN_SPEED = 1.8; // rad/s
/** Waypoints beyond this mean the truck is behind the data; it speeds up to catch up. */
const BACKLOG_OK = 4;
/** Trucks grow/shrink over this distance from the spawn points instead of popping. */
const FADE_DIST = 12;

const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 16).rotateX(Math.PI / 2);
const wheelMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 });
const WHEELS: [number, number][] = [1, 2, 6.2, 8.6].flatMap((x) => [
  [x, -1.15],
  [x, 1.15],
]) as [number, number][];

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Turn towards a heading at a capped rate, like a vehicle steering rather than snapping. */
function steer(current: number, goal: number, delta: number) {
  const err = wrapAngle(goal - current);
  return current + Math.sign(err) * Math.min(Math.abs(err), TURN_SPEED * delta);
}

export function Truck({ id }: { id: string }) {
  const truck = useWarehouse((s) => s.trucks.find((t) => t.id === id)!);
  const dockZ = useWarehouse((s) => s.docks.find((d) => d.id === truck.dockId)?.position[1]);
  const queueIndex = useWarehouse((s) =>
    s.trucks.filter((t) => t.siteId === truck.siteId && t.status === 'waiting').findIndex((t) => t.id === id),
  );
  // The stop this truck should be heading for, from its data; the view drives it there.
  const want = navNodeFor(truck, dockZ, queueIndex);
  const wantKey = navKey(want);

  const ref = useRef<THREE.Group>(null);
  const nav = useRef<{ node: NavNode | null; path: Waypoint[] }>({ node: null, path: [] });

  useEffect(() => {
    const g = ref.current;
    if (!g) return;
    const n = nav.current;
    if (n.node === null) {
      // First render: start parked wherever the data says, no drive-in.
      const pose = restPose(want);
      g.position.set(pose.p[0], 0, pose.p[1]);
      g.rotation.y = pose.heading;
      n.node = want;
      return;
    }
    // Queue the new leg after whatever is still being driven.
    n.path = [...n.path, ...route(n.node, want)];
    n.node = want;
    // `want` is fully described by its key.
  }, [wantKey]);

  useFrame((_, delta) => {
    const g = ref.current;
    const n = nav.current;
    if (!g || !n.node) return;

    if (n.path.length === 0) {
      if (n.node.kind === 'hidden' || n.node.kind === 'exit') {
        g.visible = false;
        g.position.set(OFF_MAP[0], 0, OFF_MAP[1]);
        return;
      }
      g.visible = true;
      g.rotation.y = steer(g.rotation.y, restPose(n.node).heading, delta);
      return;
    }

    g.visible = true;
    const wp = n.path[0];
    const dx = wp.p[0] - g.position.x;
    const dz = wp.p[1] - g.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) {
      n.path.shift();
      return;
    }
    // Face the direction of travel (trailer-first when reversing), slowing to a
    // crawl until roughly lined up so tight corners become a pivot, not a slide.
    const goal = headingOf(dx, dz) + (wp.reverse ? Math.PI : 0);
    g.rotation.y = steer(g.rotation.y, goal, delta);
    const align = Math.max(0, Math.cos(wrapAngle(goal - g.rotation.y)));
    const catchUp = 1 + Math.min(2, Math.max(0, n.path.length - BACKLOG_OK) * 0.5);
    const speed = (wp.reverse ? REVERSE_SPEED : DRIVE_SPEED) * catchUp * align ** 4;
    const step = Math.min(dist, speed * delta);
    g.position.x += (dx / dist) * step;
    g.position.z += (dz / dist) * step;
    const edge = Math.min(
      Math.hypot(g.position.x - SPAWN[0], g.position.z - SPAWN[1]),
      Math.hypot(g.position.x - DESPAWN[0], g.position.z - DESPAWN[1]),
    );
    g.scale.setScalar(Math.min(1, Math.max(0.05, edge / FADE_DIST)));
  });

  const stripe = CARRIER_COLOR[truck.carrier] ?? BRAND.blue;
  const statusColor = TRUCK_STATUS_COLOR[truck.status];
  const busy = truck.status === 'loading' || truck.status === 'unloading';

  return (
    <group ref={ref}>
      <Selectable kind="truck" id={id} label={truck.plate} sublabel={titleCase(truck.status)} ringRadius={5.2} labelHeight={5.2}>
        {/* Model is shifted so the selection ring sits under the middle of the rig */}
        <group position={[-MODEL_OFFSET, 0, 0]}>
          {/* White box trailer */}
          <mesh position={[TRAILER_LEN / 2, 2.15, 0]} castShadow receiveShadow>
            <boxGeometry args={[TRAILER_LEN, 2.8, 2.4]} />
            <meshStandardMaterial color="#ffffff" roughness={0.5} />
          </mesh>
          <mesh position={[TRAILER_LEN / 2, 0.86, 0]}>
            <boxGeometry args={[TRAILER_LEN, 0.22, 2.42]} />
            <meshStandardMaterial color={stripe} />
          </mesh>
          {/* Brand mark and name on both trailer sides */}
          {[-1, 1].map((side) => (
            <group key={side} position={[TRAILER_LEN / 2, 2.25, side * 1.211]} rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
              <mesh position={[-1.9, 0, 0]}>
                <planeGeometry args={[1.1, 1.1]} />
                <meshBasicMaterial color={BRAND.blue} />
              </mesh>
              <mesh position={[-1.9, 0, 0.01]} rotation={[0, 0, Math.PI / 4]}>
                <planeGeometry args={[0.5, 0.5]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              <Suspense fallback={null}>
                <Text position={[0.6, 0.1, 0.01]} fontSize={0.62} color={BRAND.blueDark} fontWeight={700} anchorX="center">
                  TrackHouse
                </Text>
                <Text position={[0.6, -0.45, 0.01]} fontSize={0.26} color="#64748b" anchorX="center">
                  {truck.carrier}
                </Text>
              </Suspense>
            </group>
          ))}
          {/* Blue cab */}
          <mesh position={[8.4, 1.6, 0]} castShadow>
            <boxGeometry args={[2, 2.4, 2.4]} />
            <meshStandardMaterial color={BRAND.blue} roughness={0.35} metalness={0.15} />
          </mesh>
          <mesh position={[8.15, 2.95, 0]} castShadow>
            <boxGeometry args={[1.5, 0.3, 2.3]} />
            <meshStandardMaterial color={BRAND.blueDark} />
          </mesh>
          <mesh position={[9.41, 2.05, 0]}>
            <boxGeometry args={[0.02, 0.9, 2.1]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.15} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[8.7, 2.05, side * 1.205]}>
              <boxGeometry args={[0.9, 0.8, 0.02]} />
              <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.15} />
            </mesh>
          ))}
          <mesh position={[9.42, 0.75, 0]}>
            <boxGeometry args={[0.06, 0.35, 2.3]} />
            <meshStandardMaterial color="#e2e8f0" />
          </mesh>
          {/* Status light on the roof fairing */}
          <mesh position={[8.15, 3.15, 0]}>
            <boxGeometry args={[0.5, 0.12, 1]} />
            <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={1.2} />
          </mesh>
          {WHEELS.map(([x, z], i) => (
            <mesh key={i} geometry={wheelGeo} material={wheelMat} position={[x, 0.45, z]} castShadow />
          ))}
        </group>
        {busy && <ProgressBar value={truck.progress} />}
      </Selectable>
    </group>
  );
}

function ProgressBar({ value }: { value: number }) {
  const w = 3;
  return (
    <Billboard position={[0, 4.6, 0]}>
      <mesh>
        <planeGeometry args={[w + 0.1, 0.32]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[(-w / 2) * (1 - value), 0, 0.01]}>
        <planeGeometry args={[w * value, 0.22]} />
        <meshBasicMaterial color="#22c55e" />
      </mesh>
    </Billboard>
  );
}
