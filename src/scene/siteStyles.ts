import { useWarehouse } from '../store/useWarehouse';
import { BRAND } from './palette';

// How each site's buildings look. Purely presentational: the floor plan (racks,
// docks, corridor) is shared, but each warehouse gets its own architecture.

export type RoofKind = 'gable' | 'barrel' | 'sawtooth';
export type Extra = 'containers' | 'outdoorRack' | 'office' | 'waterTower' | 'silos' | 'smallOffice';

export interface BuildingStyle {
  roof: RoofKind;
  roofColor: string;
  /** Lighter stripe colour painted on the roof cladding. */
  roofRib: string;
  trim: string;
  wall: string;
  wallRib: string;
  wallHeight: number;
  extras: Extra[];
  /** Which subset of the decorative trees to plant (keeps sites from looking cloned). */
  treeVariant: number;
}

const STYLES: Record<string, BuildingStyle> = {
  JKT: {
    roof: 'gable',
    roofColor: '#3d72f2',
    roofRib: '#c9d8ff',
    trim: BRAND.trim,
    wall: BRAND.wall,
    wallRib: '#dfe5f3',
    wallHeight: 7,
    extras: ['containers', 'outdoorRack'],
    treeVariant: 0,
  },
  SBY: {
    roof: 'barrel',
    roofColor: '#14a38b',
    roofRib: '#bff0e4',
    trim: '#0f766e',
    wall: '#f4f2ed',
    wallRib: '#e4e0d6',
    wallHeight: 8,
    extras: ['office', 'waterTower'],
    treeVariant: 1,
  },
  KNO: {
    roof: 'sawtooth',
    roofColor: '#e0703f',
    roofRib: '#ffd9c4',
    trim: '#9a3412',
    wall: '#fbf3e6',
    wallRib: '#efe2cc',
    wallHeight: 6,
    extras: ['silos', 'smallOffice'],
    treeVariant: 2,
  },
};

export function styleForSite(code: string): BuildingStyle {
  return STYLES[code] ?? STYLES.JKT;
}

/** Style of the site an entity belongs to. */
export function useSiteStyle(siteId: string): BuildingStyle {
  const code = useWarehouse((s) => s.sites.find((x) => x.id === siteId)?.code ?? '');
  return styleForSite(code);
}
