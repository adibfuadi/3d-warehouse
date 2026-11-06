import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BUILDING, DOCK_X } from '../data/layout';
import { useWarehouse } from '../store/useWarehouse';
import { styleForSite, type BuildingStyle } from './siteStyles';

const CUT_H = 1.1; // wall height when the interior is shown
const DOOR_W = 4;
const DOOR_H = 4.4;
const OVERHANG = 0.8;
/** Zooming in past this shows the interior automatically. */
export const INTERIOR_ZOOM = 15;

const bw = BUILDING.maxX - BUILDING.minX;
const bd = BUILDING.maxZ - BUILDING.minZ;
const cx = (BUILDING.minX + BUILDING.maxX) / 2;

/** Vertical corrugation for the cladding. */
function ribTexture(repeatX: number, rib: string) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 8);
  g.fillStyle = rib;
  for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 2, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Lighter standing-seam ribs on the roof cladding. */
function roofTexture(rib: string, repeat: number) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 4;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 32, 4);
  g.fillStyle = rib;
  g.fillRect(0, 0, 3, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface RoofMats {
  roof: THREE.MeshStandardMaterial;
  end: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  sign: THREE.MeshBasicMaterial;
}

/**
 * Warehouse shell seen from outside, with a per-site architecture (roof type,
 * colours, height). Roof and upper walls fold away when the interior should be
 * visible (zoomed in, an indoor object selected, or the Interior toggle on).
 */
export function Building({ siteId, dockZs, siteCode }: { siteId: string; dockZs: number[]; siteCode: string }) {
  const style = styleForSite(siteCode);
  const wallH = style.wallHeight;
  const manual = useWarehouse((s) => s.interiorOpen);
  const setInteriorOpen = useWarehouse((s) => s.setInteriorOpen);
  // Only an indoor object at *this* site opens this building.
  const indoorSelected = useWarehouse((s) => {
    const sel = s.selection;
    if (sel?.kind === 'rack') return s.inventory.find((r) => r.id === sel.id)?.siteId === siteId;
    if (sel?.kind === 'forklift') return s.forklifts.find((f) => f.id === sel.id)?.siteId === siteId;
    return false;
  });
  const isActive = useWarehouse((s) => s.activeSiteId === siteId);
  const setActiveSite = useWarehouse((s) => s.setActiveSite);

  const height = useRef(wallH);
  const walls = useRef<THREE.Group>(null);
  const lintels = useRef<THREE.Group>(null);
  const roof = useRef<THREE.Group>(null);

  const mats = useMemo(() => {
    const wallLong = new THREE.MeshStandardMaterial({ color: style.wall, map: ribTexture(bw / 1.2, style.wallRib), roughness: 0.8 });
    const wallShort = new THREE.MeshStandardMaterial({ color: style.wall, map: ribTexture(bd / 1.2, style.wallRib), roughness: 0.8 });
    const roofRepeat = style.roof === 'sawtooth' ? bd / 1.4 : (bw + OVERHANG * 2) / 1.4;
    const roofMats: RoofMats = {
      roof: new THREE.MeshStandardMaterial({ color: style.roofColor, map: roofTexture(style.roofRib, roofRepeat), roughness: 0.6, transparent: true }),
      end: new THREE.MeshStandardMaterial({ color: style.wall, side: THREE.DoubleSide, transparent: true }),
      trim: new THREE.MeshStandardMaterial({ color: style.trim, roughness: 0.5, transparent: true }),
      glass: new THREE.MeshStandardMaterial({ color: '#a9d4f5', metalness: 0.3, roughness: 0.1, transparent: true }),
      sign: new THREE.MeshBasicMaterial({ color: style.trim, transparent: true }),
    };
    const baseTrim = new THREE.MeshStandardMaterial({ color: style.trim, roughness: 0.5 });
    return { wallLong, wallShort, baseTrim, ...roofMats };
  }, [style]);

  // East wall pieces between the dock doors: [centerZ, length].
  const eastSegments = useMemo(() => {
    const zs = [...dockZs].sort((a, b) => a - b);
    const edges = [BUILDING.minZ, ...zs.flatMap((z) => [z - DOOR_W / 2, z + DOOR_W / 2]), BUILDING.maxZ];
    const out: [number, number][] = [];
    for (let i = 0; i < edges.length; i += 2) {
      const len = edges[i + 1] - edges[i];
      if (len > 0.01) out.push([(edges[i] + edges[i + 1]) / 2, len]);
    }
    return out;
  }, [dockZs]);

  useFrame(({ camera }, delta) => {
    const open = manual || indoorSelected || camera.zoom > INTERIOR_ZOOM;
    const goal = open ? CUT_H : wallH;
    height.current += (goal - height.current) * (1 - Math.exp(-delta * 6));
    const h = height.current;
    const t = (h - CUT_H) / (wallH - CUT_H); // 0 = open, 1 = closed

    walls.current?.children.forEach((m) => {
      m.scale.y = h;
      m.position.y = h / 2;
    });
    if (lintels.current) {
      lintels.current.visible = h > DOOR_H + 0.05;
      const lh = Math.max(0.01, h - DOOR_H);
      lintels.current.children.forEach((m) => {
        m.scale.y = lh;
        m.position.y = DOOR_H + lh / 2;
      });
    }
    if (roof.current) {
      roof.current.visible = t > 0.02;
      roof.current.position.y = h + (1 - t) * 4;
      mats.roof.opacity = t;
      mats.end.opacity = t;
      mats.trim.opacity = t;
      mats.sign.opacity = t;
      mats.glass.opacity = t * 0.8;
    }
  });

  return (
    <group>
      {/* Unit-height boxes; scaled to the animated wall height each frame */}
      <group ref={walls}>
        <mesh position={[cx, 0, BUILDING.minZ]} material={mats.wallLong} castShadow receiveShadow raycast={() => null}>
          <boxGeometry args={[bw, 1, 0.3]} />
        </mesh>
        <mesh position={[cx, 0, BUILDING.maxZ]} material={mats.wallLong} castShadow receiveShadow raycast={() => null}>
          <boxGeometry args={[bw, 1, 0.3]} />
        </mesh>
        <mesh position={[BUILDING.minX, 0, 0]} material={mats.wallShort} castShadow receiveShadow raycast={() => null}>
          <boxGeometry args={[0.3, 1, bd]} />
        </mesh>
        {eastSegments.map(([z, len]) => (
          <mesh key={z} position={[DOCK_X, 0, z]} material={mats.wallShort} castShadow receiveShadow raycast={() => null}>
            <boxGeometry args={[0.3, 1, len]} />
          </mesh>
        ))}
      </group>

      {/* Wall above each dock door */}
      <group ref={lintels}>
        {dockZs.map((z) => (
          <mesh key={z} position={[DOCK_X, 0, z]} material={mats.wallShort} castShadow raycast={() => null}>
            <boxGeometry args={[0.3, 1, DOOR_W]} />
          </mesh>
        ))}
      </group>

      {/* Base trim in the site colour */}
      {[BUILDING.minZ, BUILDING.maxZ].map((z) => (
        <mesh key={z} position={[cx, 0.3, z]} material={mats.baseTrim} raycast={() => null}>
          <boxGeometry args={[bw + 0.1, 0.6, 0.34]} />
        </mesh>
      ))}

      {/* Roof catches clicks while closed: another site's building flies there, this one opens up */}
      <group
        ref={roof}
        position={[0, wallH, 0]}
        onClick={(e) => {
          if (mats.roof.opacity < 0.5) return;
          e.stopPropagation();
          if (isActive) setInteriorOpen(true);
          else setActiveSite(siteId);
        }}
        onPointerOver={(e) => {
          if (mats.roof.opacity < 0.5) return;
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => (document.body.style.cursor = 'auto')}
      >
        {style.roof === 'gable' && <GableRoof mats={mats} siteCode={siteCode} style={style} />}
        {style.roof === 'barrel' && <BarrelRoof mats={mats} />}
        {style.roof === 'sawtooth' && <SawtoothRoof mats={mats} />}
        {style.roof !== 'gable' && <FacadeSign mats={mats} siteCode={siteCode} />}
      </group>
    </group>
  );
}

// --- Roof types (drawn in roof-group space: y = 0 is the wall top) -------------

const GABLE_RISE = 3.2;
const hallDepth = bd / 2; // two halls side by side, ridges run east–west
const halls = [BUILDING.minZ + hallDepth / 2, BUILDING.maxZ - hallDepth / 2];

/** Twin pitched halls with a roof-painted site badge (Jakarta). */
function GableRoof({ mats, siteCode, style }: { mats: RoofMats; siteCode: string; style: BuildingStyle }) {
  const gable = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-hallDepth / 2, 0);
    shape.lineTo(hallDepth / 2, 0);
    shape.lineTo(0, GABLE_RISE);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }, []);
  const slope = Math.atan2(GABLE_RISE, hallDepth / 2);
  const slabLen = Math.hypot(GABLE_RISE, hallDepth / 2) + OVERHANG;

  return (
    <>
      {halls.map((hz) => (
        <group key={hz}>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              material={mats.roof}
              position={[cx, GABLE_RISE / 2, hz + side * (hallDepth / 4)]}
              rotation={[side * slope, 0, 0]}
              castShadow
            >
              <boxGeometry args={[bw + OVERHANG * 2, 0.3, slabLen]} />
            </mesh>
          ))}
          <mesh position={[cx, GABLE_RISE + 0.12, hz]} material={mats.trim} raycast={() => null}>
            <boxGeometry args={[bw + OVERHANG * 2, 0.3, 0.6]} />
          </mesh>
          {[BUILDING.minX, BUILDING.maxX].map((x) => (
            <mesh key={x} geometry={gable} material={mats.end} position={[x, 0, hz]} rotation={[0, Math.PI / 2, 0]} raycast={() => null} />
          ))}
        </group>
      ))}
      <group position={[cx + 8, GABLE_RISE / 2 + 0.2, halls[1] + hallDepth / 4]} rotation={[-Math.PI / 2 + slope, 0, 0]}>
        <mesh raycast={() => null}>
          <circleGeometry args={[3, 40]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.92} />
        </mesh>
        <Suspense fallback={null}>
          <Text position={[0, 0, 0.02]} fontSize={1.5} color={style.trim} fontWeight={700}>
            {siteCode}
          </Text>
        </Suspense>
      </group>
    </>
  );
}

