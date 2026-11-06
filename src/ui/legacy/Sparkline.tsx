import { useState } from 'react';
import type { KpiKey, KpiSample } from '../../kpi/computeKpis';
import { formatClock } from '../format';

interface Props {
  samples: KpiSample[];
  metric: KpiKey;
  format: (v: number) => string;
  width: number;
  height?: number;
  /** Smallest y-range shown, so tiny wiggles don't look like big swings. */
  minSpan: number;
  label: string;
}

const PAD = 4;

/** Single-series trend line: de-emphasised line, accent dot on the latest value, hover crosshair. */
export function Sparkline({ samples, metric, format, width, height = 34, minSpan, label }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const points = samples
    .map((s) => ({ t: s.t, v: s[metric] }))
    .filter((p): p is { t: number; v: number } => p.v != null);

  if (points.length < 2) {
    return (
      <div className="spark-empty" style={{ width, height }}>
        Collecting trend…
      </div>
    );
  }

  const values = points.map((p) => p.v);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const x = (t: number) => PAD + ((t - t0) / Math.max(1, t1 - t0)) * (width - PAD * 2);
  const y = (v: number) => height - PAD - ((v - lo) / (hi - lo)) * (height - PAD * 2);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const last = points[points.length - 1];
  const active = hover != null ? points[hover] : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.t) - px) < Math.abs(x(points[best].t) - px)) best = i;
    });
    setHover(best);
  };

  return (
    <div className="spark" style={{ width }}>
      <svg
        width={width}
        height={height}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`${label} trend: ${format(points[0].v)} at ${formatClock(t0)} to ${format(last.v)} at ${formatClock(t1)}`}
      >
        <path d={d} fill="none" stroke="var(--spark-line)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {active ? (
          <>
            <line x1={x(active.t)} x2={x(active.t)} y1={0} y2={height} stroke="var(--text-dim)" strokeWidth={1} strokeDasharray="2 2" />
            <circle cx={x(active.t)} cy={y(active.v)} r={4} fill="var(--accent)" stroke="var(--panel-solid)" strokeWidth={2} />
          </>
        ) : (
          <circle cx={x(last.t)} cy={y(last.v)} r={4} fill="var(--accent)" stroke="var(--panel-solid)" strokeWidth={2} />
        )}
      </svg>
      {active && (
        <div className="spark-tip" style={{ left: Math.min(Math.max(x(active.t), 40), width - 40) }}>
          <span className="mono">{formatClock(active.t)}</span> <b>{format(active.v)}</b>
        </div>
      )}
    </div>
  );
}
