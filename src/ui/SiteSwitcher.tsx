import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ON_TIME_TARGET } from '../data/rules';
import type { Site } from '../data/types';
import type { Kpis } from '../kpi/computeKpis';
import { STATUS } from '../scene/palette';
import { activeOnly, useWarehouse } from '../store/useWarehouse';

const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`);

/** What needs attention at a site, worst first. Used for the alert dot and summary line. */
function siteAlerts(k: Kpis) {
  const alerts: { level: 'bad' | 'warn'; text: string }[] = [];
  if (k.delayedShipmentIds.length) alerts.push({ level: 'bad', text: `${k.delayedShipmentIds.length} late truck${k.delayedShipmentIds.length > 1 ? 's' : ''}` });
  if (k.onTimeRate != null && k.onTimeRate < ON_TIME_TARGET) alerts.push({ level: 'warn', text: 'OTD below target' });
  if (k.inventoryHealth < 0.8) alerts.push({ level: 'warn', text: 'low stock' });
  return alerts;
}

export function SiteSwitcher() {
  const sites = useWarehouse((s) => s.sites);
  const activeSiteId = useWarehouse((s) => s.activeSiteId);
  const kpis = useWarehouse((s) => s.kpis);
  const setActiveSite = useWarehouse((s) => s.setActiveSite);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = sites.find((s) => s.id === activeSiteId)!;
  // Subtitle on the site card: storage fill and docks in use.
  const fill = useWarehouse((s) => {
    const bins = activeOnly(s.inventory, s.activeSiteId);
    return bins.reduce((n, r) => n + r.quantity, 0) / Math.max(1, bins.reduce((n, r) => n + r.capacity, 0));
  });
  const docked = useWarehouse((s) => activeOnly(s.docks, s.activeSiteId).filter((d) => d.status === 'occupied').length);
  const usable = useWarehouse((s) => activeOnly(s.docks, s.activeSiteId).filter((d) => d.status !== 'maintenance').length);

  // Number keys jump between sites, like control groups in an RTS.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') setOpen(false);
      const n = Number(e.key);
      if (n >= 1 && n <= sites.length) {
        setActiveSite(sites[n - 1].id);
        setOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onClick);
    };
  }, [sites, setActiveSite]);

  const network = Object.values(kpis).reduce(
    (acc, k) => ({ onTime: acc.onTime + k.onTimeArrivals, total: acc.total + k.totalArrivals }),
    { onTime: 0, total: 0 },
  );
  const otherAlerts = sites.filter((s) => s.id !== activeSiteId && siteAlerts(kpis[s.id]).some((a) => a.level === 'bad')).length;

  return (
    <div className="site-switcher" ref={ref}>
      <button className="site-current" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="listbox">
        <span className="site-badge">{active.code}</span>
        <span className="site-text">
          <span className="site-name">{active.name}</span>
          <span className="site-city">
            {Math.round(fill * 100)}% full · {docked}/{usable} docked
          </span>
        </span>
        {otherAlerts > 0 && (
          <span className="site-other-alert" title={`${otherAlerts} other site(s) need attention`}>
            ⚠ {otherAlerts}
          </span>
        )}
        <ChevronRight size={16} className="site-caret" />
        <span className="site-divider" />
        <ChevronDown size={16} className="site-caret" />
      </button>

      {open && (
        <div className="site-menu" role="listbox" aria-label="Warehouse sites">
          <div className="site-menu-head">
            <span className="panel-kicker">Network · {sites.length} sites</span>
            <span className="site-menu-otd">
              OTD <b>{pct(network.total ? network.onTime / network.total : null)}</b>
            </span>
          </div>
          {sites.map((site, i) => (
            <SiteCard
              key={site.id}
              site={site}
              hotkey={i + 1}
              k={kpis[site.id]}
              active={site.id === activeSiteId}
              onPick={() => {
                setActiveSite(site.id);
                setOpen(false);
              }}
            />
          ))}
          <div className="site-menu-foot">
            Press <kbd>1</kbd>–<kbd>{sites.length}</kbd> to switch sites
          </div>
        </div>
      )}
    </div>
  );
}

function SiteCard({ site, hotkey, k, active, onPick }: { site: Site; hotkey: number; k: Kpis; active: boolean; onPick: () => void }) {
  const alerts = siteAlerts(k);
  const worst = alerts[0]?.level;
  return (
    <button className={`site-card ${active ? 'is-active' : ''}`} role="option" aria-selected={active} onClick={onPick}>
      <div className="site-card-top">
        <span className="site-code">{site.code}</span>
        <span className="site-text">
          <span className="site-name">{site.name}</span>
          <span className="site-city">{site.city}</span>
        </span>
        <kbd>{hotkey}</kbd>
      </div>
      <dl className="site-card-stats">
        <div>
          <dt>On-time</dt>
          <dd>{pct(k.onTimeRate)}</dd>
        </div>
        <div>
          <dt>Docks busy</dt>
          <dd>{pct(k.dockUtilization)}</dd>
        </div>
        <div>
          <dt>Bins healthy</dt>
          <dd>{pct(k.inventoryHealth)}</dd>
        </div>
      </dl>
      <div className="site-card-alert" style={{ color: worst ? STATUS[worst] : STATUS.good }}>
        {worst ? `⚠ ${alerts.map((a) => a.text).join(' · ')}` : '✓ All clear'}
      </div>
    </button>
  );
}
