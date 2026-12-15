import { RotateCcw, Plus, Minus } from 'lucide-react';
import { Button } from '../ui';

export function ViewerToolbar({ onReset, onZoom, modelReady = true }) {
  return <div className="flex flex-wrap gap-2 border-b p-3" role="group" aria-label="Kawalan kamera">
    <Button variant="ghost" onClick={onReset}><RotateCcw size={16} /> Tetap semula</Button>
    <Button variant="ghost" aria-label="Zum masuk" disabled={!modelReady} onClick={() => onZoom(1)}><Plus size={18} /></Button>
    <Button variant="ghost" aria-label="Zum keluar" disabled={!modelReady} onClick={() => onZoom(-1)}><Minus size={18} /></Button>
  </div>;
}
