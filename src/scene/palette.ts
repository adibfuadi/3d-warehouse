import type { DockStatus, ForkliftStatus, ProductCategory, ShipmentType, TruckStatus } from '../data/types';

// Tuned for the light theme: each passes 3:1 against white panels.
export const STATUS = {
  good: '#16a34a',
  warn: '#d97706',
  bad: '#dc2626',
  info: '#2563eb',
  muted: '#64748b',
};

export const CATEGORY_COLOR: Record<ProductCategory, string> = {
  electronics: '#60a5fa',
  apparel: '#c084fc',
  grocery: '#86efac',
  hardware: '#fdba74',
};

export const DOCK_STATUS_COLOR: Record<DockStatus, string> = {
  available: STATUS.good,
  occupied: STATUS.warn,
  maintenance: STATUS.bad,
};

export const TRUCK_STATUS_COLOR: Record<TruckStatus, string> = {
  en_route: STATUS.muted,
  waiting: STATUS.warn,
  loading: STATUS.info,
  unloading: STATUS.info,
  departed: STATUS.muted,
};

export const FORKLIFT_STATUS_COLOR: Record<ForkliftStatus, string> = {
  idle: STATUS.muted,
  moving: STATUS.info,
  working: STATUS.good,
  charging: STATUS.warn,
  maintenance: STATUS.bad,
};

export const CARRIER_COLOR: Record<string, string> = {
  'JNE Cargo': '#dc2626',
  SiCepat: '#e11d48',
  'Lalamove Freight': '#f97316',
  'Pos Logistik': '#2563eb',
};

// Validated pair for the white panel surface (lightness band + CVD separation).
export const SHIPMENT_TYPE_COLOR: Record<ShipmentType, string> = {
  inbound: '#3b6fd8',
  outbound: '#c4507f',
};

/** Brand blue used for buildings, cabs and accents in the 3D scene. */
export const BRAND = {
  blue: '#2f62e6',
  blueDark: '#1f47b8',
  wall: '#eef2fb',
  trim: '#3a6cf0',
};
