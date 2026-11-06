import { Box, Crosshair, Forklift as ForkliftIcon, Truck as TruckIcon, Warehouse, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Selection } from '../data/types';
import { useWarehouse } from '../store/useWarehouse';
import { formatClock, titleCase } from './format';

type Tone = 'good' | 'info' | 'warn' | 'bad' | 'muted';

const KIND = {
  rack: { label: 'Storage bin', icon: <Box size={22} /> },
  dock: { label: 'Loading dock', icon: <Warehouse size={22} /> },
  truck: { label: 'Truck', icon: <TruckIcon size={22} /> },
  forklift: { label: 'Forklift', icon: <ForkliftIcon size={22} /> },
};

/** What each entity panel hands the shared card chrome. */
interface CardContent {
  title: string;
  subtitle: string;
  pill: { text: string; tone: Tone };
  status?: string;
  meter?: { value: number; label: string; tone: Tone };
  rows: [string, ReactNode][];
  extra?: ReactNode;
}

export function Inspector() {
  const selection = useWarehouse((s) => s.selection);
  if (!selection) return null;
  return <InspectorCard key={`${selection.kind}-${selection.id}`} selection={selection} />;
}

function InspectorCard({ selection }: { selection: NonNullable<Selection> }) {
  const select = useWarehouse((s) => s.select);
  const focus = useWarehouse((s) => s.focus);
  const site = useWarehouse((s) => s.sites.find((x) => x.id === s.activeSiteId)!);
  const content = useCardContent(selection, site.name);
  if (!content) return null;
  const { title, subtitle, pill, status, meter, rows, extra } = content;

  return (
    <aside className="inspector">
      <div className="inspector-head">
        <span className="inspector-icon">{KIND[selection.kind].icon}</span>
        <span className="inspector-titles">
          <span className="inspector-kind">
            {KIND[selection.kind].label} · {site.code}
          </span>
          <b className="inspector-title">{title}</b>
          <span className="inspector-sub">{subtitle}</span>
        </span>
        <span className="inspector-actions">
          <button className="icon-btn" onClick={() => focus(selection)} title="Center on map" aria-label="Center on map">
            <Crosshair size={15} />
          </button>
          <button className="icon-btn" onClick={() => select(null)} title="Close" aria-label="Close">
            <X size={15} />
          </button>
        </span>
      </div>

      <div className="inspector-status">
        <span className={`pill tone-${pill.tone}`}>{pill.text}</span>
        {status && <span className="inspector-status-text">{status}</span>}
      </div>
      {meter && (
        <div className="inspector-meter">
          <span className="mini-track">
            <span className={`mini-fill tone-${meter.tone}`} style={{ width: `${Math.max(0, Math.min(1, meter.value)) * 100}%` }} />
          </span>
          <span className="inspector-meter-label">{meter.label}</span>
        </div>
      )}

      <dl className="inspector-rows">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {extra}
    </aside>
  );
}

