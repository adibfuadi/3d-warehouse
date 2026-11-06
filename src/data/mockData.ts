import { CHARGER, DOCK_X, RACK_BAYS_X, RACK_ROWS_Z, rackAccessPoint } from './layout';
import { DOCK_JOB_MINUTES } from './rules';
import type {
  Dock,
  Forklift,
  InventoryLocation,
  ProductCategory,
  Shipment,
  Site,
  Truck,
  WarehouseData,
} from './types';

const PRODUCTS: { sku: string; name: string; category: ProductCategory }[] = [
  { sku: 'EL-1042', name: 'Wireless Earbuds', category: 'electronics' },
  { sku: 'EL-2210', name: 'USB-C Charger 65W', category: 'electronics' },
  { sku: 'EL-3307', name: '27" Monitor', category: 'electronics' },
  { sku: 'AP-0118', name: 'Cotton T-Shirt', category: 'apparel' },
  { sku: 'AP-0452', name: 'Running Shoes', category: 'apparel' },
  { sku: 'AP-0907', name: 'Rain Jacket', category: 'apparel' },
  { sku: 'GR-5521', name: 'Instant Noodles (box)', category: 'grocery' },
  { sku: 'GR-5630', name: 'Bottled Water 24pk', category: 'grocery' },
  { sku: 'GR-5788', name: 'Coffee Beans 1kg', category: 'grocery' },
  { sku: 'HW-7012', name: 'Cordless Drill', category: 'hardware' },
  { sku: 'HW-7155', name: 'Steel Shelving Kit', category: 'hardware' },
  { sku: 'HW-7389', name: 'LED Work Light', category: 'hardware' },
];

const CARRIERS = ['JNE Cargo', 'SiCepat', 'Lalamove Freight', 'Pos Logistik'];
const FORKLIFT_MODELS = ['Toyota 8FBE18', 'Linde E20', 'Jungheinrich EFG 216', 'Hyster J2.0XN'];
export const CITIES = ['Bandung', 'Semarang', 'Yogyakarta', 'Malang', 'Denpasar', 'Palembang', 'Makassar', 'Balikpapan', 'Pekanbaru', 'Cirebon'];
const DRIVERS = ['Budi S.', 'Andi P.', 'Rizky H.', 'Dewi K.', 'Fajar M.', 'Sari W.', 'Yoga T.', 'Nanda R.'];

/** Each site differs in size and staffing; layout stays on the shared floor grid. */
interface SiteConfig extends Site {
  seed: number;
  platePrefix: string;
  rackRows: number;
  rackBays: number;
  docks: number;
  maintenanceDock: number | null;
  trucks: number;
  operators: string[];
}

const SITE_CONFIGS: SiteConfig[] = [
  {
    id: 'site-jkt', code: 'JKT', name: 'Jakarta DC-1', city: 'Cikarang', origin: [0, 0], seed: 42, platePrefix: 'B',
    rackRows: 5, rackBays: 8, docks: 5, maintenanceDock: 3, trucks: 8,
    operators: ['Agus', 'Rina', 'Hendra', 'Maya', 'Joko', 'Tari'],
  },
  {
    id: 'site-sby', code: 'SBY', name: 'Surabaya DC-2', city: 'Rungkut', origin: [140, 0], seed: 7, platePrefix: 'L',
    rackRows: 4, rackBays: 7, docks: 4, maintenanceDock: null, trucks: 6,
    operators: ['Wahyu', 'Putri', 'Dimas', 'Lina'],
  },
  {
    id: 'site-kno', code: 'KNO', name: 'Medan DC-3', city: 'Belawan', origin: [280, 0], seed: 1337, platePrefix: 'BK',
    rackRows: 3, rackBays: 6, docks: 3, maintenanceDock: null, trucks: 5,
    operators: ['Ucok', 'Ria', 'Togar'],
  },
];

// Deterministic PRNG so every reload starts from the same world.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randomPlate = (rand: () => number, prefix: string) => {
  const letters = 'ABDEFGHKLNRSTZ';
  const l = () => letters[Math.floor(rand() * letters.length)];
  return `${prefix} ${1000 + Math.floor(rand() * 8999)} ${l()}${l()}${l()}`;
};

/** Dock doors spaced 7 m apart, centred on the east wall. */
function dockZs(count: number) {
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * 7);
}

const START_TIME = 8 * 60; // 08:00

export function createInitialData(): WarehouseData {
  const data: WarehouseData = {
    sites: SITE_CONFIGS.map(({ id, code, name, city, origin }) => ({ id, code, name, city, origin })),
    activeSiteId: SITE_CONFIGS[0].id,
    inventory: [],
    docks: [],
    trucks: [],
    forklifts: [],
    shipments: [],
    simTime: START_TIME,
  };
  // Shipment numbers are global across the network.
  let shipmentNo = 2301;
  for (const cfg of SITE_CONFIGS) shipmentNo = generateSite(cfg, data, shipmentNo);
  return data;
}

