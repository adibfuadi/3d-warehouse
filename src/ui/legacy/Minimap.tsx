import type { PointerEvent } from 'react';
import { BUILDING, DOCK_X, RACK_SIZE } from '../../data/layout';
import type { Vec2 } from '../../data/types';
import { useCameraView, entityPosition } from '../../scene/CameraRig';
import { DOCK_STATUS_COLOR, STATUS } from '../../scene/palette';
import { isOnMap, ROAD_Z, truckPlacement } from '../../scene/truckPlacement';
import { activeOnly, useWarehouse } from '../../store/useWarehouse';

// World area shown: building plus truck yard, in floor meters.
const VIEW = { minX: -40, maxX: 60, minZ: -28, maxZ: 35 };
const W = VIEW.maxX - VIEW.minX;
const H = VIEW.maxZ - VIEW.minZ;

/** Top-down map of the active site; shows the camera's view and pans it on click. */
export function Minimap() {
  const state = useWarehouse();
  const footprint = useCameraView((s) => s.footprint);
  const site = state.sites.find((s) => s.id === state.activeSiteId)!;
  const racks = activeOnly(state.inventory, site.id);
  const docks = activeOnly(state.docks, site.id);
  const trucks = activeOnly(state.trucks, site.id);
  const forklifts = activeOnly(state.forklifts, site.id);
  const selected = state.selection && entityPosition(state, state.selection);

  const onClick = (e: PointerEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const world = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    state.focusPoint([world.x, world.y] as Vec2);
  };

  return (
    <section className="minimap" aria-label="Minimap">
      <div className="minimap-head">
        <span className="panel-kicker">Map</span>
        <span className="site-code">{site.code}</span>
      </div>
      <svg viewBox={`${VIEW.minX} ${VIEW.minZ} ${W} ${H}`} onPointerDown={onClick} role="img" aria-label={`Map of ${site.name}`}>
        <rect x={-38} y={-28} width={96} height={ROAD_Z - 4 + 28} fill="#f8fafd" />
        <rect x={VIEW.minX} y={ROAD_Z - 4} width={W} height={8} fill="#cfd8e8" />
        <rect x={DOCK_X} y={-24} width={32} height={46} fill="#e6ebf4" />
        <rect
          x={BUILDING.minX}
          y={BUILDING.minZ}
          width={BUILDING.maxX - BUILDING.minX}
          height={BUILDING.maxZ - BUILDING.minZ}
          fill="#dfe6f2"
          stroke="#2f62e6"
          strokeWidth={0.6}
        />
        {racks.map((r) => (
          <rect
            key={r.id}
            x={r.position[0] - RACK_SIZE.width / 2}
            y={r.position[1] - RACK_SIZE.depth / 2}
            width={RACK_SIZE.width}
            height={RACK_SIZE.depth}
            rx={0.3}
            fill={r.quantity < r.reorderPoint ? STATUS.bad : '#9aa8c0'}
          />
        ))}
        {docks.map((d) => (
          <rect key={d.id} x={DOCK_X - 0.4} y={d.position[1] - 1.8} width={2.2} height={3.6} fill={DOCK_STATUS_COLOR[d.status]} />
        ))}
        {trucks.map((t) => {
          const p = truckPlacement(t, state);
          if (!isOnMap(p)) return null;
          return <rect key={t.id} x={p[0] - 4.5} y={p[1] - 1.2} width={9.4} height={2.4} rx={0.4} fill="#2f62e6" />;
        })}
        {forklifts.map((f) => (
          <circle key={f.id} cx={f.position[0]} cy={f.position[1]} r={1} fill="#eab308" stroke="#ffffff" strokeWidth={0.3} />
        ))}
        {selected && <circle cx={selected[0]} cy={selected[1]} r={3} fill="none" stroke="var(--accent)" strokeWidth={0.8} />}
        {footprint.length === 4 && (
          <polygon
            points={footprint.map((p) => p.join(',')).join(' ')}
            fill="rgba(47, 98, 230, 0.08)"
            stroke="var(--accent)"
            strokeWidth={0.6}
            strokeLinejoin="round"
          />
        )}
      </svg>
      <div className="minimap-hint">Click to move camera</div>
    </section>
  );
}
