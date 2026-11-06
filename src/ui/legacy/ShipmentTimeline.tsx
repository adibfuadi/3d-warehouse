import { useMemo, useState } from 'react';
import { DOCK_STATUS_COLOR, SHIPMENT_TYPE_COLOR, STATUS } from '../../scene/palette';
import { scopeToSite } from '../../data/scope';
import { useWarehouse } from '../../store/useWarehouse';
import { buildTimeline, type TimelineItem } from '../../timeline/buildTimeline';
import { formatClock, titleCase } from '../format';

const PAST_MIN = 90;
const FUTURE_MIN = 60;
const TICK_MIN = 15;

const PHASE_LABEL = { done: 'Completed', active: 'At dock', waiting: 'Waiting in yard', planned: 'En route' };

export function ShipmentTimeline() {
  const open = useWarehouse((s) => s.timelineOpen);
  const state = useWarehouse();
  const [hover, setHover] = useState<{ item: TimelineItem; x: number; y: number } | null>(null);

  const now = state.simTime;
  const from = now - PAST_MIN;
  const to = now + FUTURE_MIN;
  const rows = useMemo(() => buildTimeline(scopeToSite(state, state.activeSiteId), from, to), [state, from, to]);
  if (!open) return null;

  const pos = (t: number) => ((Math.min(Math.max(t, from), to) - from) / (to - from)) * 100;
  const ticks: number[] = [];
  for (let t = Math.ceil(from / TICK_MIN) * TICK_MIN; t <= to; t += TICK_MIN) ticks.push(t);
  const nearNow = (t: number) => Math.abs(t - now) < 7; // its label would collide with NOW

  const { selection, focus } = state;
  const truckById = new Map(state.trucks.map((t) => [t.id, t]));

  return (
    <section className="timeline" aria-label="Shipment timeline">
      <div className="timeline-head">
        <span className="panel-kicker">Shipment timeline</span>
        <span className="timeline-window">
          {formatClock(from)} – {formatClock(to)}
        </span>
        <ul className="timeline-legend">
          <li>
            <i style={{ background: SHIPMENT_TYPE_COLOR.inbound }} /> ↓ Inbound
          </li>
          <li>
            <i style={{ background: SHIPMENT_TYPE_COLOR.outbound }} /> ↑ Outbound
          </li>
          <li>
            <i className="is-planned" /> Planned (ETA)
          </li>
          <li>
            <i className="is-sched" /> Scheduled slot
          </li>
          <li>
            <span style={{ color: STATUS.bad }}>⚠</span> Late
          </li>
        </ul>
      </div>

      <div className="timeline-body">
        <div className="timeline-axis">
          <div className="timeline-label" />
          <div className="timeline-track">
            {ticks.map((t) => (
              <span key={t} className="timeline-tick" style={{ left: `${pos(t)}%` }}>
                {nearNow(t) ? '' : formatClock(t)}
              </span>
            ))}
            <span className="timeline-now-label" style={{ left: `${pos(now)}%` }}>
              NOW {formatClock(now)}
            </span>
          </div>
        </div>

        <div className="timeline-rows">
          {/* Grid and "now" line span every row */}
          <div className="timeline-overlay">
            <div className="timeline-label" />
            <div className="timeline-track">
              {ticks.map((t) => (
                <span key={t} className="timeline-gridline" style={{ left: `${pos(t)}%` }} />
              ))}
              <span className="timeline-now" style={{ left: `${pos(now)}%` }} />
            </div>
          </div>

          {rows.map((row) => {
            const rowSelected = row.dockId != null && selection?.kind === 'dock' && selection.id === row.dockId;
            return (
              <div key={row.id} className={`timeline-row kind-${row.kind} ${rowSelected ? 'is-selected' : ''}`}>
                <div className="timeline-label">
                  {row.dockId ? (
                    <button onClick={() => focus({ kind: 'dock', id: row.dockId! })} title={titleCase(row.dockStatus!)}>
                      <span className="dot" style={{ background: DOCK_STATUS_COLOR[row.dockStatus!] }} />
                      {row.label}
                      {row.dockStatus === 'maintenance' && <span className="timeline-maint">maint.</span>}
                    </button>
                  ) : (
                    <span>{row.label}</span>
                  )}
                </div>
                <div className="timeline-track">
                  {row.dockStatus === 'maintenance' && <div className="timeline-blocked" />}
                  {row.items.map((item) => {
                    const truck = truckById.get(item.truckId);
                    const selected = selection?.kind === 'truck' && selection.id === item.truckId && truck?.shipmentId === item.shipmentId;
                    const left = pos(item.start);
                    const width = Math.max(pos(item.end) - left, 0.6);
                    return (
                      <div key={item.shipmentId}>
                        {item.phase !== 'done' && (
                          <span className="timeline-slot" style={{ left: `${pos(item.scheduledAt)}%` }} />
                        )}
                        <button
                          className={`timeline-bar phase-${item.phase} ${selected ? 'is-selected' : ''}`}
                          style={
                            {
                              left: `${left}%`,
                              width: `${width}%`,
                              '--bar': SHIPMENT_TYPE_COLOR[item.type],
                              '--fill': `${item.progress * 100}%`,
                            } as React.CSSProperties
                          }
                          onClick={() => focus({ kind: 'truck', id: item.truckId })}
                          onPointerMove={(e) => setHover({ item, x: e.clientX, y: e.clientY })}
                          onPointerLeave={() => setHover(null)}
                          aria-label={`${item.shipmentId} ${item.type} ${PHASE_LABEL[item.phase]}`}
                        >
                          <span className="timeline-bar-text">
                            {item.type === 'inbound' ? '↓' : '↑'} {item.shipmentId.replace('SHP-', '')}
                          </span>
                          {item.late && <span className="timeline-late">⚠</span>}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {hover && <Tooltip {...hover} plate={truckById.get(hover.item.truckId)?.plate} />}
    </section>
  );
}

function Tooltip({ item, x, y, plate }: { item: TimelineItem; x: number; y: number; plate?: string }) {
  const lateText =
    item.lateBy > 0 ? `+${Math.round(item.lateBy)} min vs slot` : `${Math.round(-item.lateBy)} min early`;
  return (
    <div className="timeline-tip" style={{ left: x, top: y }}>
      <div className="timeline-tip-head">
        <span className="mono">{item.shipmentId}</span>
        <span style={{ color: SHIPMENT_TYPE_COLOR[item.type] }}>
          {item.type === 'inbound' ? '↓' : '↑'} {titleCase(item.type)}
        </span>
      </div>
      <dl>
        <dt>Status</dt>
        <dd>{PHASE_LABEL[item.phase]}</dd>
        <dt>Truck</dt>
        <dd className="mono">{plate ?? '—'}</dd>
        <dt>Slot</dt>
        <dd>{formatClock(item.scheduledAt)}</dd>
        <dt>{item.phase === 'planned' ? 'ETA' : item.phase === 'waiting' ? 'Arrived' : 'At dock'}</dt>
        <dd>
          {formatClock(item.start)}
          {item.phase !== 'waiting' && ` – ${formatClock(item.end)}`}
        </dd>
        <dt>Arrival</dt>
        <dd style={{ color: item.late ? STATUS.bad : undefined }}>
          {item.late && '⚠ '}
          {lateText}
        </dd>
      </dl>
    </div>
  );
}