/** Builds the card for whichever kind of entity is selected; hooks run for all kinds to keep order stable. */
function useCardContent(selection: NonNullable<Selection>, siteName: string): CardContent | null {
  const rack = useWarehouse((s) => (selection.kind === 'rack' ? s.inventory.find((x) => x.id === selection.id) : undefined));
  const dock = useWarehouse((s) => (selection.kind === 'dock' ? s.docks.find((x) => x.id === selection.id) : undefined));
  const truck = useWarehouse((s) =>
    selection.kind === 'truck'
      ? s.trucks.find((x) => x.id === selection.id)
      : selection.kind === 'dock'
        ? s.trucks.find((x) => x.id === dock?.truckId)
        : undefined,
  );
  const forklift = useWarehouse((s) => (selection.kind === 'forklift' ? s.forklifts.find((x) => x.id === selection.id) : undefined));
  const shipment = useWarehouse((s) => s.shipments.find((x) => x.id === truck?.shipmentId));
  const truckDock = useWarehouse((s) => s.docks.find((x) => x.id === truck?.dockId));
  const busyForklift = useWarehouse((s) => (rack ? s.forklifts.find((f) => f.task?.targetId === rack.id) : undefined));
  const targetRack = useWarehouse((s) => s.inventory.find((r) => r.id === forklift?.task?.targetId));

  if (rack) {
    const pct = rack.quantity / rack.capacity;
    const low = rack.quantity < rack.reorderPoint;
    return {
      title: `Bin ${rack.code}`,
      subtitle: `${rack.productName} · ${rack.sku}`,
      pill: low ? { text: 'Low stock', tone: 'bad' } : pct > 0.85 ? { text: 'Near full', tone: 'warn' } : { text: 'Healthy', tone: 'good' },
      status: `${rack.quantity} of ${rack.capacity} units`,
      meter: { value: pct, label: `Fill ${Math.round(pct * 100)}%`, tone: low ? 'bad' : 'info' },
      rows: [
        ['Category', titleCase(rack.category)],
        ['Reorder point', `${rack.reorderPoint} units`],
        ['Forklift task', busyForklift ? <EntityLink kind="forklift" id={busyForklift.id}>{busyForklift.code}</EntityLink> : '—'],
        ['Site', siteName],
      ],
    };
  }

  if (dock) {
    return {
      title: `Dock ${dock.code}`,
      subtitle: truck ? `${truck.plate} · ${truck.carrier}` : 'No truck assigned',
      pill:
        dock.status === 'maintenance'
          ? { text: 'Maintenance', tone: 'bad' }
          : truck
            ? { text: titleCase(truck.status), tone: 'good' }
            : { text: 'Available', tone: 'muted' },
      status: shipment ? `${shipment.id} · ${shipment.type === 'outbound' ? 'to' : 'from'} ${shipment.counterparty}` : undefined,
      meter: truck ? { value: truck.progress, label: `${Math.round(truck.progress * 100)}% done`, tone: 'good' } : undefined,
      rows: [
        ['Truck', truck ? <EntityLink kind="truck" id={truck.id}>{truck.plate}</EntityLink> : '—'],
        ['Carrier', truck?.carrier ?? '—'],
        ['Driver', truck?.driver ?? '—'],
        ['Site', siteName],
      ],
    };
  }

  if (truck && selection.kind === 'truck') {
    const busy = truck.status === 'loading' || truck.status === 'unloading';
    return {
      title: truck.plate,
      subtitle: `${truck.driver} · ${truck.carrier}`,
      pill: {
        text: titleCase(truck.status),
        tone: busy ? 'good' : truck.status === 'waiting' ? 'warn' : shipment?.status === 'delayed' ? 'bad' : 'info',
      },
      status: shipment ? `${shipment.id} · ${shipment.type === 'outbound' ? 'to' : 'from'} ${shipment.counterparty}` : undefined,
      meter: busy ? { value: truck.progress, label: `${Math.round(truck.progress * 100)}% done`, tone: 'good' } : undefined,
      rows: [
        ['Dock', truckDock ? <EntityLink kind="dock" id={truckDock.id}>{truckDock.code}</EntityLink> : '—'],
        ['Shipment type', shipment ? titleCase(shipment.type) : '—'],
        ['Slot', shipment ? formatClock(shipment.scheduledAt) : '—'],
        [
          truck.status === 'en_route' ? 'ETA' : 'Arrived',
          truck.status === 'en_route'
            ? `${Math.ceil(truck.etaMinutes)} min`
            : shipment?.arrivedAt != null
              ? formatClock(shipment.arrivedAt)
              : '—',
        ],
        ['Site', siteName],
      ],
      extra: shipment && (
        <ul className="lines">
          {shipment.lines.map((l, i) => (
            <li key={i}>
              <span className="mono">{l.sku}</span>
              <span>× {l.qty}</span>
            </li>
          ))}
        </ul>
      ),
    };
  }

  if (forklift) {
    const carrying = forklift.task?.type === 'putaway' && forklift.status !== 'working';
    return {
      title: forklift.code,
      subtitle: `${forklift.operator} · ${forklift.model}`,
      pill: {
        text: forklift.task?.type === 'charge' ? 'Charging' : forklift.status === 'working' ? 'Handling pallet' : titleCase(forklift.status),
        tone: forklift.status === 'working' || forklift.status === 'moving' ? 'good' : forklift.status === 'charging' ? 'warn' : 'muted',
      },
      status: forklift.task?.label ?? 'Awaiting assignment',
      meter: {
        value: forklift.battery / 100,
        label: `Battery ${Math.round(forklift.battery)}%`,
        tone: forklift.battery < 25 ? 'bad' : forklift.battery < 50 ? 'warn' : 'good',
      },
      rows: [
        ['Carrying', carrying ? '1 pallet' : 'Empty'],
        ['Moves today', forklift.movesToday],
        ['Speed', forklift.status === 'moving' ? '12.6 km/h' : '0.0 km/h'],
        ['Target bin', targetRack ? <EntityLink kind="rack" id={targetRack.id}>{targetRack.code}</EntityLink> : '—'],
        ['Charger', 'C1'],
        ['Site', siteName],
      ],
    };
  }
  return null;
}

function EntityLink({ kind, id, children }: { kind: NonNullable<Selection>['kind']; id: string; children: ReactNode }) {
  const focus = useWarehouse((s) => s.focus);
  return (
    <button className="entity-link" onClick={() => focus({ kind, id })}>
      {children}
    </button>
  );
}
