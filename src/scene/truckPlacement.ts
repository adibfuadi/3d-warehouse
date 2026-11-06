import { DOCK_X } from '../data/layout';
import type { Truck, Vec2, WarehouseData } from '../data/types';

// Where a truck stands and how it drives through the yard is a view concern
// (the data only says "docked at D2", "waiting" or "ETA 6 min"). Shared by the
// 3D truck, the camera and the minimap. All coordinates are site-local.

export const TRAILER_LEN = 7;
/** Truck origin sits mid-rig; the trailer rear is this far behind it. */
export const MODEL_OFFSET = TRAILER_LEN / 2 + 1;
/** Centre line of the public road south of the site. */
export const ROAD_Z = 30;
/** Site access road (north–south) — must match Ground's SIDE_ROAD_X. */
const ACCESS_X = 64;

// Traffic keeps left (Indonesia): eastbound uses the north half of the main road.
const ROAD_EAST_Z = ROAD_Z - 2;
const ROAD_WEST_Z = ROAD_Z + 2;
const ACCESS_NORTH_X = ACCESS_X - 2;
const ACCESS_SOUTH_X = ACCESS_X + 2;

/** Yard circulation lane between the docked trucks and the waiting column. */
export const LANE_X = 44;
/** Waiting trucks park nose-north in a column on the east side of the yard. */
export const QUEUE_X = 54;
const DOCKED_X = DOCK_X + 1.9 + MODEL_OFFSET;
const GATE: Vec2 = [LANE_X, 23];
const YARD_TOP_Z = -21;
/** Trucks appear/disappear on the access road just south of the main road (scaled in/out). */
export const SPAWN: Vec2 = [ACCESS_NORTH_X, 72];
export const DESPAWN: Vec2 = [ACCESS_SOUTH_X, 72];
/** Real seconds before arrival that a truck starts its drive in (≈ route length / speed). */
export const APPROACH_SECONDS = 9;

export const queueSlotZ = (k: number) => -16.5 + k * 10.5;
export const QUEUE_SLOTS = 4;

export const OFF_MAP: Vec2 = SPAWN;

/** Logical stop a truck is heading for, derived from its data. */
export type NavNode =
  | { kind: 'hidden' }
  | { kind: 'gate' }
  | { kind: 'queue'; slot: number }
  | { kind: 'dock'; z: number }
  | { kind: 'exit' };

export interface Waypoint {
  p: Vec2;
  /** Drive this leg backwards (trailer first), e.g. into a dock. */
  reverse?: boolean;
}

/** Heading (rotation.y) for a model whose nose points +x, facing along (dx, dz). */
export const headingOf = (dx: number, dz: number) => Math.atan2(-dz, dx);
const NORTH = headingOf(0, -1);
const EAST = headingOf(1, 0);

export function navNodeFor(truck: Truck, dockZ: number | undefined, queueIndex: number): NavNode {
  switch (truck.status) {
    case 'loading':
    case 'unloading':
      return dockZ != null ? { kind: 'dock', z: dockZ } : { kind: 'gate' };
    case 'waiting':
      return { kind: 'queue', slot: Math.max(0, queueIndex) };
    case 'en_route':
      return truck.etaMinutes <= APPROACH_SECONDS ? { kind: 'gate' } : { kind: 'hidden' };
    case 'departed':
      return { kind: 'exit' };
  }
}

export const navKey = (n: NavNode) =>
  n.kind === 'queue' ? `queue:${n.slot}` : n.kind === 'dock' ? `dock:${n.z}` : n.kind;

/** Where a truck rests at a stop, used for first placement and final alignment. */
export function restPose(n: NavNode): { p: Vec2; heading: number } {
  switch (n.kind) {
    case 'dock':
      return { p: [DOCKED_X, n.z], heading: EAST };
    case 'queue':
      return { p: [QUEUE_X, queueSlotZ(n.slot)], heading: NORTH };
    case 'gate':
      return { p: GATE, heading: NORTH };
    case 'exit':
      return { p: DESPAWN, heading: headingOf(0, 1) };
    case 'hidden':
      return { p: SPAWN, heading: NORTH };
  }
}

// Building blocks of every route.
const arrive: Waypoint[] = [{ p: [ACCESS_NORTH_X, ROAD_WEST_Z] }, { p: [LANE_X, ROAD_WEST_Z] }, { p: GATE }];
const leave: Waypoint[] = [{ p: [LANE_X, ROAD_EAST_Z] }, { p: [ACCESS_SOUTH_X, ROAD_EAST_Z] }, { p: DESPAWN }];
const intoDock = (z: number): Waypoint[] => [{ p: [LANE_X, z] }, { p: [DOCKED_X, z], reverse: true }];
const intoQueue = (slot: number): Waypoint[] => [{ p: [QUEUE_X, GATE[1]] }, { p: [QUEUE_X, queueSlotZ(slot)] }];

/** Path from one stop to the next along roads and yard lanes. */
export function route(from: NavNode, to: NavNode): Waypoint[] {
  if (to.kind === 'hidden') return [];
  switch (from.kind) {
    case 'hidden':
    case 'exit':
      if (to.kind === 'gate') return arrive;
      if (to.kind === 'queue') return [...arrive, ...intoQueue(to.slot)];
      if (to.kind === 'dock') return [...arrive, ...intoDock(to.z)];
      return [];
    case 'gate':
      if (to.kind === 'queue') return intoQueue(to.slot);
      if (to.kind === 'dock') return intoDock(to.z);
      if (to.kind === 'exit') return leave;
      return [];
    case 'queue':
      if (to.kind === 'queue') return [{ p: [QUEUE_X, queueSlotZ(to.slot)] }];
      // Pull forward out of the column, round the top of the yard, down the lane.
      if (to.kind === 'dock') return [{ p: [QUEUE_X, YARD_TOP_Z] }, { p: [LANE_X, YARD_TOP_Z] }, ...intoDock(to.z)];
      return [{ p: [QUEUE_X, GATE[1]] }, ...leave];
    case 'dock':
      if (to.kind === 'exit') return [{ p: [LANE_X, from.z] }, ...leave];
      if (to.kind === 'dock') return [{ p: [LANE_X, from.z] }, ...intoDock(to.z)];
      if (to.kind === 'queue') return [{ p: [LANE_X, from.z] }, { p: GATE }, ...intoQueue(to.slot)];
      return [{ p: [LANE_X, from.z] }, { p: GATE }];
  }
}

/** Resting spot for a truck (dock or queue slot), or OFF_MAP while it is on the road. */
export function truckPlacement(truck: Truck, d: Pick<WarehouseData, 'docks' | 'trucks'>): Vec2 {
  if (truck.status === 'loading' || truck.status === 'unloading') {
    const dock = d.docks.find((x) => x.id === truck.dockId);
    if (dock) return [DOCKED_X, dock.position[1]];
  }
  if (truck.status === 'waiting') {
    const queue = d.trucks.filter((t) => t.siteId === truck.siteId && t.status === 'waiting');
    return [QUEUE_X, queueSlotZ(Math.max(0, queue.findIndex((t) => t.id === truck.id)))];
  }
  return OFF_MAP;
}

export const isOnMap = (p: Vec2) => p !== OFF_MAP;
