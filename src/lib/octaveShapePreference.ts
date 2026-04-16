import type { OctaveShapeMode } from '@/lib/playbackLineModel';

const KEY = 'kasikellad-octave-shape-visual';

export function loadOctaveShapeMode(): OctaveShapeMode {
  try {
    return localStorage.getItem(KEY) === 'shape' ? 'shape' : 'off';
  } catch {
    return 'off';
  }
}

export function saveOctaveShapeMode(mode: OctaveShapeMode): void {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* ignore */
  }
}
