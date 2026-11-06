import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { create } from 'zustand';
import { SITE_VIEW_CENTER, toWorld } from '../data/layout';
import type { Selection, Vec2, WarehouseData } from '../data/types';
import { useWarehouse } from '../store/useWarehouse';
import { isOnMap, truckPlacement } from './truckPlacement';

/** Default isometric view of the first site (site-local); "home" returns here for the active site. */
export const CAMERA_HOME = {
  position: [108, 82, 76] as [number, number, number],
  target: [14, 0, 0] as [number, number, number],
  zoom: 11,
};
const MIN_ZOOM = 2.5; // far enough out to see the whole network
const MAX_ZOOM = 40;
export const CAMERA_ZOOM_LIMITS = { min: MIN_ZOOM, max: MAX_ZOOM };

/** Ground footprint of the camera view, for the minimap. Kept out of the main store. */
export const useCameraView = create<{ footprint: Vec2[] }>(() => ({ footprint: [] }));

type CameraCommand = 'zoomIn' | 'zoomOut' | 'rotateLeft' | 'rotateRight' | 'home';
/** UI buttons push commands here; the rig inside the Canvas carries them out. */
export const useCameraCommands = create<{ seq: number; command: CameraCommand | null; send: (c: CameraCommand) => void }>(
  (set) => ({ seq: 0, command: null, send: (command) => set((s) => ({ seq: s.seq + 1, command })) }),
);

/** World-map point to centre on for a selected entity, or null if it isn't on the map. */
export function entityPosition(d: WarehouseData, sel: NonNullable<Selection>): Vec2 | null {
  const local = localPosition(d, sel);
  if (!local) return null;
  const list = { rack: d.inventory, dock: d.docks, truck: d.trucks, forklift: d.forklifts }[sel.kind];
  const site = d.sites.find((s) => s.id === list.find((x) => x.id === sel.id)?.siteId);
  return site ? toWorld(site.origin, local) : local;
}

function localPosition(d: WarehouseData, sel: NonNullable<Selection>): Vec2 | null {
  switch (sel.kind) {
    case 'rack':
      return d.inventory.find((x) => x.id === sel.id)?.position ?? null;
    case 'dock':
      return d.docks.find((x) => x.id === sel.id)?.position ?? null;
    case 'forklift':
      return d.forklifts.find((x) => x.id === sel.id)?.position ?? null;
    case 'truck': {
      const truck = d.trucks.find((x) => x.id === sel.id);
      const p = truck && truckPlacement(truck, d);
      return p && isOnMap(p) ? p : null;
    }
  }
}

interface PanControls {
  target: THREE.Vector3;
  update: () => void;
  addEventListener: (type: 'start', fn: () => void) => void;
  removeEventListener: (type: 'start', fn: () => void) => void;
}

/** Where an in-flight camera move is heading; any part may be left out. */
interface Goal {
  target?: THREE.Vector3;
  /** Camera position relative to the target. */
  offset?: THREE.Vector3;
  zoom?: number;
}

const FLY_RATE = 5;
/** How often to re-check which site the camera is looking at. */
const SITE_CHECK_EVERY_S = 0.3;
const FOOTPRINT_EVERY_S = 0.1;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

