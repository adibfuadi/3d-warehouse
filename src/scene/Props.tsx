import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { BRAND } from './palette';

// Decorative low-poly props. Shared geometry/materials keep draw setup cheap.

const palletGeo = new THREE.BoxGeometry(1.2, 0.14, 1);
const palletMat = new THREE.MeshStandardMaterial({ color: '#c79a63', roughness: 0.9 });
const cardboardMat = new THREE.MeshStandardMaterial({ color: '#e0b886', roughness: 0.85 });
const tapeMat = new THREE.MeshStandardMaterial({ color: '#c89a62', roughness: 0.8 });
const wrapMat = new THREE.MeshStandardMaterial({ color: '#3f68e0', roughness: 0.45 });
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

/** A pallet with a 2×2 stack of cartons (or a blue shrink-wrapped load). */
export function Pallet({ position, layers = 2, wrapped = false, rotation = 0 }: {
  position: [number, number, number];
  layers?: number;
  wrapped?: boolean;
  rotation?: number;
}) {
  const h = 0.5;
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh geometry={palletGeo} material={palletMat} position={[0, 0.07, 0]} castShadow receiveShadow />
      {wrapped ? (
        <mesh geometry={boxGeo} material={wrapMat} position={[0, 0.14 + (layers * h) / 2, 0]} scale={[1.1, layers * h, 0.95]} castShadow />
      ) : (
        Array.from({ length: layers }, (_, l) =>
          [-0.28, 0.28].flatMap((x) =>
            [-0.24, 0.24].map((z) => (
              <group key={`${l}${x}${z}`} position={[x, 0.14 + h / 2 + l * h, z]}>
                <mesh geometry={boxGeo} material={cardboardMat} scale={[0.54, h - 0.03, 0.46]} castShadow />
                <mesh geometry={boxGeo} material={tapeMat} scale={[0.08, h - 0.02, 0.47]} />
              </group>
            )),
          ),
        )
      )}
    </group>
  );
}

const trunkGeo = new THREE.CylinderGeometry(0.15, 0.2, 1.4, 6);
const trunkMat = new THREE.MeshStandardMaterial({ color: '#9a7b5f' });
const crownGeo = new THREE.IcosahedronGeometry(1.2, 0);
const crownMats = ['#86c98a', '#6fbb7d', '#9ad39b'].map((c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true }));

export function Tree({ position, scale = 1, variant = 0 }: { position: [number, number]; scale?: number; variant?: number }) {
  return (
    <group position={[position[0], 0, position[1]]} scale={scale}>
      <mesh geometry={trunkGeo} material={trunkMat} position={[0, 0.7, 0]} castShadow />
      <mesh geometry={crownGeo} material={crownMats[variant % crownMats.length]} position={[0, 2.1, 0]} scale={[1, 1.25, 1]} castShadow />
    </group>
  );
}

