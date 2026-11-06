import type { ID, Selection, WarehouseData } from '../data/types';
import { formatClock } from '../ui/format';

// Alerts are edge-triggered: they fire when a record crosses a threshold
// between two consecutive states, not while it stays there.

export type AlertLevel = 'info' | 'warn' | 'bad';

export interface Alert {
  id: string;
  /** Same key = same underlying problem; used to suppress repeats. */
  key: string;
  level: AlertLevel;
  siteId: ID;
  title: string;
  detail: string;
  /** Sim time the alert fired. */
  at: number;
  target: Selection;
}

export type NewAlert = Omit<Alert, 'id'>;

const LOW_BATTERY = 20;
const YARD_CONGESTION = 2;

export function detectAlerts(prev: WarehouseData, next: WarehouseData): NewAlert[] {
  const out: NewAlert[] = [];
  const at = next.simTime;

  const prevRack = new Map(prev.inventory.map((r) => [r.id, r]));
  for (const r of next.inventory) {
    const before = prevRack.get(r.id);
    if (!before || before.quantity === r.quantity) continue;
    const target: Selection = { kind: 'rack', id: r.id };
    if (r.quantity === 0 && before.quantity > 0) {
      out.push({ key: `stockout:${r.id}`, level: 'bad', siteId: r.siteId, at, target,
        title: `Out of stock at ${r.code}`, detail: `${r.productName} (${r.sku})` });
    } else if (r.quantity < r.reorderPoint && before.quantity >= r.reorderPoint) {
      out.push({ key: `low:${r.id}`, level: 'warn', siteId: r.siteId, at, target,
        title: `Low stock at ${r.code}`, detail: `${r.productName} · ${r.quantity} left` });
    }
  }

  const prevShipment = new Map(prev.shipments.map((s) => [s.id, s]));
  const truckById = new Map(next.trucks.map((t) => [t.id, t]));
  for (const s of next.shipments) {
    if (s.status !== 'delayed' || prevShipment.get(s.id)?.status === 'delayed') continue;
    const truck = truckById.get(s.truckId);
    out.push({ key: `late:${s.id}`, level: 'bad', siteId: s.siteId, at,
      target: { kind: 'truck', id: s.truckId },
      title: `Truck running late`, detail: `${truck?.plate ?? s.truckId} missed its ${formatClock(s.scheduledAt)} slot` });
  }

  const prevForklift = new Map(prev.forklifts.map((f) => [f.id, f]));
  for (const f of next.forklifts) {
    const before = prevForklift.get(f.id);
    if (before && before.battery >= LOW_BATTERY && f.battery < LOW_BATTERY) {
      out.push({ key: `battery:${f.id}`, level: 'info', siteId: f.siteId, at,
        target: { kind: 'forklift', id: f.id },
        title: `${f.code} low battery`, detail: `${Math.round(f.battery)}% · ${f.operator} heading to charger` });
    }
  }

  for (const site of next.sites) {
    const waiting = (d: WarehouseData) => d.trucks.filter((t) => t.siteId === site.id && t.status === 'waiting');
    const now = waiting(next);
    if (now.length >= YARD_CONGESTION && waiting(prev).length < YARD_CONGESTION) {
      out.push({ key: `yard:${site.id}`, level: 'warn', siteId: site.id, at,
        target: { kind: 'truck', id: now[0].id },
        title: `Yard congestion`, detail: `${now.length} trucks waiting for a free dock` });
    }
  }

  return out;
}
