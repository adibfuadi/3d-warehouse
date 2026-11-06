import { Line } from '@react-three/drei';
import { useWarehouse } from '../store/useWarehouse';

/** Shows the remaining route of the selected forklift, RTS waypoint style. */
export function SelectedPath({ siteId }: { siteId: string }) {
  const forklift = useWarehouse((s) =>
    s.selection?.kind === 'forklift' ? s.forklifts.find((f) => f.id === s.selection!.id && f.siteId === siteId) : undefined,
  );
  if (!forklift || forklift.path.length === 0) return null;

  const points = [forklift.position, ...forklift.path].map(([x, z]) => [x, 0.08, z] as [number, number, number]);
  const end = points[points.length - 1];

  return (
    <group raycast={() => null}>
      <Line points={points} color="#2f62e6" lineWidth={2.5} dashed dashSize={0.6} gapSize={0.4} transparent opacity={0.9} />
      <mesh position={end} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.7, 24]} />
        <meshBasicMaterial color="#2f62e6" transparent opacity={0.85} />
      </mesh>
    </group>
  );
}
