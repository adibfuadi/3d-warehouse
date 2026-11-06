import { CircleCheck, ClipboardCheck, PackageCheck, PackageOpen, Truck as TruckIcon, ChevronRight, Warehouse } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { DOCK_JOB_MINUTES, shipmentUnits } from '../data/rules';
import type { Shipment, Truck } from '../data/types';
import { activeOnly, useWarehouse } from '../store/useWarehouse';
import { formatClock } from './format';

/** Minutes from leaving our dock to delivery at the customer (mock). */
const TRANSIT_MIN = 30;
/** Minutes to put away an inbound load after unloading. */
const PUTAWAY_MIN = 15;
/** Completed shipments stay trackable this long. */
const KEEP_AFTER_MIN = 45;

type StepState = 'done' | 'active' | 'todo';
interface Step {
  label: string;
  icon: ReactNode;
  state: StepState;
  time: string;
}
type Tone = 'good' | 'info' | 'warn' | 'muted';

const at = (t: number) => formatClock(t);
const eta = (t: number) => `ETA ${formatClock(t)}`;

/** Lifecycle of a shipment as five steps, derived from shipment + truck state only. */
function trackShipment(s: Shipment, truck: Truck | undefined, now: number) {
  const pallets = Math.max(2, Math.round(shipmentUnits(s) / 20));
  const loaded = Math.floor((truck?.shipmentId === s.id ? truck.progress : s.completedAt ? 1 : 0) * pallets);
  const arrival = s.arrivedAt ?? now + (truck?.etaMinutes ?? 0);
  const dockEnd = s.completedAt ?? (s.dockedAt ?? Math.max(arrival, now)) + DOCK_JOB_MINUTES;
  const atDock = s.dockedAt != null && s.completedAt == null;
  const waiting = s.arrivedAt != null && s.dockedAt == null;
  const after = s.completedAt != null ? now - s.completedAt : -1;
  const finishLen = s.type === 'outbound' ? TRANSIT_MIN : PUTAWAY_MIN;
  const finished = after >= finishLen;

  const state = (done: boolean, active: boolean): StepState => (done ? 'done' : active ? 'active' : 'todo');
  const dockLabel = `${s.type === 'outbound' ? 'Loading' : 'Unloading'} ${loaded}/${pallets}`;

  const steps: Step[] =
    s.type === 'outbound'
      ? [
          { label: 'Order confirmed', icon: <ClipboardCheck size={15} />, state: 'done', time: at(s.scheduledAt - 120) },
          { label: 'Picked', icon: <PackageCheck size={15} />, state: state(now >= s.scheduledAt - 30, true), time: at(s.scheduledAt - 30) },
          { label: dockLabel, icon: <PackageOpen size={15} />, state: state(s.completedAt != null, atDock), time: s.completedAt ? at(s.completedAt) : eta(dockEnd) },
          { label: 'In transit', icon: <TruckIcon size={15} />, state: state(finished, after >= 0), time: s.completedAt ? at(s.completedAt) : eta(dockEnd) },
          { label: 'Delivered', icon: <CircleCheck size={15} />, state: state(finished, false), time: finished ? at(dockEnd + TRANSIT_MIN) : eta(dockEnd + TRANSIT_MIN) },
        ]
      : [
          { label: 'Booked', icon: <ClipboardCheck size={15} />, state: 'done', time: at(s.scheduledAt - 180) },
          { label: 'Arrived', icon: <TruckIcon size={15} />, state: state(s.arrivedAt != null, true), time: s.arrivedAt != null ? at(s.arrivedAt) : eta(arrival) },
          { label: dockLabel, icon: <PackageOpen size={15} />, state: state(s.completedAt != null, atDock), time: s.completedAt ? at(s.completedAt) : eta(dockEnd) },
          { label: 'Put away', icon: <Warehouse size={15} />, state: state(finished, after >= 0), time: finished ? at(dockEnd + PUTAWAY_MIN) : eta(dockEnd + PUTAWAY_MIN) },
          { label: 'Received', icon: <CircleCheck size={15} />, state: state(finished, false), time: finished ? at(dockEnd + PUTAWAY_MIN) : eta(dockEnd + PUTAWAY_MIN) },
        ];
  // Only the first unfinished step is "active".
  const activeIndex = steps.findIndex((x) => x.state !== 'done');
  steps.forEach((x, i) => {
    if (x.state === 'active' && i !== activeIndex) x.state = 'todo';
  });

  let pill: { text: string; tone: Tone };
  if (finished) pill = { text: s.type === 'outbound' ? 'Delivered' : 'Received', tone: 'good' };
  else if (after >= 0) pill = { text: s.type === 'outbound' ? 'In transit' : 'Putting away', tone: 'info' };
  else if (atDock) pill = { text: s.type === 'outbound' ? 'Loading' : 'Unloading', tone: 'good' };
  else if (waiting) pill = { text: 'Waiting for dock', tone: 'warn' };
  else pill = { text: s.status === 'delayed' ? 'Running late' : 'En route', tone: s.status === 'delayed' ? 'warn' : 'muted' };

  const minsLeft = Math.max(0, Math.ceil((atDock ? dockEnd : s.completedAt ? dockEnd + finishLen : arrival) - now));
  return { steps, pill, minsLeft };
}