/** Shipping container with corrugated sides. */
export function Container({ position, rotation = 0, color = '#2bb5a8' }: { position: [number, number]; rotation?: number; color?: string }) {
  return (
    <group position={[position[0], 0, position[1]]} rotation={[0, rotation, 0]}>
      <mesh position={[0, 1.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[12, 2.6, 2.4]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
      {Array.from({ length: 23 }, (_, i) => (
        <mesh key={i} position={[-5.5 + i * 0.5, 1.3, 1.21]}>
          <boxGeometry args={[0.12, 2.4, 0.04]} />
          <meshStandardMaterial color={new THREE.Color(color).multiplyScalar(0.85)} />
        </mesh>
      ))}
    </group>
  );
}

/** Open steel rack with pallets, used outdoors. */
export function OutdoorRack({ position }: { position: [number, number] }) {
  const posts: [number, number][] = [[-1.6, -0.6], [1.6, -0.6], [-1.6, 0.6], [1.6, 0.6]];
  return (
    <group position={[position[0], 0, position[1]]}>
      {posts.map(([x, z], i) => (
        <mesh key={i} position={[x, 1.6, z]} castShadow>
          <boxGeometry args={[0.12, 3.2, 0.12]} />
          <meshStandardMaterial color={BRAND.trim} />
        </mesh>
      ))}
      {[0.1, 1.6].map((y) => (
        <group key={y}>
          <mesh position={[0, y, 0]}>
            <boxGeometry args={[3.3, 0.08, 1.3]} />
            <meshStandardMaterial color="#f97316" />
          </mesh>
          <Pallet position={[-0.8, y + 0.04, 0]} layers={2} />
          <Pallet position={[0.8, y + 0.04, 0]} layers={2} />
        </group>
      ))}
    </group>
  );
}

/** Bobbing location pin, used to mark live activity. */
export function MapPin({ position, color = BRAND.blue }: { position: [number, number, number]; color?: string }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = position[1] + Math.sin(clock.elapsedTime * 2.5 + position[2]) * 0.25;
  });
  return (
    <group ref={ref} position={position}>
      <mesh position={[0, 1.15, 0]} castShadow>
        <sphereGeometry args={[0.75, 24, 16]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.45, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.55, 1.1, 24]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.15, 0.62]}>
        <circleGeometry args={[0.3, 20]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

/** Multi-storey glass office block with roof plant (Surabaya HQ). */
export function OfficeBlock({ position, accent }: { position: [number, number]; accent: string }) {
  const [w, d, floors] = [9, 12, 3];
  const floorH = 3.3;
  const h = floors * floorH;
  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#9cc8ea" metalness={0.35} roughness={0.15} />
      </mesh>
      {/* Floor slabs and corner columns */}
      {Array.from({ length: floors + 1 }, (_, i) => (
        <mesh key={i} position={[0, i * floorH, 0]}>
          <boxGeometry args={[w + 0.2, 0.3, d + 0.2]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[(sx * w) / 2, h / 2, (sz * d) / 2]}>
            <boxGeometry args={[0.35, h, 0.35]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        )),
      )}
      {/* Vertical mullions on the two visible faces */}
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={`m${i}`} position={[w / 2 + 0.02, h / 2, -d / 2 + ((i + 1) * d) / 6]}>
          <boxGeometry args={[0.06, h, 0.12]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      {Array.from({ length: 3 }, (_, i) => (
        <mesh key={`n${i}`} position={[-w / 2 + ((i + 1) * w) / 4, h / 2, d / 2 + 0.02]}>
          <boxGeometry args={[0.12, h, 0.06]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      {/* Roof plant and entrance canopy */}
      <mesh position={[-1.5, h + 0.8, -2]} castShadow>
        <boxGeometry args={[3, 1.3, 3.5]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      <mesh position={[2, h + 0.5, 3]} castShadow>
        <boxGeometry args={[2, 0.8, 2]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      <mesh position={[w / 2 + 1.2, 3.2, 2]} castShadow>
        <boxGeometry args={[2.4, 0.2, 4]} />
        <meshStandardMaterial color={accent} />
      </mesh>
    </group>
  );
}

/** Elevated water tank on a lattice of legs. */
export function WaterTower({ position, color }: { position: [number, number]; color: string }) {
  const legH = 9;
  return (
    <group position={[position[0], 0, position[1]]}>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * 1.4, legH / 2, sz * 1.4]} castShadow>
            <boxGeometry args={[0.22, legH, 0.22]} />
            <meshStandardMaterial color="#94a3b8" />
          </mesh>
        )),
      )}
      {[3, 6].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[3, 0.15, 3]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>
      ))}
      <mesh position={[0, legH + 1.6, 0]} castShadow>
        <cylinderGeometry args={[2.4, 2.4, 3.2, 28]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, legH + 1.2, 0]}>
        <cylinderGeometry args={[2.45, 2.45, 0.5, 28]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, legH + 3.8, 0]} castShadow>
        <coneGeometry args={[2.6, 1.3, 28]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  );
}

/** Row of grain/material silos joined by a catwalk. */
export function Silos({ position, count = 3, color }: { position: [number, number]; count?: number; color: string }) {
  const gap = 6;
  const h = 11;
  return (
    <group position={[position[0], 0, position[1]]}>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[0, 0, i * gap]}>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[2.4, 2.4, h, 28]} />
            <meshStandardMaterial color="#e5e7eb" roughness={0.5} metalness={0.2} />
          </mesh>
          {[2.5, 6, 9.5].map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <cylinderGeometry args={[2.45, 2.45, 0.18, 28]} />
              <meshStandardMaterial color="#cbd5e1" />
            </mesh>
          ))}
          <mesh position={[0, h + 0.9, 0]} castShadow>
            <coneGeometry args={[2.5, 1.8, 28]} />
            <meshStandardMaterial color={color} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, h + 0.3, ((count - 1) * gap) / 2]}>
        <boxGeometry args={[0.9, 0.25, (count - 1) * gap]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
    </group>
  );
}

/** Single-storey site office with a tilted solar array on the roof. */
export function SmallOffice({ position, wall, accent }: { position: [number, number]; wall: string; accent: string }) {
  const [w, h, d] = [8, 4, 10];
  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={wall} />
      </mesh>
      <mesh position={[0, h + 0.1, 0]}>
        <boxGeometry args={[w + 0.4, 0.2, d + 0.4]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      {/* Window band */}
      <mesh position={[w / 2 + 0.01, 2.3, 0]}>
        <boxGeometry args={[0.04, 1.2, d - 2]} />
        <meshStandardMaterial color="#8fb8de" metalness={0.3} roughness={0.2} />
      </mesh>
      <mesh position={[0, 2.3, d / 2 + 0.01]}>
        <boxGeometry args={[w - 2, 1.2, 0.04]} />
        <meshStandardMaterial color="#8fb8de" metalness={0.3} roughness={0.2} />
      </mesh>
      {/* Solar panels */}
      {Array.from({ length: 3 }, (_, r) =>
        Array.from({ length: 2 }, (_, c) => (
          <mesh key={`${r}${c}`} position={[-1.8 + c * 3.6, h + 0.75, -3 + r * 3]} rotation={[-0.35, 0, 0]} castShadow>
            <boxGeometry args={[3.2, 0.08, 2.2]} />
            <meshStandardMaterial color="#1e3a8a" metalness={0.5} roughness={0.25} />
          </mesh>
        )),
      )}
    </group>
  );
}
