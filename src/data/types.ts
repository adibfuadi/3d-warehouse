// Domain model for WareTrack. The 3D scene is only one view over this data —
// nothing here knows about meshes, cameras, or React.

export type ID = string;

/** Site-local floor coordinates in meters: [x, z]. */
export type Vec2 = [number, number];

export interface Site {
  id: ID;
  /** Short code shown on badges, e.g. "JKT". */
  code: string;
  name: string;
  city: string;
  /** Where the site sits on the shared network map; entity positions are relative to it. */
  origin: Vec2;
}

export interface InventoryLocation {
  id: ID;
  siteId: ID;
  code: string; // e.g. "B-04"
  position: Vec2;
  sku: string;
  productName: string;
  category: ProductCategory;
  quantity: number;
  capacity: number;
  reorderPoint: number;
}

export type ProductCategory = 'electronics' | 'apparel' | 'grocery' | 'hardware';

export type DockStatus = 'available' | 'occupied' | 'maintenance';

export interface Dock {
  id: ID;
  siteId: ID;
  code: string;
  position: Vec2;
  status: DockStatus;
  truckId: ID | null;
}

export type TruckStatus = 'en_route' | 'waiting' | 'loading' | 'unloading' | 'departed';

export interface Truck {
  id: ID;
  siteId: ID;
  plate: string;
  carrier: string;
  driver: string;
  status: TruckStatus;
  dockId: ID | null;
  shipmentId: ID | null;
  /** Sim-minutes until arrival (en_route) or until respawn (departed). */
  etaMinutes: number;
  /** 0..1 progress of loading/unloading. */
  progress: number;
}

export type ForkliftStatus = 'idle' | 'moving' | 'working' | 'charging' | 'maintenance';

export type ForkliftTaskType = 'putaway' | 'pick' | 'charge';

export interface ForkliftTask {
  type: ForkliftTaskType;
  targetId: ID | null; // rack id for putaway/pick
  label: string;
}

export interface Forklift {
  id: ID;
  siteId: ID;
  code: string;
  operator: string;
  /** Make and model, e.g. "Toyota 8FBE18". */
  model: string;
  status: ForkliftStatus;
  battery: number; // 0..100
  position: Vec2;
  path: Vec2[];
  task: ForkliftTask | null;
  /** Seconds left in the current "working" step. */
  workLeft: number;
  /** Pallet moves completed today. */
  movesToday: number;
}

export type ShipmentType = 'inbound' | 'outbound';
export type ShipmentStatus = 'scheduled' | 'in_progress' | 'completed' | 'delayed';

export interface ShipmentLine {
  sku: string;
  qty: number;
}

export interface Shipment {
  id: ID;
  siteId: ID;
  type: ShipmentType;
  truckId: ID;
  /** Destination city for outbound, origin city for inbound. */
  counterparty: string;
  status: ShipmentStatus;
  /** Sim-time in minutes since midnight. */
  scheduledAt: number;
  arrivedAt: number | null;
  /** Dock the shipment was handled at, once assigned. */
  dockId: ID | null;
  dockedAt: number | null;
  completedAt: number | null;
  lines: ShipmentLine[];
}

export interface WarehouseData {
  sites: Site[];
  activeSiteId: ID;
  inventory: InventoryLocation[];
  docks: Dock[];
  trucks: Truck[];
  forklifts: Forklift[];
  shipments: Shipment[];
  /** Sim clock: minutes since midnight. */
  simTime: number;
}

export type EntityKind = 'rack' | 'dock' | 'truck' | 'forklift';
export type Selection = { kind: EntityKind; id: ID } | null;
