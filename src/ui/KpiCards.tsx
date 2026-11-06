import { ArrowDown, ArrowUp, Clock, Package, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import type { KpiKey } from '../kpi/computeKpis';
import { useWarehouse } from '../store/useWarehouse';

const fmtInt = (v: number) => Math.round(v).toLocaleString('en-US');

/** Three headline numbers for the site on screen, as in the reference layout. */
export function KpiCards() {
  const site = useWarehouse((s) => s.sites.find((x) => x.id === s.activeSiteId)!);
  const k = useWarehouse((s) => s.kpis[s.activeSiteId]);
  const outboundOnSite = k.trucksOnSite - k.inboundOnSite;

  return (
    <div className="kpi-cards">
      <KpiCard icon={<Package size={20} />} label="Stock on hand" value={fmtInt(k.stockOnHand)} metric="stockOnHand"
        delta={(d) => `${d > 0 ? '+' : '−'}${fmtInt(Math.abs(d))}`} sub={`units · ${site.code}`} />
      <KpiCard icon={<Truck size={20} />} label="Trucks on site" value={String(k.trucksOnSite)} metric="trucksOnSite"
        delta={(d) => `${d > 0 ? '+' : '−'}${Math.abs(d)}`}
        sub={`${k.inboundOnSite} inbound · ${outboundOnSite} outbound`} neutral />
      <KpiCard icon={<Clock size={20} />} label="On-time delivery"
        value={k.onTimeRate == null ? '—' : `${(k.onTimeRate * 100).toFixed(1)}%`} metric="onTimeRate"
        delta={(d) => `${d > 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(1)}%`} sub={`last 4 h · ${site.code}`} />
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  metric,
  delta,
  sub,
  neutral = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  metric: KpiKey;
  delta: (d: number) => string;
  sub: string;
  /** Neither direction is good or bad (e.g. truck count). */
  neutral?: boolean;
}) {
  const history = useWarehouse((s) => s.kpiHistory[s.activeSiteId]);
  const current = useWarehouse((s) => s.kpis[s.activeSiteId][metric]);
  const base = history.find((h) => h[metric] != null)?.[metric];
  const d = base != null && current != null && history.length > 1 ? current - base : 0;
  const tone = d === 0 || neutral ? 'is-flat' : d > 0 ? 'is-good' : 'is-bad';

  return (
    <section className="kpi-card" aria-label={label}>
      <span className="kpi-card-icon">{icon}</span>
      <div className="kpi-card-text">
        <span className="kpi-card-label">{label}</span>
        <span className="kpi-card-row">
          <b className="kpi-card-value">{value}</b>
          {d !== 0 && (
            <span className={`kpi-card-delta ${tone}`} title="Change over the last sim-hour">
              {d > 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
              {delta(d)}
            </span>
          )}
        </span>
        <span className="kpi-card-sub">{sub}</span>
      </div>
    </section>
  );
}
