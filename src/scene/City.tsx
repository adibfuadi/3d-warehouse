import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Vec2 } from '../data/types';
import { ROAD_W, SIDE_ROAD_X } from './Ground';
import { ROAD_Z } from './truckPlacement';

// Dummy surroundings that make the network read as one dense industrial estate:
// a street grid plus procedurally placed neighbour buildings, parking and parks.
// Purely decorative and non-interactive, drawn with a handful of instanced meshes.

/** World x-range the terrain and main road cover, given the site origins. */
export function networkExtent(origins: Vec2[]) {
  const xs = origins.map((o) => o[0]);
  return { minX: Math.min(...xs) - 160, maxX: Math.max(...xs) + 200 };
}

const NORTH_ROAD_Z = -56;
const SOUTH_ROAD_Z = 96;
const CITY_EDGE = 130;
/** Site footprint in site-local x, including its trees (see Ground). */
const SITE_WEST = -48;
const SITE_EAST = 76;
const STREET_CLEAR = ROAD_W / 2 + 2; // half road + sidewalk

interface Part {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY?: number;
  color: string;
}

interface Plan {
  boxes: Part[]; // buildings and cars (cast shadows)
  flats: Part[]; // roads, lot pads, grass (receive only)
  prisms: Part[]; // pitched roofs
  cylinders: Part[]; // chimneys
  trunks: Part[];
  crowns: Part[];
}

type Kind = 'office' | 'smallOffice' | 'factory' | 'shed' | 'house' | 'parking' | 'park';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Muted palette so the three real warehouses stay the focus.
const WALLS = ['#eef2f7', '#e6ebf3', '#f3f0ea', '#ebeef2', '#f5f5f4'];
const GLASS = ['#a9c4e2', '#9fb9d6', '#b4cde6'];
const ROOFS = ['#8d99ae', '#a3b1c6', '#b9a99a', '#9aa9b9', '#c2a98f'];
const HOUSE_ROOFS = ['#c8795a', '#b9846b', '#8f9bb3', '#a7735e'];
const CARS = ['#ef4444', '#f8fafc', '#1e293b', '#3b82f6', '#94a3b8', '#f59e0b', '#e5e7eb'];
const GREENS = ['#86c98a', '#6fbb7d', '#9ad39b'];
const ROAD = '#c9d2e4';

