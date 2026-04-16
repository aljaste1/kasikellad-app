export interface SongNote {
  note: string; // e.g. "C4", "E4", või "PAUSE"
  time: number; // seconds from start
  duration: number; // seconds
}

export const PAUSE_NOTE = "PAUSE";

export function isPause(n: SongNote): boolean {
  return n.note === PAUSE_NOTE;
}

export interface Song {
  id: string;
  title: string;
  description: string;
  difficulty: 'lihtne' | 'keskmine' | 'raske';
  bpm: number;
  notes: SongNote[];
  hasVideo?: boolean;
  tags?: string[];
}

export const SONGS: Song[] = [];
