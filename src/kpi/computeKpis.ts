import { isOnTime, shipmentUnits } from '../data/rules';
import type { WarehouseData } from '../data/types';

// KPIs are derived purely from WarehouseData — no extra counters in the model.

const OTD_WINDOW_MIN = 4 * 60;
const TURNAROUND_WINDOW_MIN = 2 * 60;
const THROUGHPUT_WINDOW_MIN = 60;

export interface Kpis {
  /** Share of arrivals within the grace window over the last 4 h; null if none. */
  onTimeRate: number | null;
  onTimeArrivals: number;
  totalArrivals: number;
  /** Mean minutes from yard arrival to dock departure over the last 2 h. */
  avgTurnaround: number | null;
  /** Units through completed shipments in the last hour. */
  throughputPerHour: number;
  dockUtilization: number;
  inventoryHealth: number;
  fleetUtilization: number;
  /** Units on hand across all bins. */
  stockOnHand: number;
  /** Trucks in the yard or at a dock. */
  trucksOnSite: number;
  inboundOnSite: number;
  delayedShipmentIds: string[];
}

export type KpiKey = Exclude<keyof Kpis, 'onTimeArrivals' | 'totalArrivals' | 'inboundOnSite' | 'delayedShipmentIds'>;

export interface KpiSample extends Pick<Kpis, KpiKey> {
  t: number;
}

export function computeKpis(d: WarehouseData): Kpis {
  const now = d.simTime;

  const arrivals = d.shipments.filter((s) => s.arrivedAt != null && s.arrivedAt > now - OTD_WINDOW_MIN);
  const onTime = arrivals.filter(isOnTime).length;

  const recentDone = d.shipments.filter(
    (s) => s.completedAt != null && s.arrivedAt != null && s.completedAt > now - TURNAROUND_WINDOW_MIN,
  );
  const turnaround = recentDone.length
    ? recentDone.reduce((sum, s) => sum + (s.completedAt! - s.arrivedAt!), 0) / recentDone.length
    : null;

  const throughput = d.shipments
    .filter((s) => s.completedAt != null && s.completedAt > now - THROUGHPUT_WINDOW_MIN)
    .reduce((sum, s) => sum + shipmentUnits(s), 0);

  const usableDocks = d.docks.filter((x) => x.status !== 'maintenance');
  const busyDocks = usableDocks.filter((x) => x.status === 'occupied').length;

  const healthyBins = d.inventory.filter((r) => r.quantity >= r.reorderPoint).length;
  const busyForklifts = d.forklifts.filter((f) => f.status === 'moving' || f.status === 'working').length;
  const onSite = d.trucks.filter((t) => t.status === 'waiting' || t.status === 'loading' || t.status === 'unloading');
  const shipmentType = new Map(d.shipments.map((s) => [s.id, s.type]));

  return {
    onTimeRate: arrivals.length ? onTime / arrivals.length : null,
    onTimeArrivals: onTime,
    totalArrivals: arrivals.length,
    avgTurnaround: turnaround,
    throughputPerHour: throughput,
    dockUtilization: usableDocks.length ? busyDocks / usableDocks.length : 0,
    inventoryHealth: d.inventory.length ? healthyBins / d.inventory.length : 1,
    fleetUtilization: d.forklifts.length ? busyForklifts / d.forklifts.length : 0,
    stockOnHand: d.inventory.reduce((sum, r) => sum + r.quantity, 0),
    trucksOnSite: onSite.length,
    inboundOnSite: onSite.filter((t) => shipmentType.get(t.shipmentId ?? '') === 'inbound').length,
    delayedShipmentIds: d.shipments.filter((s) => s.status === 'delayed').map((s) => s.id),
  };
}

export function toSample(k: Kpis, t: number): KpiSample {
  const { onTimeRate, avgTurnaround, throughputPerHour, dockUtilization, inventoryHealth, fleetUtilization, stockOnHand, trucksOnSite } = k;
  return { t, onTimeRate, avgTurnaround, throughputPerHour, dockUtilization, inventoryHealth, fleetUtilization, stockOnHand, trucksOnSite };
}
