import { DOCK_JOB_MINUTES, ON_TIME_GRACE_MINUTES } from '../data/rules';
import type { DockStatus, ID, ShipmentType, WarehouseData } from '../data/types';

// Turns shipments into Gantt rows: one per dock, plus lanes for the yard queue
// and trucks still on the road. Pure over WarehouseData, like the KPIs.

export type Phase = 'done' | 'active' | 'waiting' | 'planned';

export interface TimelineItem {
  shipmentId: ID;
  truckId: ID;
  type: ShipmentType;
  phase: Phase;
  start: number;
  end: number;
  /** 0..1 for active jobs. */
  progress: number;
  scheduledAt: number;
  /** Minutes the arrival (actual or predicted) is past the slot; negative = early. */
  lateBy: number;
  late: boolean;
}

export interface TimelineRow {
  id: string;
  label: string;
  kind: 'dock' | 'yard' | 'road';
  dockId?: ID;
  dockStatus?: DockStatus;
  items: TimelineItem[];
}

export function buildTimeline(d: WarehouseData, from: number, to: number): TimelineRow[] {
  const now = d.simTime;
  const truckById = new Map(d.trucks.map((t) => [t.id, t]));
  const byDock = new Map<ID, TimelineItem[]>(d.docks.map((x) => [x.id, []]));
  const yard: TimelineItem[] = [];
  const road: TimelineItem[] = [];

  for (const s of d.shipments) {
    const truck = truckById.get(s.truckId);
    const arrival = s.arrivedAt ?? now + (truck?.etaMinutes ?? 0);
    const lateBy = arrival - s.scheduledAt;
    const base = {
      shipmentId: s.id,
      truckId: s.truckId,
      type: s.type,
      scheduledAt: s.scheduledAt,
      lateBy,
      late: lateBy > ON_TIME_GRACE_MINUTES,
      progress: 0,
    };

    if (s.dockId && s.dockedAt != null) {
      const done = s.completedAt != null;
      byDock.get(s.dockId)?.push({
        ...base,
        phase: done ? 'done' : 'active',
        start: s.dockedAt,
        end: s.completedAt ?? s.dockedAt + DOCK_JOB_MINUTES,
        progress: done ? 1 : (truck?.progress ?? 0),
      });
    } else if (s.arrivedAt != null) {
      yard.push({ ...base, phase: 'waiting', start: s.arrivedAt, end: Math.max(now, s.arrivedAt + 1) });
    } else if (truck?.status === 'en_route' && truck.shipmentId === s.id) {
      const eta = now + truck.etaMinutes;
      road.push({ ...base, phase: 'planned', start: eta, end: eta + DOCK_JOB_MINUTES });
    }
  }

  const visible = (i: TimelineItem) => i.end >= from && i.start <= to;

  const rows: TimelineRow[] = d.docks.map((dock) => ({
    id: dock.id,
    label: dock.code,
    kind: 'dock',
    dockId: dock.id,
    dockStatus: dock.status,
    items: byDock.get(dock.id)!.filter(visible),
  }));
  packLanes(yard.filter(visible)).forEach((items, i) =>
    rows.push({ id: `yard-${i}`, label: i === 0 ? 'Yard' : '', kind: 'yard', items }),
  );
  packLanes(road.filter(visible)).forEach((items, i) =>
    rows.push({ id: `road-${i}`, label: i === 0 ? 'En route' : '', kind: 'road', items }),
  );
  return rows;
}

/** Greedy interval packing; always returns at least one (possibly empty) lane. */
function packLanes(items: TimelineItem[]): TimelineItem[][] {
  const lanes: TimelineItem[][] = [];
  for (const item of [...items].sort((a, b) => a.start - b.start)) {
    const lane = lanes.find((l) => l[l.length - 1].end + 1 <= item.start);
    if (lane) lane.push(item);
    else lanes.push([item]);
  }
  return lanes.length ? lanes : [[]];
}
