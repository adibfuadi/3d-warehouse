import { create } from 'zustand';
import { SITE_VIEW_CENTER, toWorld } from '../data/layout';
import { createInitialData } from '../data/mockData';
import { scopeToSite } from '../data/scope';
import { detectAlerts, type Alert } from '../alerts/detectAlerts';
import type { ID, Selection, Vec2, WarehouseData } from '../data/types';
import { computeKpis, toSample, type KpiSample, type Kpis } from '../kpi/computeKpis';
import { simulate } from '../sim/simulate';

/** Take a KPI sample every N sim-minutes; keep one sim-hour of trend. */
const SAMPLE_EVERY_MIN = 2;
const HISTORY_LENGTH = 30;
const MAX_ALERTS = 50;
/** Don't repeat an alert for the same problem within this many sim-minutes. */
const ALERT_COOLDOWN_MIN = 30;

/** A request for the camera to fly somewhere; seq makes repeated requests distinct. */
export interface FocusRequest {
  seq: number;
  selection?: NonNullable<Selection>;
  point?: Vec2;
}

interface WarehouseStore extends WarehouseData {
  /** Per-site KPIs, refreshed every tick for every site. */
  kpis: Record<ID, Kpis>;
  kpiHistory: Record<ID, KpiSample[]>;
  selection: Selection;
  paused: boolean;
  kpiOpen: boolean;
  timelineOpen: boolean;
  /** Manual override: keep roof and walls folded away. */
  interiorOpen: boolean;
  alerts: Alert[];
  unreadAlerts: number;
  focusRequest: FocusRequest | null;
  select: (selection: Selection) => void;
  /** Select an entity from any site and fly the camera to it. */
  focus: (selection: NonNullable<Selection>) => void;
  focusPoint: (point: Vec2) => void;
  markAlertsRead: () => void;
  /** Make a site current; by default also flies the camera there. */
  setActiveSite: (siteId: ID, fly?: boolean) => void;
  togglePause: () => void;
  toggleKpi: () => void;
  toggleTimeline: () => void;
  setInteriorOpen: (open: boolean) => void;
  tick: (dt: number) => void;
}

function kpisBySite(d: WarehouseData) {
  return Object.fromEntries(d.sites.map((s) => [s.id, computeKpis(scopeToSite(d, s.id))]));
}

function siteOf(d: WarehouseData, sel: NonNullable<Selection>): ID | undefined {
  const list = { rack: d.inventory, dock: d.docks, truck: d.trucks, forklift: d.forklifts }[sel.kind];
  return list.find((x) => x.id === sel.id)?.siteId;
}

let alertSeq = 0;
let focusSeq = 0;

const initial = createInitialData();
const initialKpis = kpisBySite(initial);

export const useWarehouse = create<WarehouseStore>()((set, get) => ({
  ...initial,
  kpis: initialKpis,
  kpiHistory: Object.fromEntries(initial.sites.map((s) => [s.id, [toSample(initialKpis[s.id], initial.simTime)]])),
  selection: null,
  paused: false,
  kpiOpen: true,
  timelineOpen: true,
  interiorOpen: false,
  alerts: [],
  unreadAlerts: 0,
  focusRequest: null,
  select: (selection) => set({ selection }),
  focus: (selection) =>
    set((s) => ({
      activeSiteId: siteOf(s, selection) ?? s.activeSiteId,
      selection,
      focusRequest: { seq: ++focusSeq, selection },
    })),
  focusPoint: (point) => set({ focusRequest: { seq: ++focusSeq, point } }),
  markAlertsRead: () => set({ unreadAlerts: 0 }),
  setActiveSite: (siteId, fly = true) =>
    set((s) => {
      const site = s.sites.find((x) => x.id === siteId);
      if (!site) return s;
      const focusRequest = fly ? { seq: ++focusSeq, point: toWorld(site.origin, SITE_VIEW_CENTER) } : s.focusRequest;
      return s.activeSiteId === siteId ? { focusRequest } : { activeSiteId: siteId, selection: null, focusRequest };
    }),
  togglePause: () => set((s) => ({ paused: !s.paused })),
  toggleKpi: () => set((s) => ({ kpiOpen: !s.kpiOpen })),
  toggleTimeline: () => set((s) => ({ timelineOpen: !s.timelineOpen })),
  setInteriorOpen: (interiorOpen) => set({ interiorOpen }),
  tick: (dt) => {
    const state = get();
    if (state.paused) return;
    const next = simulate(state, dt);
    const kpis = kpisBySite(next);
    const kpiHistory = Object.fromEntries(
      next.sites.map((site) => {
        const history = state.kpiHistory[site.id];
        const due = next.simTime - history[history.length - 1].t >= SAMPLE_EVERY_MIN;
        return [site.id, due ? [...history, toSample(kpis[site.id], next.simTime)].slice(-HISTORY_LENGTH) : history];
      }),
    );
    const fresh = detectAlerts(state, next)
      .filter((a) => !state.alerts.some((o) => o.key === a.key && o.at > a.at - ALERT_COOLDOWN_MIN))
      .map((a) => ({ ...a, id: `alert-${++alertSeq}` }));
    const alerts = fresh.length ? [...fresh.reverse(), ...state.alerts].slice(0, MAX_ALERTS) : state.alerts;
    set({ ...next, kpis, kpiHistory, alerts, unreadAlerts: state.unreadAlerts + fresh.length });
  },
}));

/** Records belonging to the site currently on screen. */
export const activeOnly = <T extends { siteId: ID }>(items: T[], siteId: ID) => items.filter((x) => x.siteId === siteId);

/** Drives the simulation on a fixed real-time interval. */
export function startSimulation(intervalMs = 200) {
  const id = setInterval(() => useWarehouse.getState().tick(intervalMs / 1000), intervalMs);
  return () => clearInterval(id);
}
