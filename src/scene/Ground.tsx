import { Grid, Text } from '@react-three/drei';
import { Suspense } from 'react';
import { BUILDING, CHARGER, CORRIDOR_X, DOCK_X } from '../data/layout';
import { BRAND } from './palette';
import { Container, OfficeBlock, OutdoorRack, Pallet, Silos, SmallOffice, Tree, WaterTower } from './Props';
import type { BuildingStyle } from './siteStyles';
import { LANE_X, QUEUE_SLOTS, QUEUE_X, queueSlotZ, ROAD_Z } from './truckPlacement';

const bw = BUILDING.maxX - BUILDING.minX;
const bd = BUILDING.maxZ - BUILDING.minZ;
const cx = (BUILDING.minX + BUILDING.maxX) / 2;
const aisleMaxX = CORRIDOR_X;

/** Site boundary: concrete pad around the building and truck yard. */
const PAD = { minX: -38, maxX: 58, minZ: -28, maxZ: ROAD_Z - 4 };
export const ROAD_W = 8;
export const SIDE_ROAD_X = 64;

const TREES: [number, number, number][] = [
  [-44, -30, 1.1], [-40, -34, 0.9], [-34, -33, 1], [-26, -34, 1.2], [-16, -33, 0.9], [-6, -34, 1],
  [6, -33, 1.1], [18, -34, 0.95], [30, -33, 1], [44, -34, 1.1], [-46, -18, 1], [-45, -6, 1.15],
  [-46, 6, 0.9], [-44, 16, 1], [-30, 38, 1.1], [-14, 39, 0.9], [4, 38, 1.05], [22, 39, 1], [40, 38, 1.1],
  [72, -12, 1], [74, 2, 1.15], [72, 14, 0.9],
];

const PALLETS: { p: [number, number]; layers: number; wrapped?: boolean }[] = [
  { p: [2, 22.4], layers: 2 }, { p: [3.6, 22.4], layers: 1 }, { p: [5.2, 22.4], layers: 2, wrapped: true },
  { p: [2, 24.2], layers: 2 }, { p: [3.6, 24.2], layers: 2 }, { p: [9, 23.2], layers: 1 },
  { p: [10.6, 23.2], layers: 2, wrapped: true }, { p: [-8, 23], layers: 2 }, { p: [-6.4, 23], layers: 1 },
];

const FLAT = [-Math.PI / 2, 0, 0] as [number, number, number];

interface Props {
  /** z of each rack row at this site. */
  rowZs: number[];
  /** x of the westernmost rack bay. */
  minRackX: number;
  dockZs: number[];
  style: BuildingStyle;
}

