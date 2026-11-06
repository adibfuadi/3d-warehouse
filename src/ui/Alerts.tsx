import { Bell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Alert } from '../alerts/detectAlerts';
import { STATUS } from '../scene/palette';
import { useWarehouse } from '../store/useWarehouse';
import { formatClock } from './format';

const TOAST_MS = 6000;
const MAX_TOASTS = 4;

const LEVEL_ICON = { info: 'ⓘ', warn: '⚠', bad: '⛔' };
const LEVEL_COLOR = { info: STATUS.info, warn: STATUS.warn, bad: STATUS.bad };

function useSiteCode() {
  const sites = useWarehouse((s) => s.sites);
  return (siteId: string) => sites.find((x) => x.id === siteId)?.code ?? '';
}

function AlertBody({ alert, code }: { alert: Alert; code: string }) {
  return (
    <>
      <span className="alert-icon" style={{ color: LEVEL_COLOR[alert.level] }} aria-label={alert.level}>
        {LEVEL_ICON[alert.level]}
      </span>
      <span className="alert-text">
        <span className="alert-title">
          <span className="site-code">{code}</span> {alert.title}
        </span>
        <span className="alert-detail">{alert.detail}</span>
      </span>
    </>
  );
}

/** Pop-up notifications for new alerts from every site; click one to jump there. */
export function Toasts() {
  const alerts = useWarehouse((s) => s.alerts);
  const focus = useWarehouse((s) => s.focus);
  const code = useSiteCode();
  const seen = useRef(new Set(alerts.map((a) => a.id)));
  const [toasts, setToasts] = useState<Alert[]>([]);

  useEffect(() => {
    const fresh = alerts.filter((a) => !seen.current.has(a.id));
    if (!fresh.length) return;
    fresh.forEach((a) => seen.current.add(a.id));
    setToasts((t) => [...fresh, ...t].slice(0, MAX_TOASTS));
    fresh.forEach((a) => setTimeout(() => setToasts((t) => t.filter((x) => x.id !== a.id)), TOAST_MS));
  }, [alerts]);

  const dismiss = (id: string) => setToasts((t) => t.filter((x) => x.id !== id));

  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((a) => (
        <div key={a.id} className={`toast level-${a.level}`}>
          <button
            className="toast-main"
            onClick={() => {
              if (a.target) focus(a.target);
              dismiss(a.id);
            }}
          >
            <AlertBody alert={a} code={code(a.siteId)} />
            <span className="toast-go">View →</span>
          </button>
          <button className="toast-close" onClick={() => dismiss(a.id)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

/** Bell in the top bar with an unread badge and the recent alert history. */
export function AlertLog() {
  const alerts = useWarehouse((s) => s.alerts);
  const unread = useWarehouse((s) => s.unreadAlerts);
  const markRead = useWarehouse((s) => s.markAlertsRead);
  const focus = useWarehouse((s) => s.focus);
  const code = useSiteCode();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) markRead();
  }, [open, unread, markRead]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, []);

  return (
    <div className="alert-log" ref={ref}>
      <button className="icon-btn bell" onClick={() => setOpen((o) => !o)} aria-label={`Alerts, ${unread} unread`} aria-expanded={open}>
        <Bell size={18} />
        {unread > 0 && <span className="bell-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="alert-menu">
          <div className="site-menu-head">
            <span className="panel-kicker">Alerts · all sites</span>
            <span className="site-menu-otd">{alerts.length} recent</span>
          </div>
          {alerts.length === 0 ? (
            <div className="alert-empty">✓ Nothing to report yet</div>
          ) : (
            <ul>
              {alerts.map((a) => (
                <li key={a.id}>
                  <button
                    onClick={() => {
                      if (a.target) focus(a.target);
                      setOpen(false);
                    }}
                  >
                    <AlertBody alert={a} code={code(a.siteId)} />
                    <span className="alert-time mono">{formatClock(a.at)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
