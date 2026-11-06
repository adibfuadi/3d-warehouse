import { Html, MapControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';
import { BUILDING } from '../data/layout';
import { ON_TIME_TARGET } from '../data/rules';
import type { Site } from '../data/types';
import { activeOnly, useWarehouse } from '../store/useWarehouse';
import { Building } from './Building';
import { CAMERA_HOME, CAMERA_ZOOM_LIMITS, CameraRig } from './CameraRig';
import { City } from './City';
import { Dock } from './Dock';
import { Forklift } from './Forklift';
import { Ground, WorldGround } from './Ground';
import { Rack } from './Rack';
import { SelectedPath } from './SelectedPath';
import { styleForSite } from './siteStyles';
import { Truck } from './Truck';

/** The whole network on one map: every site is drawn at its origin and stays live. */
export function WarehouseScene() {
  const select = useWarehouse((s) => s.select);
  const sites = useWarehouse((s) => s.sites);

  return (
    <Canvas
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={[1, 2]}
      orthographic
      camera={{ position: CAMERA_HOME.position, zoom: CAMERA_HOME.zoom, near: -500, far: 2000 }}
      onPointerMissed={() => select(null)}
    >
      {/* Bright isometric look: soft sky light plus one warm key light */}
      <color attach="background" args={['#e7ecf5']} />
      <hemisphereLight args={['#ffffff', '#d5ddec', 1.9]} />
      <ambientLight intensity={0.35} />
      <Sun />

      <WorldGround origins={sites.map((s) => s.origin)} />
      <City origins={sites.map((s) => s.origin)} />
      {sites.map((site) => (
        <group key={site.id} position={[site.origin[0], 0, site.origin[1]]}>
          <SiteScene site={site} />
        </group>
      ))}

      <CameraRig />
      <MapControls
        makeDefault
        target={CAMERA_HOME.target}
        minZoom={CAMERA_ZOOM_LIMITS.min}
        maxZoom={CAMERA_ZOOM_LIMITS.max}
        maxPolarAngle={Math.PI / 2.6}
        screenSpacePanning={false}
      />
    </Canvas>
  );
}

/** One site in its own local coordinates. */
function SiteScene({ site }: { site: Site }) {
  const siteId = site.id;
  // Subscribe to id lists only; each entity component subscribes to its own record.
  const rackIds = useWarehouse(useShallow((s) => activeOnly(s.inventory, siteId).map((r) => r.id)));
  const dockIds = useWarehouse(useShallow((s) => activeOnly(s.docks, siteId).map((d) => d.id)));
  const truckIds = useWarehouse(useShallow((s) => activeOnly(s.trucks, siteId).map((t) => t.id)));
  const forkliftIds = useWarehouse(useShallow((s) => activeOnly(s.forklifts, siteId).map((f) => f.id)));
  // Floor markings follow this site's layout.
  const rowZs = useWarehouse(
    useShallow((s) => [...new Set(activeOnly(s.inventory, siteId).map((r) => r.position[1]))].sort((a, b) => a - b)),
  );
  const minRackX = useWarehouse((s) => Math.min(...activeOnly(s.inventory, siteId).map((r) => r.position[0])));
  const dockZs = useWarehouse(useShallow((s) => activeOnly(s.docks, siteId).map((d) => d.position[1])));

  return (
    <>
      <Ground rowZs={rowZs} minRackX={minRackX} dockZs={dockZs} style={styleForSite(site.code)} />
      <Building siteId={siteId} dockZs={dockZs} siteCode={site.code} />
      {rackIds.map((id) => (
        <Rack key={id} id={id} />
      ))}
      {dockIds.map((id) => (
        <Dock key={id} id={id} />
      ))}
      {truckIds.map((id) => (
        <Truck key={id} id={id} />
      ))}
      {forkliftIds.map((id) => (
        <Forklift key={id} id={id} />
      ))}
      <SelectedPath siteId={siteId} />
      <SiteLabel site={site} />
    </>
  );
}

/**
 * Floating name tag over other sites' buildings; click to fly there.
 * Always mounted and hidden with CSS for the active site: unmounting drei's <Html>
 * while the active site flips mid-render crashes the canvas (removeChild race).
 */
function SiteLabel({ site }: { site: Site }) {
  const active = useWarehouse((s) => s.activeSiteId === site.id);
  const setActiveSite = useWarehouse((s) => s.setActiveSite);
  const otd = useWarehouse((s) => s.kpis[site.id].onTimeRate);
  const late = useWarehouse((s) => s.kpis[site.id].delayedShipmentIds.length);

  const cx = (BUILDING.minX + BUILDING.maxX) / 2;
  const warn = late > 0 || (otd != null && otd < ON_TIME_TARGET);
  return (
    <Html position={[cx, 16, 0]} center zIndexRange={[4, 0]}>
      <button
        className={`site-tag ${active ? 'is-hidden' : ''}`}
        onClick={() => setActiveSite(site.id)}
        title={`Go to ${site.name}`}
        tabIndex={active ? -1 : 0}
        aria-hidden={active}
      >
        <span className="site-badge">{site.code}</span>
        <span className="site-tag-text">
          <b>{site.name}</b>
          <span className={warn ? 'is-warn' : ''}>
            OTD {otd == null ? '—' : `${Math.round(otd * 100)}%`}
            {late > 0 && ` · ⚠ ${late} late`}
          </span>
        </span>
      </button>
    </Html>
  );
}

/** Key light that travels with the camera target, so shadows stay crisp anywhere on the map. */
function Sun() {
  const light = useRef<THREE.DirectionalLight>(null);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null;
  useFrame(() => {
    const l = light.current;
    if (!l || !controls) return;
    const t = controls.target;
    l.position.set(t.x + 46, 90, t.z + 20);
    l.target.position.copy(t);
    l.target.updateMatrixWorld();
  });
  return (
    <directionalLight
      ref={light}
      castShadow
      intensity={2.1}
      color="#fffaf0"
      shadow-mapSize={[4096, 4096]}
      shadow-camera-left={-110}
      shadow-camera-right={110}
      shadow-camera-top={90}
      shadow-camera-bottom={-90}
      shadow-camera-far={300}
      shadow-bias={-0.0004}
      shadow-normalBias={0.04}
    />
  );
}