/** One site's pad, yard markings, interior floor and props, in site-local coordinates. */
export function Ground({ rowZs, minRackX, dockZs, style }: Props) {
  const has = (e: BuildingStyle['extras'][number]) => style.extras.includes(e);
  const aisleMinX = minRackX - 2;

  return (
    <group>
      {/* Grass around the site */}
      <mesh rotation={FLAT} position={[10, -0.02, -36]} receiveShadow raycast={() => null}>
        <planeGeometry args={[120, 16]} />
        <meshStandardMaterial color="#d3ebd0" />
      </mesh>
      <mesh rotation={FLAT} position={[-46, -0.02, 2]} receiveShadow raycast={() => null}>
        <planeGeometry args={[16, 60]} />
        <meshStandardMaterial color="#d3ebd0" />
      </mesh>
      <mesh rotation={FLAT} position={[10, -0.02, ROAD_Z + 10]} receiveShadow raycast={() => null}>
        <planeGeometry args={[110, 10]} />
        <meshStandardMaterial color="#d3ebd0" />
      </mesh>

      {/* Site pad */}
      <mesh rotation={FLAT} position={[(PAD.minX + PAD.maxX) / 2, 0, (PAD.minZ + PAD.maxZ) / 2]} receiveShadow raycast={() => null}>
        <planeGeometry args={[PAD.maxX - PAD.minX, PAD.maxZ - PAD.minZ]} />
        <meshStandardMaterial color="#f4f6fb" />
      </mesh>

      {/* Access road to the main road (which WorldGround draws) */}
      <mesh rotation={FLAT} position={[SIDE_ROAD_X, 0.006, -40]} receiveShadow raycast={() => null}>
        <planeGeometry args={[ROAD_W, 140]} />
        <meshStandardMaterial color="#c9d2e4" />
      </mesh>
      {Array.from({ length: 18 }, (_, i) => ROAD_Z - 8 - i * 6).map((z) => (
        <mesh key={z} rotation={FLAT} position={[SIDE_ROAD_X, 0.012, z]} raycast={() => null}>
          <planeGeometry args={[0.25, 3]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}

      {/* Truck yard: dock bays and queue spots outlined like parking */}
      <mesh rotation={FLAT} position={[DOCK_X + 16, 0.004, -1]} receiveShadow raycast={() => null}>
        <planeGeometry args={[32, 46]} />
        <meshStandardMaterial color="#e9edf5" />
      </mesh>
      {dockZs.map((z) => (
        <BayOutline key={z} x={DOCK_X + 7} z={z} w={11} d={3.8} />
      ))}
      {/* Waiting column: nose-north bays east of the yard lane */}
      {Array.from({ length: QUEUE_SLOTS }, (_, i) => queueSlotZ(i)).map((z) => (
        <RectOutline key={z} x={QUEUE_X} z={z} w={3.8} d={10.6} />
      ))}
      {/* Yard lane centre line */}
      {Array.from({ length: 14 }, (_, i) => -20 + i * 3.2).map((z) => (
        <mesh key={z} rotation={FLAT} position={[LANE_X, 0.014, z]} raycast={() => null}>
          <planeGeometry args={[0.14, 1.6]} />
          <meshBasicMaterial color="#f2d27a" />
        </mesh>
      ))}

      {/* Warehouse floor */}
      <mesh rotation={FLAT} position={[cx, 0.01, 0]} receiveShadow raycast={() => null}>
        <planeGeometry args={[bw, bd]} />
        <meshStandardMaterial color="#dde3ee" roughness={0.9} />
      </mesh>
      <Grid
        position={[cx, 0.015, 0]}
        args={[bw, bd]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#cfd7e5"
        sectionSize={4}
        sectionThickness={1}
        sectionColor="#bfc9dc"
        fadeDistance={400}
        raycast={() => null}
      />
      {rowZs.map((z) => (
        <mesh key={z} rotation={FLAT} position={[(aisleMinX + aisleMaxX) / 2, 0.02, z + 3]} raycast={() => null}>
          <planeGeometry args={[aisleMaxX - aisleMinX, 0.1]} />
          <meshBasicMaterial color="#eab308" transparent opacity={0.7} />
        </mesh>
      ))}
      {dockZs.map((z) => (
        <mesh key={z} rotation={FLAT} position={[DOCK_X - 4, 0.02, z]} raycast={() => null}>
          <planeGeometry args={[5, 3.6]} />
          <meshBasicMaterial color={BRAND.blue} transparent opacity={0.12} />
        </mesh>
      ))}

      {/* Charging station */}
      <group position={[CHARGER[0], 0, CHARGER[1]]}>
        <mesh rotation={FLAT} position={[0, 0.02, 0]} raycast={() => null}>
          <planeGeometry args={[3, 3]} />
          <meshBasicMaterial color="#f59e0b" transparent opacity={0.18} />
        </mesh>
        <mesh position={[0, 0.8, -1.4]} castShadow>
          <boxGeometry args={[1.2, 1.6, 0.4]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 1.2, -1.18]}>
          <planeGeometry args={[0.6, 0.3]} />
          <meshBasicMaterial color="#22c55e" />
        </mesh>
      </group>

      {/* Painted floor text; loads a font, so don't block the scene on it */}
      <Suspense fallback={null}>
        <Text position={[CHARGER[0], 0.03, CHARGER[1] + 1.2]} rotation={FLAT} fontSize={0.5} color="#b45309">
          CHARGING
        </Text>
        {rowZs.map((z, i) => (
          <Text key={z} position={[minRackX - 3.2, 0.03, z]} rotation={FLAT} fontSize={1.1} color="#94a3b8">
            {String.fromCharCode(65 + i)}
          </Text>
        ))}
      </Suspense>

      {/* Props */}
      {/* Each site plants a different third of the trees so they don't look cloned */}
      {TREES.map(([x, z, s], i) =>
        i % 3 === style.treeVariant ? null : <Tree key={i} position={[x, z]} scale={s} variant={i + style.treeVariant} />,
      )}
      {has('containers') && (
        <>
          <Container position={[-33, 4]} rotation={Math.PI / 2} />
          <Container position={[-33, -12]} rotation={Math.PI / 2} color="#5b8def" />
        </>
      )}
      {has('outdoorRack') && <OutdoorRack position={[-16, 23]} />}
      {has('office') && <OfficeBlock position={[-34.5, 10]} accent={style.trim} />}
      {has('waterTower') && <WaterTower position={[-34, -16]} color={style.roofColor} />}
      {has('silos') && <Silos position={[-33.5, -18]} count={3} color={style.roofColor} />}
      {has('smallOffice') && <SmallOffice position={[-33, 12]} wall={style.wall} accent={style.trim} />}
      {PALLETS.map((p, i) => (
        <group key={i} position={[p.p[0] * 1.4 - 2, 0, p.p[1]]} scale={1.4}>
          <Pallet position={[0, 0, 0]} layers={p.layers} wrapped={p.wrapped} rotation={(i % 3) * 0.04} />
        </group>
      ))}
    </group>
  );
}

/** Light yellow painted outline of a parking bay, open on the dock side. */
function BayOutline({ x, z, w, d }: { x: number; z: number; w: number; d: number }) {
  const line = 0.14;
  const strips: [number, number, number, number][] = [
    [x, z - d / 2, w, line],
    [x, z + d / 2, w, line],
    [x + w / 2, z, line, d],
  ];
  return (
    <>
      {strips.map(([sx, sz, sw, sd], i) => (
        <mesh key={i} rotation={FLAT} position={[sx, 0.014, sz]} raycast={() => null}>
          <planeGeometry args={[sw, sd]} />
          <meshBasicMaterial color="#f2d27a" />
        </mesh>
      ))}
    </>
  );
}

/** Terrain and the main road that links every site on the network map (world coordinates). */
export function WorldGround({ origins }: { origins: [number, number][] }) {
  const xs = origins.map((o) => o[0]);
  const minX = Math.min(...xs) - 160;
  const maxX = Math.max(...xs) + 200;
  const sideRoads = origins.map((o) => o[0] + SIDE_ROAD_X);
  const dashes: number[] = [];
  for (let x = minX; x < maxX; x += 6) if (!sideRoads.some((r) => Math.abs(x - r) < ROAD_W / 2 + 1)) dashes.push(x);

  return (
    <group>
      <mesh rotation={FLAT} position={[(minX + maxX) / 2, -0.03, 0]} receiveShadow raycast={() => null}>
        <planeGeometry args={[maxX - minX + 200, 400]} />
        <meshStandardMaterial color="#e7ecf5" />
      </mesh>
      <mesh rotation={FLAT} position={[(minX + maxX) / 2, 0.005, ROAD_Z]} receiveShadow raycast={() => null}>
        <planeGeometry args={[maxX - minX, ROAD_W]} />
        <meshStandardMaterial color="#c9d2e4" />
      </mesh>
      {dashes.map((x) => (
        <mesh key={x} rotation={FLAT} position={[x, 0.012, ROAD_Z]} raycast={() => null}>
          <planeGeometry args={[3, 0.25]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}
    </group>
  );
}

/** Closed painted rectangle, e.g. a parking slot. */
function RectOutline({ x, z, w, d }: { x: number; z: number; w: number; d: number }) {
  const line = 0.14;
  const strips: [number, number, number, number][] = [
    [x, z - d / 2, w, line],
    [x, z + d / 2, w, line],
    [x - w / 2, z, line, d],
    [x + w / 2, z, line, d],
  ];
  return (
    <>
      {strips.map(([sx, sz, sw, sd], i) => (
        <mesh key={i} rotation={FLAT} position={[sx, 0.014, sz]} raycast={() => null}>
          <planeGeometry args={[sw, sd]} />
          <meshBasicMaterial color="#f2d27a" />
        </mesh>
      ))}
    </>
  );
}
