import { useEffect } from 'react';
import { WarehouseScene } from './scene/WarehouseScene';
import { startSimulation, useWarehouse } from './store/useWarehouse';
import { Toasts } from './ui/Alerts';
import { Inspector } from './ui/Inspector';
import { KpiCards } from './ui/KpiCards';
import { OpsTable } from './ui/OpsTable';
import { ShipmentTracking } from './ui/ShipmentTracking';
import { TopBar } from './ui/TopBar';
import { ViewControls } from './ui/ViewControls';

export function App() {
  const site = useWarehouse((s) => s.sites.find((x) => x.id === s.activeSiteId)!);
  useEffect(() => startSimulation(), []);

  return (
    <div className="app">
      <WarehouseScene />
      {/* Re-keyed per site so the title card replays on every switch */}
      <div className="site-banner" key={site.id} aria-hidden>
        <span className="site-banner-code">{site.code}</span>
        <span className="site-banner-name">{site.name}</span>
        <span className="site-banner-city">{site.city}</span>
      </div>
      <TopBar />
      <KpiCards />
      <ViewControls />
      <Inspector />
      <ShipmentTracking />
      <OpsTable />
      <Toasts />
    </div>
  );
}
