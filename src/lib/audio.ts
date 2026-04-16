import { PAUSE_NOTE } from '@/lib/songs';

// Audio context singleton for generating bell tones
let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContext) {
    // 'interactive' – lühem sisend→väljund viiteaeg (käsikell „esimene klõps“)
    audioContext = new AudioContext({ latencyHint: 'interactive' });
  }
  return audioContext;
}

/**
 * Kutsi seda esimesel kasutaja puudutusel (nt pointerdown avalehel) –
 * kontekst on siis juba jooksmises, enne kui esimest korda playBellNote kutsub.
 */
export function warmupAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }
}

/** Keskmine A (Hz) – võrdlustoon */
const A4_HZ = 440;

/** Toetatud vormingud: C4, C#4, Db4 (bemoll ja diees samaväärsed). */
export function parseNoteToMidi(note: string): number | null {
  const s = note.trim().replace(/\s/g, '');
  const m = s.match(/^([A-Ga-g])([#b]?)(\d+)$/);
  if (!m) return null;
  const letter = m[1].toUpperCase();
  const acc = m[2].toLowerCase();
  const oct = parseInt(m[3], 10);
  if (!Number.isFinite(oct) || oct < 0 || oct > 10) return null;
  const letterPc: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  let pc = letterPc[letter];
  if (acc === '#') pc += 1;
  if (acc === 'b') pc -= 1;
  pc = ((pc % 12) + 12) % 12;
  return (oct + 1) * 12 + pc;
}

export function midiToFrequency(midi: number): number {
  return A4_HZ * Math.pow(2, (midi - 69) / 12);
}

/** Sagedus toetatud nootide stringile (sh altereeritud ja laiendatud oktavid). */
export function getNoteFrequency(note: string): number | null {
  const midi = parseNoteToMidi(note);
  if (midi == null) return null;
  return midiToFrequency(midi);
}

/** Klaviatuuri / nimekiri terçist listina (nt C3…C6 dieesidega). */
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export function midiToNoteStringSharp(midi: number): string {
  const oct = Math.floor(midi / 12) - 1;
  return SHARP_NAMES[midi % 12] + oct;
}

/** Kodune / laiendatud komplekt: terç C3–C6 (37 klotsi). */
export function buildChromaticRangeMidi(lowMidi: number, highMidi: number): string[] {
  const out: string[] = [];
  for (let m = lowMidi; m <= highMidi; m++) {
    out.push(midiToNoteStringSharp(m));
  }
  return out;
}

export const EXTENDED_HAND_BELL_NOTES = buildChromaticRangeMidi(48, 84);

/**
 * Diatoonilise tähe värviklass (C# jagab C grupiga värvi), et säilitada 7 värvi skeem.
 */
export function noteToColorNote(noteStr: string): NoteName {
  const midi = parseNoteToMidi(noteStr);
  if (midi == null) return 'C';
  const pc = midi % 12;
  const map: NoteName[] = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];
  return map[pc];
}

/**
 * Kella heli seadistused – muuda väärtusi realistlikuma või teistsuguse kõla saavutamiseks.
 * Osahelid: sageduse kordajad (1 = põhisagedus) + amplituud (0–1) + kestuse kordaja (kui kiiresti sumbub)
 */
export const BELL_CONFIG = {
  /** Üldine helitugevus (0–1) */
  masterGain: 0.4,

  /** Löögi kiirus – mida väiksem, seda teravam löök (sekundit) */
  attackTime: 0.01,

  /** Esialgne tipppeaksus enne langevust (0–1) – väiksem vähendab klimpi / peksmist */
  initialPeak: 1,

  /**
   * Põhiosahelid: [sageduse kordaja f0 suhtes, amplituud, kestuse kordaja].
   * Ühine sumbumiskordaja (nt kõik 1.0) hoiab kõla stabiilsema – eri osahelid ei sumbu eri kiirusega,
   * siis ei „moondu“ helisemise ajal nii tugevasti (vähem spektri nihkumist ja ebaharmoonilist peksmist).
   * Vanem, rikkalikum kell: lisa tagasi ebakõlalisi kordajaid (nt 2.76, 5.4) ja erinevaid decay’sid.
   */
  partials: [
    [1.0, 1.0, 1.0],
    [2.0, 0.22, 1.0],
    [3.0, 0.07, 1.0],
    [4.0, 0.035, 1.0],
  ] as [number, number, number][],

  /** Lowpass filter sagedus (Hz) – madalam = pehmem */
  lowpassFreq: 6000,

  /** Highpass filter (Hz) – väldib bassi pomisemist */
  highpassFreq: 70,
};

export type NoteName = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

export const NOTE_COLORS: Record<NoteName, string> = {
  C: 'var(--bell-c)',
  D: 'var(--bell-d)',
  E: 'var(--bell-e)',
  F: 'var(--bell-f)',
  G: 'var(--bell-g)',
  A: 'var(--bell-a)',
  B: 'var(--bell-b)',
};

export const NOTE_COLOR_CLASSES: Record<NoteName, string> = {
  C: 'bg-bell-c',
  D: 'bg-bell-d',
  E: 'bg-bell-e',
  F: 'bg-bell-f',
  G: 'bg-bell-g',
  A: 'bg-bell-a',
  B: 'bg-bell-b',
};

type BellScheduleOpts = {
  // prime: eellaadimine – sama sõlmede tee mis päris helin, kuuldamatu (esimese päris play() latents väiksem).
  prime?: boolean;
  at?: number;
};

function playBellNoteScheduled(
  ctx: AudioContext,
  note: string,
  duration: number,
  opts?: BellScheduleOpts
): void {
  const freq = getNoteFrequency(note);
  if (freq == null) return;

  const cfg = BELL_CONFIG;
  const prime = opts?.prime === true;
  const t0 = opts?.at ?? ctx.currentTime;
  // Prime-režiim peaaegu vaikne, et graafik ehitataks ilma kuuldava topelt-helita.
  const gainScale = prime ? 1e-5 : 1;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.setValueAtTime(cfg.lowpassFreq, t0);

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(cfg.highpassFreq, t0);

  const mainGain = ctx.createGain();
  mainGain.gain.setValueAtTime(cfg.masterGain * gainScale, t0);

  lowpass.connect(highpass);
  highpass.connect(mainGain);
  mainGain.connect(ctx.destination);

  for (const [ratio, ampl, decayRatio] of cfg.partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * ratio, t0);

    const decayDuration = prime ? Math.min(0.02, Math.max(0.008, duration * decayRatio * 0.25)) : duration * decayRatio;
    const peakTime = t0 + cfg.attackTime;

    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(cfg.initialPeak * ampl * gainScale, peakTime);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + decayDuration);

    osc.connect(gain);
    gain.connect(lowpass);
    osc.start(t0);
    osc.stop(t0 + Math.max(decayDuration, prime ? 0.03 : 0.1));
  }
}