/** Flies the camera for focus requests and view buttons, and reports what part of the floor is in view. */
export function CameraRig() {
  const controls = useThree((s) => s.controls) as unknown as PanControls | null;
  const camera = useThree((s) => s.camera);
  const request = useWarehouse((s) => s.focusRequest);
  const commandSeq = useCameraCommands((s) => s.seq);
  const goal = useRef<Goal | null>(null);
  const sinceFootprint = useRef(Infinity);
  const sinceSiteCheck = useRef(0);

  useEffect(() => {
    if (!request) return;
    const p = request.point ?? (request.selection && entityPosition(useWarehouse.getState(), request.selection));
    if (p) goal.current = { target: new THREE.Vector3(p[0], 0, p[1]) };
  }, [request]);

  useEffect(() => {
    const { command } = useCameraCommands.getState();
    if (!command || !controls) return;
    const offset = camera.position.clone().sub(controls.target);
    const zoom = goal.current?.zoom ?? camera.zoom;
    switch (command) {
      case 'zoomIn':
        goal.current = { ...goal.current, zoom: Math.min(MAX_ZOOM, zoom * 1.35) };
        break;
      case 'zoomOut':
        goal.current = { ...goal.current, zoom: Math.max(MIN_ZOOM, zoom / 1.35) };
        break;
      case 'rotateLeft':
      case 'rotateRight':
        goal.current = {
          ...goal.current,
          offset: offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), ((command === 'rotateLeft' ? 1 : -1) * Math.PI) / 4),
        };
        break;
      case 'home': {
        const { sites, activeSiteId } = useWarehouse.getState();
        const origin = sites.find((s) => s.id === activeSiteId)?.origin ?? [0, 0];
        const [x, z] = toWorld(origin, SITE_VIEW_CENTER);
        const target = new THREE.Vector3(x, 0, z);
        const homeOffset = new THREE.Vector3(...CAMERA_HOME.position).sub(new THREE.Vector3(...CAMERA_HOME.target));
        goal.current = { target, offset: homeOffset, zoom: CAMERA_HOME.zoom };
        break;
      }
    }
  }, [commandSeq, camera, controls]);

  // Any manual pan/rotate cancels an in-flight camera move.
  useEffect(() => {
    if (!controls) return;
    const cancel = () => (goal.current = null);
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener('start', cancel);
  }, [controls]);

  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const ray = useRef(new THREE.Raycaster());

  useFrame((_, delta) => {
    if (!controls) return;
    const g = goal.current;
    if (g) {
      const k = 1 - Math.exp(-delta * FLY_RATE);
      let done = true;
      const offset = camera.position.clone().sub(controls.target);
      if (g.target) {
        const step = g.target.clone().sub(controls.target);
        if (step.length() > 0.05) done = false;
        controls.target.addScaledVector(step, k);
      }
      if (g.offset) {
        // Slerp-like: rotate the offset direction towards the goal, keep its length.
        const len = offset.length();
        const dir = offset.normalize().lerp(g.offset.clone().normalize(), k).normalize();
        if (dir.angleTo(g.offset) > 0.002) done = false;
        offset.copy(dir.multiplyScalar(len));
      }
      camera.position.copy(controls.target).add(offset);
      if (g.zoom != null) {
        camera.zoom += (g.zoom - camera.zoom) * k;
        if (Math.abs(g.zoom - camera.zoom) > 0.02) done = false;
        camera.updateProjectionMatrix();
      }
      controls.update();
      if (done) goal.current = null;
    }

    // The site nearest the centre of view becomes the active one, so panels follow
    // what you are looking at. Skipped mid-flight so a fly-to isn't undone halfway.
    sinceSiteCheck.current += delta;
    if (!goal.current && sinceSiteCheck.current > SITE_CHECK_EVERY_S) {
      sinceSiteCheck.current = 0;
      const { sites, activeSiteId, setActiveSite } = useWarehouse.getState();
      const dist = (o: Vec2) => {
        const [x, z] = toWorld(o, SITE_VIEW_CENTER);
        return Math.hypot(controls.target.x - x, controls.target.z - z);
      };
      const nearest = sites.reduce((a, b) => (dist(b.origin) < dist(a.origin) ? b : a));
      // Deferred out of the frame loop: a store update here re-renders React mid-frame,
      // which races drei <Html> unmounts (labels of the deselected object).
      if (nearest.id !== activeSiteId) setTimeout(() => setActiveSite(nearest.id, false), 0);
    }

    sinceFootprint.current += delta;
    if (sinceFootprint.current < FOOTPRINT_EVERY_S) return;
    sinceFootprint.current = 0;
    const footprint = CORNERS.map(([x, y]) => {
      ray.current.setFromCamera(new THREE.Vector2(x, y), camera);
      const hit = ray.current.ray.intersectPlane(plane.current, new THREE.Vector3());
      // Corners above the horizon: clamp to a far point along the view direction.
      const p = hit ?? ray.current.ray.at(300, new THREE.Vector3());
      return [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10] as Vec2;
    });
    const prev = useCameraView.getState().footprint;
    if (prev.some((p, i) => p[0] !== footprint[i][0] || p[1] !== footprint[i][1]) || !prev.length) {
      useCameraView.setState({ footprint });
    }
  });

  return null;
}