function generateSite(cfg: SiteConfig, out: WarehouseData, shipmentNo: number) {
  const rand = mulberry32(cfg.seed);
  const sid = cfg.id;
  const key = cfg.code.toLowerCase();

  const inventory: InventoryLocation[] = [];
  RACK_ROWS_Z.slice(0, cfg.rackRows).forEach((z, row) => {
    RACK_BAYS_X.slice(0, cfg.rackBays).forEach((x, bay) => {
      const p = PRODUCTS[Math.floor(rand() * PRODUCTS.length)];
      const capacity = 120;
      inventory.push({
        id: `${key}-rack-${row}-${bay}`,
        siteId: sid,
        code: `${String.fromCharCode(65 + row)}-${String(bay + 1).padStart(2, '0')}`,
        position: [x, z],
        sku: p.sku,
        productName: p.name,
        category: p.category,
        quantity: Math.floor(rand() * capacity),
        capacity,
        reorderPoint: 25,
      });
    });
  });

  const docks: Dock[] = dockZs(cfg.docks).map((z, i) => ({
    id: `${key}-dock-${i + 1}`,
    siteId: sid,
    code: `D${i + 1}`,
    position: [DOCK_X, z],
    status: i === cfg.maintenanceDock ? 'maintenance' : 'available',
    truckId: null,
  }));
  const usableDocks = docks.filter((d) => d.status !== 'maintenance');

  const trucks: Truck[] = Array.from({ length: cfg.trucks }, (_, i) => ({
    id: `${key}-truck-${i + 1}`,
    siteId: sid,
    plate: randomPlate(rand, cfg.platePrefix),
    carrier: CARRIERS[(i + cfg.seed) % CARRIERS.length],
    driver: DRIVERS[(i + cfg.seed) % DRIVERS.length],
    status: 'en_route',
    dockId: null,
    shipmentId: null,
    etaMinutes: 0,
    progress: 0,
  }));

  // Shipments already handled earlier today (05:20–07:45), so KPIs and the
  // timeline start with history. Each takes the dock that frees up first.
  const shipments: Shipment[] = [];
  const dockFreeAt = new Map(usableDocks.map((d) => [d.id, 0]));
  const historyCount = Math.round(15 * (usableDocks.length / 4));
  const spacing = Math.round(120 / historyCount);
  for (let i = 0; i < historyCount; i++) {
    const scheduledAt = 5 * 60 + 20 + i * spacing;
    const arrivedAt = scheduledAt + Math.round((rand() - 0.55) * 16);
    const [dockId, freeAt] = [...dockFreeAt].sort((a, b) => a[1] - b[1])[0];
    const dockedAt = Math.max(arrivedAt, freeAt) + Math.floor(rand() * 4);
    const completedAt = dockedAt + DOCK_JOB_MINUTES;
    dockFreeAt.set(dockId, completedAt);
    shipments.push({
      id: `SHP-${shipmentNo++}`,
      siteId: sid,
      type: i % 3 === 0 ? 'outbound' : 'inbound',
      truckId: trucks[i % trucks.length].id,
      counterparty: CITIES[Math.floor(rand() * CITIES.length)],
      status: 'completed',
      scheduledAt,
      arrivedAt,
      dockId,
      dockedAt,
      completedAt,
      lines: randomLines(rand),
    });
  }

  // Current jobs: fill all but one usable dock, the rest of the fleet is on the road.
  const dockedCount = Math.max(1, usableDocks.length - 1);
  trucks.forEach((truck, i) => {
    const dock = i < dockedCount ? usableDocks[i] : null;
    const type = i % 2 === 0 ? 'inbound' : 'outbound';
    const progress = dock ? rand() * 0.6 : 0;
    const shipmentId = `SHP-${shipmentNo++}`;
    if (dock) {
      dock.status = 'occupied';
      dock.truckId = truck.id;
    }
    Object.assign(truck, {
      status: dock ? (type === 'inbound' ? 'unloading' : 'loading') : 'en_route',
      dockId: dock?.id ?? null,
      shipmentId,
      etaMinutes: dock ? 0 : 4 + (i - dockedCount) * 7,
      progress,
    });
    shipments.push({
      id: shipmentId,
      siteId: sid,
      type,
      truckId: truck.id,
      counterparty: CITIES[Math.floor(rand() * CITIES.length)],
      status: dock ? 'in_progress' : 'scheduled',
      scheduledAt: START_TIME + (dock ? -20 : 4 + (i - dockedCount) * 7 + Math.round((rand() - 0.3) * 10)),
      arrivedAt: dock ? START_TIME - 15 : null,
      dockId: dock?.id ?? null,
      dockedAt: dock ? START_TIME - progress * DOCK_JOB_MINUTES : null,
      completedAt: null,
      lines: randomLines(rand),
    });
  });

  const last = cfg.operators.length - 1;
  const forklifts: Forklift[] = cfg.operators.map((operator, i) => {
    const rack = inventory[Math.floor(rand() * inventory.length)];
    const charging = i === last;
    return {
      id: `${key}-fl-${i + 1}`,
      siteId: sid,
      code: `FL-${String(i + 1).padStart(2, '0')}`,
      operator,
      model: FORKLIFT_MODELS[(i + cfg.seed) % FORKLIFT_MODELS.length],
      status: charging ? 'charging' : 'idle',
      battery: charging ? 18 : 40 + Math.floor(rand() * 60),
      position: charging ? CHARGER : rackAccessPoint(rack.position),
      path: [],
      task: charging ? { type: 'charge', targetId: null, label: 'Charging' } : null,
      workLeft: 0,
      movesToday: 10 + Math.floor(rand() * 25),
    };
  });

  out.inventory.push(...inventory);
  out.docks.push(...docks);
  out.trucks.push(...trucks);
  out.forklifts.push(...forklifts);
  out.shipments.push(...shipments);
  return shipmentNo;
}

export function randomLines(rand: () => number = Math.random) {
  const n = 1 + Math.floor(rand() * 3);
  return Array.from({ length: n }, () => ({
    sku: PRODUCTS[Math.floor(rand() * PRODUCTS.length)].sku,
    qty: 10 + Math.floor(rand() * 60),
  }));
}
