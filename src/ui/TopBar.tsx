import { ChevronDown } from 'lucide-react';
import { useWarehouse } from '../store/useWarehouse';
import { AlertLog } from './Alerts';
import { formatClock } from './format';
import { Search } from './Search';
import { SiteSwitcher } from './SiteSwitcher';

export function TopBar() {
  const simTime = useWarehouse((s) => s.simTime);
  const paused = useWarehouse((s) => s.paused);
  const togglePause = useWarehouse((s) => s.togglePause);

  return (
    <header className="topbar">
      <div className="brand">
        <BrandMark />
        TrackHouse
      </div>
      <Search />
      <SiteSwitcher />

      <div className="topbar-right">
        <button
          className={`live-pill ${paused ? 'is-paused' : ''}`}
          onClick={togglePause}
          title={paused ? 'Resume live updates' : 'Pause live updates'}
        >
          <span className="live-dot" />
          {paused ? 'Paused' : 'Live'} <b>{formatClock(simTime)}</b>
        </button>
        <AlertLog />
        <div className="user">
          <span className="user-avatar" aria-hidden>
            OM
          </span>
          <span className="user-text">
            <b>Ops Manager</b>
            <span>Operations</span>
          </span>
          <ChevronDown size={16} className="site-caret" />
        </div>
      </div>
    </header>
  );
}

/** Isometric cube logo. */
function BrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden>
      <path d="M12 2 21 7 12 12 3 7Z" fill="#5b86f0" />
      <path d="M3 7 12 12v10L3 17Z" fill="#2f62e6" />
      <path d="M21 7 12 12v10l9-5Z" fill="#1f47b8" />
    </svg>
  );
}
