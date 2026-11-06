import { CHARGER, dockStagingPoint, rackAccessPoint, routeTo } from '../data/layout';
import { CITIES, randomLines } from '../data/mockData';
import { DOCK_JOB_MINUTES, ON_TIME_GRACE_MINUTES } from '../data/rules';
import type { Forklift, InventoryLocation, Vec2, WarehouseData } from '../data/types';

// Stand-in for a real backend feed: advances the world by `dt` real seconds.
// Pure function over WarehouseData so it can later be swapped for websocket events.

export const SIM_MINUTES_PER_SECOND = 1;
const FORKLIFT_SPEED = 3.5; // m/s
const WORK_SECONDS = 2.5;
const LOW_BATTERY = 20;

const rand = Math.random;
const randInt = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));

export function simulate(prev: WarehouseData, dt: number): WarehouseData {
  const minutes = dt * SIM_MINUTES_PER_SECOND;
  const simTime = prev.simTime + minutes;

  const inventory = prev.inventory.map((r) => ({ ...r }));
  const docks = prev.docks.map((d) => ({ ...d }));
  const trucks = prev.trucks.map((t) => ({ ...t }));
  const forklifts = prev.forklifts.map((f) => ({ ...f }));
  const shipments = prev.shipments.map((s) => ({ ...s }));

  const shipmentOf = (id: string | null) => shipments.find((s) => s.id === id);

  // --- Trucks & docks -------------------------------------------------------
  for (const truck of trucks) {
    const shipment = shipmentOf(truck.shipmentId);

    switch (truck.status) {
      case 'en_route':
        truck.etaMinutes = Math.max(0, truck.etaMinutes - minutes);
        if (shipment && shipment.status === 'scheduled' && simTime > shipment.scheduledAt + ON_TIME_GRACE_MINUTES) {
          shipment.status = 'delayed';
        }
        if (truck.etaMinutes === 0) {
          truck.status = 'waiting';
          if (shipment) shipment.arrivedAt = simTime;
        }
        break;

      case 'loading':
      case 'unloading':
        truck.progress = Math.min(1, truck.progress + minutes / DOCK_JOB_MINUTES);
        if (truck.progress >= 1) {
          const dock = docks.find((d) => d.id === truck.dockId);
          if (dock) {
            dock.status = 'available';
            dock.truckId = null;
          }
          if (shipment) {
            shipment.status = 'completed';
            shipment.completedAt = simTime;
          }
          truck.status = 'departed';
          truck.dockId = null;
          truck.etaMinutes = randInt(5, 10); // time until it comes back with a new job
        }
        break;

      case 'departed':
        truck.etaMinutes = Math.max(0, truck.etaMinutes - minutes);
        if (truck.etaMinutes === 0) {
          const eta = randInt(10, 30);
          const id = `SHP-${2401 + shipments.length}`;
          shipments.push({
            id,
            siteId: truck.siteId,
            type: rand() < 0.5 ? 'inbound' : 'outbound',
            truckId: truck.id,
            counterparty: CITIES[randInt(0, CITIES.length - 1)],
            status: 'scheduled',
            scheduledAt: Math.round(simTime + eta + randInt(-9, 6)), // some trucks run late
            arrivedAt: null,
            dockId: null,
            dockedAt: null,
            completedAt: null,
            lines: randomLines(),
          });
          Object.assign(truck, {
            status: 'en_route',
            shipmentId: id,
            etaMinutes: eta,
            progress: 0,
          });
        }
        break;
    }
  }

  // Assign waiting trucks to free docks at their own site, first come first served.
  const waiting = trucks
    .filter((t) => t.status === 'waiting')
    .sort((a, b) => (shipmentOf(a.shipmentId)?.arrivedAt ?? 0) - (shipmentOf(b.shipmentId)?.arrivedAt ?? 0));
  for (const truck of waiting) {
    const dock = docks.find((d) => d.siteId === truck.siteId && d.status === 'available');
    if (!dock) continue;
    dock.status = 'occupied';
    dock.truckId = truck.id;
    truck.dockId = dock.id;
    const shipment = shipmentOf(truck.shipmentId);
    truck.status = shipment?.type === 'outbound' ? 'loading' : 'unloading';
    if (shipment) {
      shipment.status = 'in_progress';
      shipment.dockId = dock.id;
      shipment.dockedAt = simTime;
    }
  }

  // --- Forklifts ------------------------------------------------------------
  for (const f of forklifts) {
    switch (f.status) {
      case 'moving':
        f.battery = Math.max(0, f.battery - 0.25 * dt);
        moveAlongPath(f, FORKLIFT_SPEED * dt);
        if (f.path.length === 0) {
          if (f.task?.type === 'charge') f.status = 'charging';
          else {
            f.status = 'working';
            f.workLeft = WORK_SECONDS;
          }
        }
        break;

      case 'working':
        f.battery = Math.max(0, f.battery - 0.4 * dt);
        f.workLeft -= dt;
        if (f.workLeft <= 0) {
          const rack = inventory.find((r) => r.id === f.task?.targetId);
          if (rack && f.task?.type === 'putaway') rack.quantity = Math.min(rack.capacity, rack.quantity + randInt(15, 30));
          if (rack && f.task?.type === 'pick') rack.quantity = Math.max(0, rack.quantity - randInt(10, 25));
          f.movesToday += 1;
          f.status = 'idle';
          f.task = null;
        }
        break;

      case 'charging':
        f.battery = Math.min(100, f.battery + 4 * dt);
        if (f.battery >= 100) {
          f.status = 'idle';
          f.task = null;
        }
        break;

      case 'idle':
        assignTask(
          f,
          forklifts,
          inventory.filter((r) => r.siteId === f.siteId),
          docks.filter((d) => d.siteId === f.siteId).map((d) => d.position),
        );
        break;
    }
  }

  return { ...prev, simTime, inventory, docks, trucks, forklifts, shipments };
}