// playbackController.init / esita — käivitab contexti ja vaiksed „prime“-helid iga laulus olemasoleva noodi jaoks,
// et esimene päris playBellNote ei jääks graafiku/resume järjekorda taha (vähendab visuaalse tempo nihe riski).
// Promise: enne esimest play() oota lõpuni (nt SongPlayer.handlePlay), muidu esimesed noodid võivad „kinni joosta“.
export function preloadBellNotesForSong(notes: readonly { note: string }[]): Promise<void> {
  warmupAudioContext();
  const ctx = getAudioContext();
  const seen = new Set<string>();
  const uniq: string[] = [];
  for (const n of notes) {
    if (n.note === PAUSE_NOTE || seen.has(n.note) || getNoteFrequency(n.note) == null) continue;
    seen.add(n.note);
    uniq.push(n.note);
  }
  if (uniq.length === 0) return Promise.resolve();

  const scheduleAll = () => {
    let t = ctx.currentTime;
    for (const note of uniq) {
      playBellNotePrimeAt(ctx, note, t);
      t += 0.004;
    }
  };

  if (ctx.state === 'suspended') {
    return ctx.resume().then(scheduleAll);
  }
  scheduleAll();
  return Promise.resolve();
}

function playBellNotePrimeAt(ctx: AudioContext, note: string, at: number): void {
  playBellNoteScheduled(ctx, note, 0.06, { prime: true, at });
}

export function playBellNote(note: string, duration = 1.5) {
  const ctx = getAudioContext();
  const schedule = () => playBellNoteScheduled(ctx, note, duration, undefined);
  // Esimesel korral võib resume olla async — preloadBellNotesForSong ehitab graafiku varem ette.
  if (ctx.state === 'suspended') {
    void ctx.resume().then(schedule);
  } else {
    schedule();
  }
}
