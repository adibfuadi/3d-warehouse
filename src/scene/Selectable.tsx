import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useRef, useState, type ReactNode } from 'react';
import type { Mesh } from 'three';
import type { EntityKind } from '../data/types';
import { useWarehouse } from '../store/useWarehouse';

interface Props {
  kind: EntityKind;
  id: string;
  label: string;
  /** Muted second part of the chip, e.g. current status. */
  sublabel?: string;
  ringRadius: number;
  labelHeight: number;
  children: ReactNode;
}

/** Wraps any scene object: click to select, hover to highlight, RTS-style ring. */
export function Selectable({ kind, id, label, sublabel, ringRadius, labelHeight, children }: Props) {
  const selected = useWarehouse((s) => s.selection?.kind === kind && s.selection.id === id);
  const select = useWarehouse((s) => s.select);
  const [hovered, setHovered] = useState(false);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    select({ kind, id });
  };
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    document.body.style.cursor = 'pointer';
  };
  const onOut = () => {
    setHovered(false);
    document.body.style.cursor = 'auto';
  };

  return (
    <group onClick={onClick} onPointerOver={onOver} onPointerOut={onOut}>
      {children}
      {(selected || hovered) && <SelectionRing radius={ringRadius} active={selected} />}
      {(hovered || selected) && (
        <Html position={[0, labelHeight, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[10, 0]}>
          <div className={`scene-tag ${selected ? 'is-selected' : ''}`}>
            <b>{label}</b>
            {sublabel && <span>{sublabel}</span>}
          </div>
        </Html>
      )}
    </group>
  );
}

function SelectionRing({ radius, active }: { radius: number; active: boolean }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current || !active) return;
    const s = 1 + Math.sin(clock.elapsedTime * 4) * 0.04;
    ref.current.scale.set(s, s, 1);
    ref.current.rotation.z = clock.elapsedTime * 0.6;
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} raycast={() => null}>
      <ringGeometry args={[radius, radius + 0.18, 48, 1, 0, Math.PI * 1.85]} />
      <meshBasicMaterial color={active ? '#2f62e6' : '#64748b'} transparent opacity={active ? 0.95 : 0.55} />
    </mesh>
  );
}