const BARREL_RISE = 6.5;
const BARREL_SLATS = 20;

/** Single wide hall under a curved roof with a ridge skylight (Surabaya). */
function BarrelRoof({ mats }: { mats: RoofMats }) {
  const half = bd / 2 + OVERHANG;
  const radius = (half * half + BARREL_RISE * BARREL_RISE) / (2 * BARREL_RISE);
  const maxAngle = Math.asin(half / radius);
  const step = (maxAngle * 2) / BARREL_SLATS;

  const slats = Array.from({ length: BARREL_SLATS }, (_, i) => {
    const a = -maxAngle + (i + 0.5) * step;
    return { a, z: radius * Math.sin(a), y: radius * Math.cos(a) - (radius - BARREL_RISE) };
  });

  // Circular-segment end walls, flush with the building's short walls.
  const endGeo = useMemo(() => {
    const shape = new THREE.Shape();
    const endHalf = bd / 2;
    const endAngle = Math.asin(endHalf / radius);
    shape.moveTo(-endHalf, 0);
    for (let i = 0; i <= 24; i++) {
      const a = -endAngle + (i / 24) * endAngle * 2;
      shape.lineTo(radius * Math.sin(a), radius * Math.cos(a) - (radius - BARREL_RISE));
    }
    shape.lineTo(endHalf, 0);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }, [radius]);

  return (
    <>
      {slats.map(({ a, z, y }, i) => (
        <mesh key={i} material={mats.roof} position={[cx, y, z]} rotation={[a, 0, 0]} castShadow>
          <boxGeometry args={[bw + OVERHANG * 2, 0.3, radius * step + 0.05]} />
        </mesh>
      ))}
      {/* Ridge skylight strip */}
      {[-18, -6, 6, 18].map((x) => (
        <mesh key={x} material={mats.glass} position={[cx + x, BARREL_RISE + 0.18, 0]} raycast={() => null}>
          <boxGeometry args={[9, 0.12, 3.2]} />
        </mesh>
      ))}
      {/* Eave beams */}
      {[-1, 1].map((side) => (
        <mesh key={side} material={mats.trim} position={[cx, 0.05, side * (bd / 2 + 0.2)]} raycast={() => null}>
          <boxGeometry args={[bw + OVERHANG * 2, 0.4, 0.4]} />
        </mesh>
      ))}
      {[BUILDING.minX, BUILDING.maxX].map((x) => (
        <mesh key={x} geometry={endGeo} material={mats.end} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]} raycast={() => null} />
      ))}
    </>
  );
}

