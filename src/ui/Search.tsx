import { Box, Forklift, PackageOpen, Search as SearchIcon, Truck, Warehouse } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Selection, WarehouseData } from '../data/types';
import { useWarehouse } from '../store/useWarehouse';

interface Result {
  key: string;
  icon: ReactNode;
  title: string;
  sub: string;
  site: string;
  target: NonNullable<Selection>;
}

const MAX_RESULTS = 8;

function searchAll(d: WarehouseData, q: string): Result[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  const site = (id: string) => d.sites.find((s) => s.id === id)?.code ?? '';
  const hit = (...fields: string[]) => fields.some((f) => f.toLowerCase().includes(needle));
  const out: Result[] = [];

  for (const t of d.trucks)
    if (hit(t.plate, t.carrier, t.driver))
      out.push({ key: t.id, icon: <Truck size={15} />, title: t.plate, sub: `${t.carrier} · ${t.driver}`, site: site(t.siteId), target: { kind: 'truck', id: t.id } });
  for (const f of d.forklifts)
    if (hit(f.code, f.operator, f.model))
      out.push({ key: f.id, icon: <Forklift size={15} />, title: f.code, sub: `${f.operator} · ${f.model}`, site: site(f.siteId), target: { kind: 'forklift', id: f.id } });
  for (const r of d.inventory)
    if (hit(r.code, r.sku, r.productName))
      out.push({ key: r.id, icon: <Box size={15} />, title: `Bin ${r.code}`, sub: `${r.productName} · ${r.quantity} units`, site: site(r.siteId), target: { kind: 'rack', id: r.id } });
  for (const k of d.docks)
    if (hit(k.code, `dock ${k.code}`))
      out.push({ key: k.id, icon: <Warehouse size={15} />, title: `Dock ${k.code}`, sub: k.status, site: site(k.siteId), target: { kind: 'dock', id: k.id } });
  // Only shipments whose truck is still on that job can be shown on the map.
  for (const s of d.shipments) {
    const truck = d.trucks.find((t) => t.id === s.truckId);
    if (s.status !== 'completed' && truck?.shipmentId === s.id && hit(s.id, s.counterparty))
      out.push({ key: s.id, icon: <PackageOpen size={15} />, title: s.id, sub: `${s.type === 'outbound' ? 'To' : 'From'} ${s.counterparty} · ${truck.plate}`, site: site(s.siteId), target: { kind: 'truck', id: truck.id } });
  }
  return out.slice(0, MAX_RESULTS);
}

/** Global search across every site; "/" focuses it, Enter jumps to the highlighted hit. */
export function Search() {
  const state = useWarehouse();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => (open ? searchAll(state, q) : []), [state, q, open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== input.current) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pick = (r: Result) => {
    state.focus(r.target);
    setQ('');
    setOpen(false);
    input.current?.blur();
  };

  return (
    <div className="search">
      <SearchIcon size={16} className="search-icon" />
      <input
        ref={input}
        value={q}
        placeholder="Search sites, trucks, forklifts, bins, shipments…"
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          // Number keys switch sites elsewhere; keep typing local to the field.
          e.stopPropagation();
          if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1));
          else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
          else if (e.key === 'Enter' && results[active]) pick(results[active]);
          else if (e.key === 'Escape') input.current?.blur();
        }}
        aria-label="Search"
      />
      <kbd>/</kbd>
      {open && q.trim() && (
        <ul className="search-results" role="listbox">
          {results.length === 0 && <li className="search-empty">No matches for “{q}”</li>}
          {results.map((r, i) => (
            <li key={r.key} role="option" aria-selected={i === active}>
              <button className={i === active ? 'is-active' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)} onMouseEnter={() => setActive(i)}>
                <span className="search-result-icon">{r.icon}</span>
                <span className="search-result-text">
                  <b>{r.title}</b>
                  <span>{r.sub}</span>
                </span>
                <span className="site-code">{r.site}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
