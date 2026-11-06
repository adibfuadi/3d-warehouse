import type { Shipment } from './types';

// Business rules shared by the simulation and KPI calculations.

/** A truck arriving within this many minutes of its slot counts as on time. */
export const ON_TIME_GRACE_MINUTES = 5;

export const ON_TIME_TARGET = 0.9;

/** Time a truck spends at the dock loading or unloading. */
export const DOCK_JOB_MINUTES = 20;

export function isOnTime(s: Shipment) {
  return s.arrivedAt != null && s.arrivedAt <= s.scheduledAt + ON_TIME_GRACE_MINUTES;
}

export function shipmentUnits(s: Shipment) {
  return s.lines.reduce((sum, l) => sum + l.qty, 0);
}
