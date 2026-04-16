import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const NOTE_SOLFEGE: Record<string, string> = {
  C: "Do",
  D: "Re",
  E: "Mi",
  F: "Fa",
  G: "Sol",
  A: "La",
  B: "Si",
};

export function getNoteLabel(noteStr: string, useSolfège: boolean): string {
  const octMatch = noteStr.match(/\d+$/);
  const oct = octMatch ? parseInt(octMatch[0], 10) : 4;
  const base = noteStr.replace(/\d/g, '');
  const letter = base.charAt(0) as keyof typeof NOTE_SOLFEGE;
  const acc = base.slice(1);
  if (useSolfège && letter && NOTE_SOLFEGE[letter]) {
    let s = NOTE_SOLFEGE[letter];
    if (acc === '#' || acc.startsWith('#')) s += '♯';
    if (acc === 'b' || acc.startsWith('b')) s += '♭';
    if (oct >= 5) s += '↑';
    return s;
  }
  return base || noteStr;
}

/** Lihtne režiim: ainult Do–Sol (+ Do↑), algajatele */
const SIMPLE_NOTES = new Set(["C4", "D4", "E4", "F4", "G4", "C5"]);

export function usesOnlySimpleNotes(notes: { note: string }[]): boolean {
  const realNotes = notes.filter((n) => n.note !== "PAUSE");
  return realNotes.length > 0 && realNotes.every((n) => SIMPLE_NOTES.has(n.note));
}
