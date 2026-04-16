import { SongNote } from '@/lib/songs';
import { parseNoteToMidi } from '@/lib/audio';

/** Sama „loogiline“ rida nii SongPlayer-is kui SongEditor grupeerimisel (24 nooti rea kohta). */
export const NOTES_PER_ROW = 24;
/** Visuaalne murdmine pikale reale (kahes alamreas kuni 12 klotsi). */
export const NOTES_PER_VISUAL_ROW = 12;

export type PlaybackLineRow = { notes: SongNote[]; startIndex: number };

/**
 * Oktavi „kujunduskeel“ (õpetaja PP-stiilis): madal oktav ristkülik, keskmine ovaal, kõrge kolmnurk.
 * `off` = kõik klotsid nagu varem (ainult kestuse järgi ovaal).
 */
export type OctaveShapeMode = 'off' | 'shape';

export type NoteOctaveShape = 'oval' | 'rect' | 'tri';

/** Oktavi number (nt C4 → 4) või null. */
export function noteToOctaveNumber(noteStr: string): number | null {
  const midi = parseNoteToMidi(noteStr);
  if (midi == null) return null;
  return Math.floor(midi / 12) - 1;
}

export function noteToOctaveShape(noteStr: string, mode: OctaveShapeMode): NoteOctaveShape {
  if (mode === 'off') return 'oval';
  const oct = noteToOctaveNumber(noteStr);
  if (oct == null) return 'oval';
  if (oct <= 3) return 'rect';
  if (oct >= 5) return 'tri';
  return 'oval';
}

/** Jaga laulu noodid esitus-/paralleelridadeks (indeksid säilivad startIndex kaudu). */
export function buildPlaybackRows(notes: SongNote[]): PlaybackLineRow[] {
  const rows: PlaybackLineRow[] = [];
  for (let i = 0; i < notes.length; i += NOTES_PER_ROW) {
    rows.push({ notes: notes.slice(i, i + NOTES_PER_ROW), startIndex: i });
  }
  return rows;
}

/** Üks loogiline rida → kuni kaks visuaalset alamrida (12 nooti laiusega). */
export function splitVisualSubrows(rowNotes: SongNote[]): SongNote[][] {
  const sub: SongNote[][] = [];
  for (let i = 0; i < rowNotes.length; i += NOTES_PER_VISUAL_ROW) {
    sub.push(rowNotes.slice(i, i + NOTES_PER_VISUAL_ROW));
  }
  return sub;
}

/** Aktiivse noodi järgi loogiline rea-indeks (läbimõõt: 0 … rowCount-1). */
export function playbackRowIndexFromNoteIndex(noteIndex: number, rowCount: number): number {
  if (noteIndex < 0 || rowCount <= 0) return 0;
  return Math.min(Math.floor(noteIndex / NOTES_PER_ROW), Math.max(0, rowCount - 1));
}

/**
 * Kestuse järgi kloti mõõt: lühike noot → kitsam (kõrgem ovaal), pikk → laiem (lapik ovaal).
 * Kasutab ainult olemasolevat `duration`; andmestruktuur muutmata (vt õpetaja tagasiside järje kohta).
 */
export function noteSlotDimensionsFromDuration(
  durationSec: number,
  opts?: { baseHeightPx?: number }
): { width: number; height: number } {
  const baseH = opts?.baseHeightPx ?? 46;
  const d = Math.min(Math.max(durationSec, 0.12), 2.25);
  const t = (d - 0.12) / (2.25 - 0.12);
  const aspect = 0.68 + t * 0.8;
  const rawW = Math.round(baseH * aspect);
  const width = Math.max(rawW, 32);
  const height = baseH;
  return { width, height };
}

/** Aja järgi: viimane alanud noot määrab rea (paus aktiivsuseta üleminekutega). */
export function playbackRowIndexForTime(notes: SongNote[], t: number): number {
  if (!notes.length) return 0;
  const rowCount = Math.ceil(notes.length / NOTES_PER_ROW);
  let bestIdx = -1;
  for (let i = 0; i < notes.length; i++) {
    if (t >= notes[i].time) bestIdx = i;
  }
  if (bestIdx < 0) return 0;
  return Math.min(Math.floor(bestIdx / NOTES_PER_ROW), Math.max(0, rowCount - 1));
}

export interface PlaybackLineProps {
  row: PlaybackLineRow;
  activeNoteIndex: number;
  hasNoteStarted: (globalIndex: number) => boolean;
  useSolfège: boolean;
  /** active = mängitav rida (kõrgem); preview = alumine eelvaade */
  variant: 'active' | 'preview';
  /** Ainult aktiivsel real: õhuke järje-/esitusmarker üleval */
  showPlayheadMarker?: boolean;
  /** Oktavi kuju (ristkülik / ovaal / kolmnurk); vaikimisi väljas */
  octaveShapeMode?: OctaveShapeMode;
}
