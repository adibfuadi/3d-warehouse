import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RACK_SIZE } from '../data/layout';
import { useWarehouse } from '../store/useWarehouse';
import { CATEGORY_COLOR, STATUS } from './palette';
import { Selectable } from './Selectable';

const SHELF_LEVELS = [0.12, 0.98, 1.84];
const SLOTS_PER_SHELF = 4;
const TOTAL_SLOTS = SHELF_LEVELS.length * SLOTS_PER_SHELF;

const { width: W, depth: D, height: H } = RACK_SIZE;

// Shared across all racks to keep GPU objects to a minimum.
const postGeo = new THREE.BoxGeometry(0.1, H, 0.1);
const shelfGeo = new THREE.BoxGeometry(W, 0.06, D);
const boxGeo = new THREE.BoxGeometry(W / SLOTS_PER_SHELF - 0.12, 0.66, D - 0.25);
const frameMat = new THREE.MeshStandardMaterial({ color: '#f97316', metalness: 0.4, roughness: 0.5 });
const shelfMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.3, roughness: 0.7 });
const categoryMats = Object.fromEntries(
  Object.entries(CATEGORY_COLOR).map(([k, c]) => [k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })]),
);

const POSTS: [number, number][] = [
  [-W / 2, -D / 2],
  [W / 2, -D / 2],
  [-W / 2, D / 2],
  [W / 2, D / 2],
];

export function Rack({ id }: { id: string }) {
  const rack = useWarehouse((s) => s.inventory.find((r) => r.id === id)!);
  const { position, quantity, capacity, reorderPoint, category, code } = rack;
  const filled = Math.round((quantity / capacity) * TOTAL_SLOTS);
  const low = quantity < reorderPoint;

  const slots = useMemo(() => {
    const out: [number, number][] = [];
    SHELF_LEVELS.forEach((y) => {
      for (let i = 0; i < SLOTS_PER_SHELF; i++) out.push([-W / 2 + (i + 0.5) * (W / SLOTS_PER_SHELF), y + 0.36]);
    });
    return out;
  }, []);

  return (
    <group position={[position[0], 0, position[1]]}>
      <Selectable kind="rack" id={id} label={code} sublabel={`${rack.productName} · ${quantity}`} ringRadius={2.3} labelHeight={H + 0.9}>
        {POSTS.map(([x, z], i) => (
          <mesh key={i} geometry={postGeo} material={frameMat} position={[x, H / 2, z]} castShadow />
        ))}
        {SHELF_LEVELS.map((y) => (
          <mesh key={y} geometry={shelfGeo} material={shelfMat} position={[0, y, 0]} receiveShadow />
        ))}
        {slots.slice(0, filled).map(([x, y], i) => (
          <mesh key={i} geometry={boxGeo} material={categoryMats[category]} position={[x, y, 0]} castShadow />
        ))}
        {low && <Beacon />}
      </Selectable>
      <StockPops quantity={quantity} />
    </group>
  );
}

/** Pulsing warning light on top of a low-stock rack. */
function Beacon() {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const pulse = (Math.sin(clock.elapsedTime * 5) + 1) / 2;
    ref.current?.scale.setScalar(1 + pulse * 0.35);
    if (mat.current) mat.current.emissiveIntensity = 1 + pulse * 2.5;
  });
  return (
    <mesh ref={ref} position={[0, H + 0.25, 0]}>
      <sphereGeometry args={[0.18, 16, 16]} />
      <meshStandardMaterial ref={mat} color={STATUS.bad} emissive={STATUS.bad} />
    </mesh>
  );
}

interface Pop {
  key: number;
  delta: number;
}

const POP_MS = 1400;
let popSeq = 0;

/** Floating "+18" / "−12" over the rack whenever its stock changes, like resource gains in a strategy game. */
function StockPops({ quantity }: { quantity: number }) {
  const prev = useRef(quantity);
  const timers = useRef<number[]>([]);
  const [pops, setPops] = useState<Pop[]>([]);

  useEffect(() => {
    const delta = quantity - prev.current;
    prev.current = quantity;
    if (delta === 0) return;
    const pop = { key: ++popSeq, delta };
    setPops((p) => [...p, pop]);
    // Each pop owns its timer, so a quick second change doesn't strand the first.
    timers.current.push(window.setTimeout(() => setPops((p) => p.filter((x) => x.key !== pop.key)), POP_MS));
  }, [quantity]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return pops.map((p) => (
    <Html key={p.key} position={[0, H + 0.6, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
      <div className={`stock-pop ${p.delta > 0 ? 'is-up' : 'is-down'}`}>
        {p.delta > 0 ? `+${p.delta}` : `−${-p.delta}`}
      </div>
    </Html>
  ));
}
