import { House, Layers, Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import { useCameraCommands } from '../scene/CameraRig';
import { useWarehouse } from '../store/useWarehouse';

/** Vertical camera toolbar: zoom, rotate, reset, and the building interior toggle. */
export function ViewControls() {
  const send = useCameraCommands((s) => s.send);
  const interiorOpen = useWarehouse((s) => s.interiorOpen);
  const setInteriorOpen = useWarehouse((s) => s.setInteriorOpen);
  const hasInspector = useWarehouse((s) => s.selection != null);

  return (
    <div className={`view-controls ${hasInspector ? 'beside-inspector' : ''}`} role="toolbar" aria-label="Camera">
      <div className="view-group">
        <button onClick={() => send('zoomIn')} title="Zoom in" aria-label="Zoom in">
          <Plus size={16} />
        </button>
        <button onClick={() => send('zoomOut')} title="Zoom out" aria-label="Zoom out">
          <Minus size={16} />
        </button>
      </div>
      <div className="view-group">
        <button onClick={() => send('rotateLeft')} title="Rotate left" aria-label="Rotate left">
          <RotateCcw size={15} />
        </button>
        <button onClick={() => send('rotateRight')} title="Rotate right" aria-label="Rotate right">
          <RotateCw size={15} />
        </button>
        <button onClick={() => send('home')} title="Reset view" aria-label="Reset view">
          <House size={15} />
        </button>
      </div>
      <div className="view-group">
        <button
          className={interiorOpen ? 'is-on' : ''}
          onClick={() => setInteriorOpen(!interiorOpen)}
          aria-pressed={interiorOpen}
          title="Show inside the building (also opens when you zoom in or select a bin/forklift)"
          aria-label="Toggle interior"
        >
          <Layers size={15} />
        </button>
      </div>
    </div>
  );
}
