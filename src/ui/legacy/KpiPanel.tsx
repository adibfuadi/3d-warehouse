import type { ReactNode } from 'react';
import { ON_TIME_TARGET } from '../../data/rules';
import type { KpiKey } from '../../kpi/computeKpis';
import { STATUS } from '../../scene/palette';
import { useWarehouse } from '../../store/useWarehouse';
import { formatClock } from '../format';
import { Sparkline } from './Sparkline';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const minutes = (v: number) => `${Math.round(v)} min`;
const units = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}K` : `${Math.round(v)}`);

const PANEL_INNER = 268;
const TILE_INNER = 122;

export function KpiPanel() {
  const open = useWarehouse((s) => s.kpiOpen);
  const k = useWarehouse((s) => s.kpis[s.activeSiteId]);
  const history = useWarehouse((s) => s.kpiHistory[s.activeSiteId]);
  if (!open) return null;

  const otdOk = k.onTimeRate != null && k.onTimeRate >= ON_TIME_TARGET;

  return (
    <aside className="kpi-panel" aria-label="Operations KPIs">
      <div className="kpi-head">
        <span className="panel-kicker">Operations KPIs</span>
        <span className="kpi-window">Live · rolling</span>
      </div>

      {/* Hero: the one number this view leads with */}
      <section className="kpi-hero">
        <div className="kpi-label">On-time delivery</div>
        <div className="kpi-hero-row">
          <span className="kpi-hero-value">{k.onTimeRate == null ? '—' : pct(k.onTimeRate)}</span>
          <Delta metric="onTimeRate" higherIsGood format={(v) => `${Math.round(v * 100)} pts`} scale={100} />
        </div>
        <StatusLine ok={otdOk} okText={`On target (≥ ${pct(ON_TIME_TARGET)})`} badText={`Below ${pct(ON_TIME_TARGET)} target`} />
        <div className="kpi-sub">
          {k.onTimeArrivals} of {k.totalArrivals} arrivals on time · last 4 h
        </div>
        <Sparkline samples={history} metric="onTimeRate" format={pct} width={PANEL_INNER} minSpan={0.1} label="On-time delivery" />
      </section>

      <div className="kpi-tiles">
        <Tile
          label="Avg turnaround"
          value={k.avgTurnaround == null ? '—' : minutes(k.avgTurnaround)}
          delta={<Delta metric="avgTurnaround" higherIsGood={false} format={(v) => `${Math.round(v)} min`} />}
          sub="yard → depart · 2 h"
        >
          <Sparkline samples={history} metric="avgTurnaround" format={minutes} width={TILE_INNER} minSpan={6} label="Average turnaround" />
        </Tile>
        <Tile
          label="Throughput"
          value={`${units(k.throughputPerHour)} u/h`}
          delta={<Delta metric="throughputPerHour" higherIsGood format={units} />}
          sub="units shipped · 1 h"
        >
          <Sparkline samples={history} metric="throughputPerHour" format={units} width={TILE_INNER} minSpan={40} label="Throughput" />
        </Tile>
      </div>

      <section className="kpi-meters">
        <KpiMeter label="Dock utilization" value={k.dockUtilization} warnAbove={0.9} hint="occupied / usable docks" />
        <KpiMeter label="Inventory health" value={k.inventoryHealth} warnBelow={0.8} badBelow={0.6} hint="bins above reorder point" />
        <KpiMeter label="Forklift utilization" value={k.fleetUtilization} hint="moving or working" />
      </section>

      <DelayedList ids={k.delayedShipmentIds} />
    </aside>
  );
}

function Tile({ label, value, delta, sub, children }: { label: string; value: string; delta: ReactNode; sub: string; children: ReactNode }) {
  return (
    <section className="kpi-tile">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {delta}
      <div className="kpi-sub">{sub}</div>
      {children}
    </section>
  );
}

/** Change vs the oldest sample in the trend window, coloured by whether the direction is good. */
function Delta({
  metric,
  higherIsGood,
  format,
  scale = 1,
}: {
  metric: KpiKey;
  higherIsGood: boolean;
  format: (v: number) => string;
  scale?: number;
}) {
  const history = useWarehouse((s) => s.kpiHistory[s.activeSiteId]);
  const current = useWarehouse((s) => s.kpis[s.activeSiteId][metric]);
  const base = history.find((h) => h[metric] != null);
  if (!base || current == null || history.length < 2) return <div className="kpi-delta is-flat">no change yet</div>;

  const diff = current - (base[metric] as number);
  const flat = Math.abs(diff * scale) < 0.5;
  const good = flat ? null : diff > 0 === higherIsGood;
  const cls = flat ? 'is-flat' : good ? 'is-good' : 'is-bad';
  const arrow = flat ? '→' : diff > 0 ? '▲' : '▼';
  return (
    <div className={`kpi-delta ${cls}`}>
      {arrow} {flat ? 'flat' : `${diff > 0 ? '+' : '−'}${format(Math.abs(diff))}`}
      <span className="kpi-delta-base"> vs {formatClock(base.t)}</span>
    </div>
  );
}

function StatusLine({ ok, okText, badText }: { ok: boolean; okText: string; badText: string }) {
  return (
    <div className="kpi-status" style={{ color: ok ? STATUS.good : STATUS.warn }}>
      <span aria-hidden>{ok ? '✓' : '⚠'}</span> {ok ? okText : badText}
    </div>
  );
}

function KpiMeter({
  label,
  value,
  hint,
  warnAbove,
  warnBelow,
  badBelow,
}: {
  label: string;
  value: number;
  hint: string;
  warnAbove?: number;
  warnBelow?: number;
  badBelow?: number;
}) {
  const severity =
    badBelow != null && value < badBelow
      ? 'bad'
      : (warnBelow != null && value < warnBelow) || (warnAbove != null && value > warnAbove)
        ? 'warn'
        : 'ok';
  const color = severity === 'bad' ? STATUS.bad : severity === 'warn' ? STATUS.warn : STATUS.info;
  return (
    <div className="kpi-meter" title={hint}>
      <div className="meter-row">
        <span>
          {label}
          {severity !== 'ok' && (
            <span className="kpi-flag" style={{ color }}>
              {' '}
              ⚠ {severity === 'bad' ? 'critical' : 'watch'}
            </span>
          )}
        </span>
        <span className="mono kpi-meter-value">{pct(value)}</span>
      </div>
      <div className="meter-track" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)` }}>
        <div className="meter-fill" style={{ width: pct(value), background: color }} />
      </div>
    </div>
  );
}

function DelayedList({ ids }: { ids: string[] }) {
  const shipments = useWarehouse((s) => s.shipments);
  const trucks = useWarehouse((s) => s.trucks);
  const simTime = useWarehouse((s) => s.simTime);
  const focus = useWarehouse((s) => s.focus);
  const delayed = ids.map((id) => shipments.find((s) => s.id === id)!).filter(Boolean);

  return (
    <section className="kpi-delayed">
      <div className="kpi-label">
        Late-arriving trucks <span className="kpi-count">{delayed.length}</span>
      </div>
      {delayed.length === 0 ? (
        <div className="kpi-sub" style={{ color: STATUS.good }}>
          ✓ All trucks on schedule
        </div>
      ) : (
        <ul>
          {delayed.map((s) => {
            const truck = trucks.find((t) => t.id === s.truckId);
            return (
              <li key={s.id}>
                <button onClick={() => truck && focus({ kind: 'truck', id: truck.id })}>
                  <span style={{ color: STATUS.warn }} aria-hidden>
                    ⚠
                  </span>
                  <span className="mono">{truck?.plate ?? s.truckId}</span>
                  <span className="kpi-late">+{Math.round(simTime - s.scheduledAt)} min late</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
