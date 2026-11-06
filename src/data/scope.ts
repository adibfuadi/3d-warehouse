import type { ID, WarehouseData } from './types';

/** Same shape as the network data, narrowed to one site's entities. */
export function scopeToSite(d: WarehouseData, siteId: ID): WarehouseData {
  return {
    ...d,
    activeSiteId: siteId,
    inventory: d.inventory.filter((x) => x.siteId === siteId),
    docks: d.docks.filter((x) => x.siteId === siteId),
    trucks: d.trucks.filter((x) => x.siteId === siteId),
    forklifts: d.forklifts.filter((x) => x.siteId === siteId),
    shipments: d.shipments.filter((x) => x.siteId === siteId),
  };
}