/** Shipments worth following at a site, most active first. */
function trackable(shipments: Shipment[], trucks: Truck[], now: number) {
  const rank = (s: Shipment) => (s.dockedAt != null && !s.completedAt ? 0 : s.arrivedAt != null && !s.completedAt ? 1 : s.completedAt ? 3 : 2);
  return shipments
    .filter((s) =>
      s.completedAt != null ? now - s.completedAt < KEEP_AFTER_MIN : trucks.some((t) => t.shipmentId === s.id),
    )
    .sort((a, b) => rank(a) - rank(b) || a.scheduledAt - b.scheduledAt);
}

export function ShipmentTracking() {
  const state = useWarehouse();
  const [index, setIndex] = useState(0);
  const site = state.sites.find((x) => x.id === state.activeSiteId)!;
  const trucks = activeOnly(state.trucks, site.id);
  const list = trackable(activeOnly(state.shipments, site.id), trucks, state.simTime);

  // A selected truck takes over the tracker; otherwise cycle through the site's list.
  const selectedTruck = state.selection?.kind === 'truck' ? trucks.find((t) => t.id === state.selection!.id) : undefined;
  const shipment =
    (selectedTruck && list.find((s) => s.id === selectedTruck.shipmentId)) ?? list[index % Math.max(1, list.length)];
  if (!shipment) return null;

  const truck = state.trucks.find((t) => t.id === shipment.truckId);
  const dock = state.docks.find((d) => d.id === shipment.dockId);
  const { steps, pill, minsLeft } = trackShipment(shipment, truck, state.simTime);
  const where = dock ? `Dock ${dock.code}` : truck?.status === 'waiting' ? 'Yard' : 'On the road';

  return (
    <section className="tracking" aria-label="Shipment tracking">
      <div className="tracking-main">
        <div className="tracking-head">
          <span className="tracking-title">
            <TruckIcon size={18} /> Shipment Tracking
          </span>
          <span className="tracking-meta">
            {truck?.plate} · {truck?.carrier}
          </span>
        </div>
        <ol className="stepper">
          {steps.map((step, i) => (
            <li key={i} className={`step is-${step.state}`}>
              <span className="step-dot">{step.icon}</span>
              <span className="step-label">{step.label}</span>
              <span className="step-time">{step.time}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="tracking-card">
        <button className="tracking-card-body" onClick={() => truck && state.focus({ kind: 'truck', id: truck.id })} title="Show truck on the map">
          <span className="tracking-truck">
            <TruckIcon size={30} strokeWidth={1.5} />
          </span>
          <span className="tracking-card-text">
            <b>#{shipment.id}</b>
            <span>
              {shipment.type === 'outbound' ? 'To' : 'From'}: {shipment.counterparty}
            </span>
            <span className={`pill tone-${pill.tone}`}>{pill.text}</span>
            <span className="tracking-card-sub">
              {site.code} · {where} · {minsLeft} min {pill.tone === 'muted' || pill.text === 'Running late' ? 'to arrival' : 'left'}
            </span>
          </span>
        </button>
        <button
          className="tracking-next"
          onClick={() => {
            if (selectedTruck) state.select(null);
            setIndex((i) => i + 1);
          }}
          disabled={list.length < 2}
          title={`Next shipment (${list.length} tracked)`}
          aria-label="Next shipment"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  );
}