const TEETH = 6;
const SAW_RISE = 3.4;

/** Factory-style sawtooth roof with glazed north-light faces (Medan). */
function SawtoothRoof({ mats }: { mats: RoofMats }) {
  const toothW = bw / TEETH;
  const angle = Math.atan2(SAW_RISE, toothW);
  const slabLen = Math.hypot(SAW_RISE, toothW) + 0.1;
  const endGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(toothW, 0);
    shape.lineTo(toothW, SAW_RISE);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }, [toothW]);

  return (
    <>
      {Array.from({ length: TEETH }, (_, i) => {
        const x0 = BUILDING.minX + i * toothW;
        return (
          <group key={i}>
            {/* Sloped cladding rises towards +x… */}
            <mesh material={mats.roof} position={[x0 + toothW / 2, SAW_RISE / 2, 0]} rotation={[0, 0, angle]} castShadow>
              <boxGeometry args={[slabLen, 0.28, bd + OVERHANG * 2]} />
            </mesh>
            {/* …then drops vertically through a glazed face */}
            <mesh material={mats.glass} position={[x0 + toothW - 0.05, SAW_RISE / 2, 0]} raycast={() => null}>
              <boxGeometry args={[0.12, SAW_RISE, bd]} />
            </mesh>
            {/* Mullions across the glazing */}
            {Array.from({ length: 9 }, (_, m) => (
              <mesh key={m} material={mats.trim} position={[x0 + toothW + 0.02, SAW_RISE / 2, -bd / 2 + (m + 0.5) * (bd / 9)]} raycast={() => null}>
                <boxGeometry args={[0.08, SAW_RISE, 0.14]} />
              </mesh>
            ))}
            {[BUILDING.minZ, BUILDING.maxZ].map((z) => (
              <mesh key={z} geometry={endGeo} material={mats.end} position={[x0, 0, z]} raycast={() => null} />
            ))}
          </group>
        );
      })}
    </>
  );
}

/** Site code sign on the front facade, for roofs that have no room for a badge. */
function FacadeSign({ mats, siteCode }: { mats: RoofMats; siteCode: string }) {
  return (
    <group position={[cx + 10, -1.7, BUILDING.maxZ + 0.2]}>
      <mesh material={mats.sign} raycast={() => null}>
        <planeGeometry args={[9, 2.4]} />
      </mesh>
      <Suspense fallback={null}>
        <Text position={[0, 0, 0.02]} fontSize={1.4} color="#ffffff" fontWeight={700}>
          {siteCode}
        </Text>
      </Suspense>
    </group>
  );
}
