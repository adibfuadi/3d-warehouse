import type { Vec2 } from './types';

// Physical floor plan of a site, in meters. Building spans x ∈ [-28, 26],
// z ∈ [-20, 20]; dock doors sit on the east wall, the truck yard lies beyond.

export const BUILDING = { minX: -28, maxX: 26, minZ: -20, maxZ: 20 };

export const RACK_ROWS_Z = [-12, -6, 0, 6, 12];
export const RACK_BAYS_X = [-21, -17, -13, -9, -5, -1, 3, 7];
export const RACK_SIZE = { width: 3.6, depth: 1.4, height: 2.6 };

/** North–south corridor between the racks and the dock staging area. */
export const CORRIDOR_X = 14;

export const DOCK_X = BUILDING.maxX;

export const CHARGER: Vec2 = [CORRIDOR_X, -18];

/** Site-local point the camera centres on to frame a whole site (building + yard). */
export const SITE_VIEW_CENTER: Vec2 = [14, 0];

/** Site-local floor coordinates → shared network map coordinates. */
export function toWorld(origin: Vec2, p: Vec2): Vec2 {
  return [origin[0] + p[0], origin[1] + p[1]];
}

/** Point in the aisle in front of a rack where a forklift works. */
export function rackAccessPoint(rack: Vec2): Vec2 {
  return [rack[0], rack[1] + 3];
}

/** Point in the staging area in front of a dock door. */
export function dockStagingPoint(dock: Vec2): Vec2 {
  return [DOCK_X - 4, dock[1]];
}

/** Manhattan route via the main corridor so forklifts stay in aisles. */
export function routeTo(from: Vec2, to: Vec2): Vec2[] {
  return [
    [CORRIDOR_X, from[1]],
    [CORRIDOR_X, to[1]],
    to,
  ];
}