function moveAlongPath(f: Forklift, distance: number) {
  let [x, z] = f.position;
  while (distance > 0 && f.path.length > 0) {
    const [tx, tz] = f.path[0];
    const dx = tx - x;
    const dz = tz - z;
    const len = Math.hypot(dx, dz);
    if (len <= distance) {
      x = tx;
      z = tz;
      distance -= len;
      f.path = f.path.slice(1);
    } else {
      x += (dx / len) * distance;
      z += (dz / len) * distance;
      distance = 0;
    }
  }
  f.position = [x, z];
}

function assignTask(f: Forklift, all: Forklift[], inventory: InventoryLocation[], dockPositions: Vec2[]) {
  if (f.battery < LOW_BATTERY) {
    f.task = { type: 'charge', targetId: null, label: 'Heading to charger' };
    f.path = routeTo(f.position, CHARGER);
    f.status = 'moving';
    return;
  }

  const claimed = new Set(all.map((o) => o.task?.targetId).filter(Boolean));
  const free = inventory.filter((r) => !claimed.has(r.id));
  if (free.length === 0) return;

  // Restock low racks first, otherwise a random pick or putaway.
  const low = free.filter((r) => r.quantity < r.reorderPoint);
  const putaway = low.length > 0 || rand() < 0.5;
  const pool = low.length > 0 ? low : free;
  const rack = pool[Math.floor(rand() * pool.length)];
  const target = rackAccessPoint(rack.position);

  if (putaway) {
    const dockIndex = Math.floor(rand() * dockPositions.length);
    const staging = dockStagingPoint(dockPositions[dockIndex]);
    f.task = { type: 'putaway', targetId: rack.id, label: `Putaway ${rack.sku} → ${rack.code}` };
    f.path = [...routeTo(f.position, staging), ...routeTo(staging, target)];
  } else {
    f.task = { type: 'pick', targetId: rack.id, label: `Pick ${rack.sku} @ ${rack.code}` };
    f.path = routeTo(f.position, target);
  }
  f.status = 'moving';
}
