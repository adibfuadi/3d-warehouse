import { ChevronRight, LayoutList } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Selection } from '../data/types';
import { activeOnly, useWarehouse } from '../store/useWarehouse';
import { titleCase } from './format';

type Tab = 'docks' | 'forklifts' | 'trucks';
type Tone = 'good' | 'info' | 'warn' | 'bad' | 'muted';

interface Row {
  key: string;
  title: string;
  sub: string;
  detail: ReactNode;
  pill: { text: string; tone: Tone };
  meter?: { value: number; text: string; tone: Tone };
  target: NonNullable<Selection>;
}

/** Live roster of docks, forklifts and trucks at the site on screen. */
export function OpsTable() {
  const state = useWarehouse();
  const [tab, setTab] = useState<Tab>('docks');
  const site = state.sites.find((x) => x.id === state.activeSiteId)!;
  const docks = activeOnly(state.docks, site.id);
  const forklifts = activeOnly(state.forklifts, site.id);
  const trucks = activeOnly(state.trucks, site.id);
  const truckById = new Map(trucks.map((t) => [t.id, t]));
  const shipmentById = new Map(state.shipments.map((s) => [s.id, s]));

  const usable = docks.filter((d) => d.status !== 'maintenance');
  const busyForklifts = forklifts.filter((f) => f.status === 'moving' || f.status === 'working').length;
  const onSite = trucks.filter((t) => t.status === 'waiting' || t.status === 'loading' || t.status === 'unloading');

  let rows: Row[] = [];
  if (tab === 'docks') {
    rows = docks.map((d) => {
      const t = d.truckId ? truckById.get(d.truckId) : undefined;
      const pallets = t?.shipmentId ? Math.max(2, Math.round((shipmentById.get(t.shipmentId)?.lines.reduce((n, l) => n + l.qty, 0) ?? 40) / 20)) : 0;
      return {
        key: d.id,
        title: `Dock ${d.code}`,
        sub: site.code,
        detail: t ? <><span className="dot" style={{ background: 'var(--accent)' }} /> {t.plate} · {t.carrier}</> : <span className="muted">No truck assigned</span>,
        pill:
          d.status === 'maintenance'
            ? { text: 'Maintenance', tone: 'bad' }
            : t
              ? { text: titleCase(t.status), tone: 'good' }
              : { text: 'Available', tone: 'muted' },
        meter: t ? { value: t.progress, text: `${Math.floor(t.progress * pallets)}/${pallets}`, tone: 'good' } : undefined,
        target: { kind: 'dock', id: d.id },
      };
    });
    // Next trucks on the road, like the "Inbound" row in the reference.
    trucks
      .filter((t) => t.status === 'en_route' || t.status === 'waiting')
      .sort((a, b) => a.etaMinutes - b.etaMinutes)
      .forEach((t) => {
        const s = t.shipmentId ? shipmentById.get(t.shipmentId) : undefined;
        rows.push({
          key: t.id,
          title: s?.type === 'outbound' ? 'Pickup' : 'Inbound',
          sub: site.code,
          detail: <><span className="dot" style={{ background: 'var(--text-dim)' }} /> {t.plate} · {t.carrier}</>,
          pill: t.status === 'waiting' ? { text: 'In yard', tone: 'warn' } : s?.status === 'delayed' ? { text: 'Late', tone: 'bad' } : { text: 'En route', tone: 'info' },
          meter: { value: 0, text: t.status === 'waiting' ? 'queued' : `${Math.ceil(t.etaMinutes)} min`, tone: 'muted' },
          target: { kind: 'truck', id: t.id },
        });
      });
  } else if (tab === 'forklifts') {
    rows = forklifts.map((f) => ({
      key: f.id,
      title: f.code,
      sub: f.operator,
      detail: <span className="muted">{f.task?.label ?? 'Awaiting task'}</span>,
      pill: { text: titleCase(f.status), tone: f.status === 'working' || f.status === 'moving' ? 'good' : f.status === 'charging' ? 'warn' : 'muted' },
      meter: { value: f.battery / 100, text: `${Math.round(f.battery)}%`, tone: f.battery < 25 ? 'bad' : f.battery < 50 ? 'warn' : 'good' },
      target: { kind: 'forklift', id: f.id },
    }));
  } else {
    rows = trucks.map((t) => ({
      key: t.id,
      title: t.plate,
      sub: t.carrier,
      detail: <span className="muted">{t.driver}</span>,
      pill: {
        text: titleCase(t.status),
        tone: t.status === 'loading' || t.status === 'unloading' ? 'good' : t.status === 'waiting' ? 'warn' : t.status === 'en_route' ? 'info' : 'muted',
      },
      meter:
        t.status === 'loading' || t.status === 'unloading'
          ? { value: t.progress, text: `${Math.round(t.progress * 100)}%`, tone: 'good' }
          : { value: 0, text: t.status === 'en_route' ? `${Math.ceil(t.etaMinutes)} min` : '—', tone: 'muted' },
      target: { kind: 'truck', id: t.id },
    }));
  }

  const tabs: { id: Tab; label: string; count: string }[] = [
    { id: 'docks', label: 'Docks', count: `${usable.filter((d) => d.status === 'occupied').length}/${usable.length}` },
    { id: 'forklifts', label: 'Forklifts', count: `${busyForklifts}/${forklifts.length}` },
    { id: 'trucks', label: 'Trucks', count: `${onSite.length}` },
  ];

  return (
    <section className="ops-table" aria-label="Site operations">
      <div className="ops-head">
        <span className="ops-icon">
          <LayoutList size={16} />
        </span>
        <div className="ops-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'is-active' : ''} onClick={() => setTab(t.id)}>
              {t.label} <span>{t.count}</span>
            </button>
          ))}
        </div>
        <span className="ops-site">{site.name}</span>
      </div>
      <ul className="ops-rows">
        {rows.map((r) => {
          const selected = state.selection?.kind === r.target.kind && state.selection.id === r.target.id;
          return (
            <li key={r.key}>
              <button className={selected ? 'is-selected' : ''} onClick={() => state.focus(r.target)}>
                <span className="ops-title">
                  <b>{r.title}</b>
                  <span>{r.sub}</span>
                </span>
                <span className="ops-detail">{r.detail}</span>
                <span className={`pill tone-${r.pill.tone}`}>{r.pill.text}</span>
                <span className="ops-meter">
                  {r.meter && r.meter.value > 0 && (
                    <span className="mini-track">
                      <span className={`mini-fill tone-${r.meter.tone}`} style={{ width: `${r.meter.value * 100}%` }} />
                    </span>
                  )}
                  <span className="ops-meter-text">{r.meter?.text}</span>
                </span>
                <ChevronRight size={15} className="ops-chevron" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