export function buildPlan(origins: Vec2[]): Plan {
  const rand = mulberry32(2024);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const between = (a: number, b: number) => a + rand() * (b - a);
  const plan: Plan = { boxes: [], flats: [], prisms: [], cylinders: [], trunks: [], crowns: [] };
  const { minX, maxX } = networkExtent(origins);
  const ox = origins.map((o) => o[0]).sort((a, b) => a - b);
  const first = ox[0];
  const last = ox[ox.length - 1];

  // --- Streets -----------------------------------------------------------
  const road = (x0: number, x1: number, z0: number, z1: number) =>
    plan.flats.push({ x: (x0 + x1) / 2, y: 0.004, z: (z0 + z1) / 2, sx: x1 - x0, sy: 0.01, sz: z1 - z0, color: ROAD });
  const hRoad = (z: number) => road(minX, maxX, z - ROAD_W / 2, z + ROAD_W / 2);
  const vRoad = (x: number, z0: number, z1: number) => road(x - ROAD_W / 2, x + ROAD_W / 2, z0, z1);

  hRoad(NORTH_ROAD_Z);
  hRoad(SOUTH_ROAD_Z);
  const sideRoads = ox.map((o) => o + SIDE_ROAD_X);
  const outerStreets = [first - 70, first - 140, last + 124, last + 184];
  const gapStreets = ox.slice(0, -1).map((o, i) => (o + SITE_EAST + ox[i + 1] + SITE_WEST) / 2);
  // Site access roads already run north of the main road; extend them both ways.
  sideRoads.forEach((x) => {
    vRoad(x, ROAD_Z + ROAD_W / 2, CITY_EDGE);
    vRoad(x, -CITY_EDGE, -110);
  });
  outerStreets.forEach((x) => vRoad(x, -CITY_EDGE, CITY_EDGE));
  // Between sites the streets serve only the belts, not the gap next to the warehouses.
  gapStreets.forEach((x) => {
    vRoad(x, ROAD_Z + ROAD_W / 2, CITY_EDGE);
    vRoad(x, -CITY_EDGE, NORTH_ROAD_Z + ROAD_W / 2);
  });
  for (const z of [NORTH_ROAD_Z, SOUTH_ROAD_Z])
    for (let x = minX; x < maxX; x += 6)
      if (![...sideRoads, ...outerStreets, ...gapStreets].some((s) => Math.abs(x - s) < ROAD_W / 2 + 1))
        plan.flats.push({ x, y: 0.012, z, sx: 3, sy: 0.01, sz: 0.25, color: '#ffffff' });

  // --- Lots ----------------------------------------------------------------
  const tree = (x: number, z: number, s = between(0.8, 1.2)) => {
    plan.trunks.push({ x, y: 0.7 * s, z, sx: s, sy: s, sz: s, color: '#9a7b5f' });
    plan.crowns.push({ x, y: 2.1 * s, z, sx: s, sy: 1.25 * s, sz: s, color: pick(GREENS) });
  };

  const building = (kind: Kind, cx: number, cz: number, w: number, d: number) => {
    const pad = (color: string, y = 0.008) => plan.flats.push({ x: cx, y, z: cz, sx: w, sy: 0.02, sz: d, color });
    const bw = w - 3;
    const bd = d - 3;
    switch (kind) {
      case 'office':
      case 'smallOffice': {
        pad('#edf0f6');
        const floors = kind === 'office' ? 3 + Math.floor(rand() * 5) : 2;
        const fh = 3.4;
        const h = floors * fh;
        const [tw, td] = kind === 'office' ? [bw * 0.75, bd * 0.7] : [bw, bd * 0.8];
        plan.boxes.push({ x: cx, y: h / 2, z: cz, sx: tw, sy: h, sz: td, color: pick(WALLS) });
        const glass = pick(GLASS);
        for (let i = 0; i < floors; i++)
          plan.boxes.push({ x: cx, y: i * fh + fh * 0.55, z: cz, sx: tw + 0.08, sy: 1.3, sz: td + 0.08, color: glass });
        plan.boxes.push({ x: cx - tw * 0.2, y: h + 0.6, z: cz, sx: Math.min(3, tw * 0.3), sy: 1.2, sz: Math.min(3, td * 0.3), color: '#cbd5e1' });
        break;
      }
      case 'factory': {
        pad('#edf0f6');
        const h = between(6.5, 9);
        plan.boxes.push({ x: cx, y: h / 2, z: cz, sx: bw, sy: h, sz: bd, color: pick(WALLS) });
        // Ridge along the longer side.
        const alongX = bw > bd;
        plan.prisms.push({
          x: cx, y: h, z: cz,
          sx: (alongX ? bd : bw) + 0.6, sy: 2.4, sz: (alongX ? bw : bd) + 0.6,
          rotY: alongX ? Math.PI / 2 : 0,
          color: pick(ROOFS),
        });
        plan.cylinders.push({ x: cx + bw / 2 - 1.5, y: (h + 7) / 2, z: cz - bd / 2 + 1.5, sx: 0.8, sy: h + 7, sz: 0.8, color: '#d5dbe4' });
        plan.cylinders.push({ x: cx + bw / 2 - 1.5, y: h + 6.5, z: cz - bd / 2 + 1.5, sx: 0.85, sy: 1, sz: 0.85, color: '#e07a5f' });
        break;
      }
      case 'shed': {
        pad('#edf0f6');
        const h = between(4.5, 6.5);
        plan.boxes.push({ x: cx, y: h / 2, z: cz, sx: bw, sy: h, sz: bd, color: pick(WALLS) });
        plan.boxes.push({ x: cx, y: h + 0.2, z: cz, sx: bw + 0.5, sy: 0.4, sz: bd + 0.5, color: pick(ROOFS) });
        plan.boxes.push({ x: cx, y: 1.8, z: cz + bd / 2 + 0.03, sx: Math.min(4, bw * 0.4), sy: 3.6, sz: 0.1, color: '#94a3b8' });
        break;
      }
      case 'house': {
        pad('#e3eedd');
        // Two small houses per lot, with a tree between.
        for (const off of [-1, 1]) {
          const hx = cx + off * (w / 4);
          const hw = Math.min(8, w / 2 - 2);
          plan.boxes.push({ x: hx, y: 1.7, z: cz, sx: hw, sy: 3.4, sz: Math.min(8, bd), color: pick(WALLS) });
          plan.prisms.push({ x: hx, y: 3.4, z: cz, sx: hw + 0.6, sy: 2.2, sz: Math.min(8, bd) + 0.6, color: pick(HOUSE_ROOFS) });
        }
        tree(cx, cz + d / 2 - 2);
        break;
      }
      case 'parking': {
        pad('#d3d9e4', 0.01);
        for (let x = cx - bw / 2 + 1.5; x < cx + bw / 2 - 1; x += 3)
          for (const row of [-1, 1]) {
            if (rand() < 0.3) continue;
            const z = cz + row * (bd / 4);
            const color = pick(CARS);
            plan.boxes.push({ x, y: 0.5, z, sx: 1.8, sy: 0.8, sz: 4, color });
            plan.boxes.push({ x, y: 1.15, z: z - 0.2, sx: 1.6, sy: 0.6, sz: 2.2, color });
          }
        break;
      }
      case 'park': {
        pad('#d3ebd0', 0.009);
        const n = 2 + Math.floor((w * d) / 120);
        for (let i = 0; i < n; i++) tree(cx + between(-bw / 2, bw / 2), cz + between(-bd / 2, bd / 2));
        break;
      }
    }
  };

  /** Pack lots of random width along x between x0..x1 in the z-band z0..z1. */
  const fillRow = (x0: number, x1: number, z0: number, z1: number, kinds: Kind[]) => {
    let x = x0;
    while (x1 - x > 10) {
      const w = Math.min(between(12, 22), x1 - x);
      building(pick(kinds), x + w / 2, (z0 + z1) / 2, w, z1 - z0);
      x += w + 3;
    }
  };

  /** Split [a, b] at street centrelines, leaving road + sidewalk clear. */
  const spans = (a: number, b: number, streets: number[]) => {
    const cuts = [...streets].filter((s) => s > a && s < b).sort((p, q) => p - q);
    const out: [number, number][] = [];
    let start = a;
    for (const s of cuts) {
      out.push([start, s - STREET_CLEAR]);
      start = s + STREET_CLEAR;
    }
    out.push([start, b]);
    return out.filter(([p, q]) => q - p > 10);
  };

  const allStreets = [...sideRoads, ...outerStreets, ...gapStreets];
  const belt = (rows: [number, number, Kind[]][]) =>
    spans(minX + 4, maxX - 4, allStreets).forEach(([a, b]) => rows.forEach(([z0, z1, kinds]) => fillRow(a, b, z0, z1, kinds)));

  // South of the main road sits in front of the camera: keep it low.
  belt([
    [48, 70, ['shed', 'parking', 'smallOffice', 'shed', 'park']],
    [74, 90, ['house', 'house', 'shed', 'park', 'parking']],
    [102, 124, ['house', 'house', 'park', 'house']],
  ]);
  // North is behind the warehouses from the default view: taller blocks are fine.
  belt([
    [-84, -62, ['office', 'factory', 'shed', 'office', 'parking']],
    [-110, -88, ['factory', 'office', 'factory', 'park', 'office']],
  ]);
  // Either side of the network, alongside the main road.
  const sideZones: [number, number][] = [
    [minX + 4, first + SITE_WEST - 2],
    [last + SITE_EAST + 2, maxX - 4],
  ];
  sideZones.forEach(([a, b]) =>
    spans(a, b, outerStreets).forEach(([p, q]) => {
      fillRow(p, q, -44, -14, ['factory', 'shed', 'office', 'parking']);
      fillRow(p, q, -10, 20, ['shed', 'factory', 'parking', 'smallOffice']);
    }),
  );
  // Narrow green strips between neighbouring warehouses.
  gapStreets.forEach((g) => building('park', g, -8, 12, 52));

  return plan;
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const prismGeo = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0);
  shape.lineTo(0.5, 0);
  shape.lineTo(0, 1);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
})();
const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 12);
const trunkGeo = new THREE.CylinderGeometry(0.15, 0.2, 1.4, 6);
const crownGeo = new THREE.IcosahedronGeometry(1.2, 0);
const matte = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 });
const flatMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true });

function Instances({ parts, geometry, material, shadows = true }: {
  parts: Part[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  shadows?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    parts.forEach((p, i) => {
      q.setFromAxisAngle(up, p.rotY ?? 0);
      m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.sx, p.sy, p.sz));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(p.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [parts]);
  if (!parts.length) return null;
  return (
    <instancedMesh
      key={parts.length}
      ref={ref}
      args={[geometry, material, parts.length]}
      castShadow={shadows}
      receiveShadow
      raycast={() => null}
    />
  );
}

/** Streets, neighbour buildings, parking and parks around the warehouse network. */
export function City({ origins }: { origins: Vec2[] }) {
  const key = origins.map((o) => o.join(',')).join(';');
  // Recompute only when the site layout changes, not on every new origins array.
  const plan = useMemo(() => buildPlan(origins), [key]);
  return (
    <group>
      <Instances parts={plan.flats} geometry={unitBox} material={flatMat} shadows={false} />
      <Instances parts={plan.boxes} geometry={unitBox} material={matte} />
      <Instances parts={plan.prisms} geometry={prismGeo} material={matte} />
      <Instances parts={plan.cylinders} geometry={unitCylinder} material={matte} />
      <Instances parts={plan.trunks} geometry={trunkGeo} material={matte} />
      <Instances parts={plan.crowns} geometry={crownGeo} material={crownMat} />
    </group>
  );
}
