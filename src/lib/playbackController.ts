import { Song, isPause } from '@/lib/songs';
import { playBellNote, preloadBellNotesForSong } from '@/lib/audio';

export type PlaybackState = 'idle' | 'playing' | 'paused' | 'stopped';

export interface PlaybackTickPayload {
  /** Hetke aeg sekundites (video või virtuaalkell) */
  time: number;
  /** Noot, mis on parasjagu „aktiivne“ (visuaal), −1 kui ühtegi pole */
  activeNoteIndex: number;
  /** Nootide indeksid, mis selles sammus said alguse (nt heli + lühike esiletõstmine) */
  startedNoteIndices: number[];
  state: PlaybackState;
  /** true ainult loomuliku lõpu viimasel tickil (mitte stop()) */
  didReachEnd?: boolean;
}

export interface PlaybackInitOptions {
  songDuration: number;
  tempo?: number;
  /** Video režiim: aeg võetakse elemendist */
  getVideoTime?: () => number | null;
  /** true = sünteeskell vaikib (video / taust) */
  videoOnlyPlayback?: boolean;
}

/**
 * Laulu esituse juhtimine: virtuaalne aeg, video sünk, noodialgused, olek.
 */
export class PlaybackController {
  private state: PlaybackState = 'idle';
  private song: Song | null = null;
  private opts: PlaybackInitOptions | null = null;
  private currentTime = 0;
  private tempo = 1;
  private rafId = 0;
  private lastFrameTs = 0;
  /** Ilma videota: virtuaalaeg = anchorVirtual + (performance.now−anchorWall)/1000×tempo — vältib suurt kaadri dt pärast esimest värvi. */
  private timelineAnchorWall = 0;
  private timelineAnchorVirtual = 0;
  private playedNotes = new Set<number>();
  private tickHandler: ((p: PlaybackTickPayload) => void) | null = null;
  private lastPublishedActive = -1;

  init(song: Song, options: PlaybackInitOptions): void {
    this.cancelRaf();
    this.song = song;
    this.opts = { tempo: 1, ...options };
    this.tempo = this.opts.tempo ?? 1;
    this.currentTime = 0;
    this.playedNotes.clear();
    this.lastPublishedActive = -1;
    this.state = 'stopped';
    // Eellaadimine (soovituslik await enne play() kutsujas, kui AudioContext oli suspended).
    void preloadBellNotesForSong(song.notes);
  }

  /** Uuenda kestust / videorežiimi ilma laulu ja aega nullimata (nt video metadata) */
  updateOptions(partial: Partial<PlaybackInitOptions>): void {
    if (!this.opts) return;
    Object.assign(this.opts, partial);
    if (partial.tempo != null) this.tempo = partial.tempo;
  }

  onTick(handler: (p: PlaybackTickPayload) => void): void {
    this.tickHandler = handler;
  }

  getState(): PlaybackState {
    return this.state;
  }

  getCurrentTime(): number {
    return this.currentTime;
  }

  getTempo(): number {
    return this.tempo;
  }

  setTempo(t: number): void {
    if (this.state === 'playing') {
      this.timelineAnchorVirtual = this.currentTime;
      this.timelineAnchorWall = performance.now();
    }
    this.tempo = t;
    if (this.opts) this.opts.tempo = t;
  }

  /** Kasutusel peatatud olekus (nt video currentTime ühtlustamine) */
  setCurrentTime(t: number): void {
    if (this.state === 'playing') return;
    this.currentTime = Math.max(0, t);
  }

  play(): void {
    if (!this.song || !this.opts) return;
    const duration = this.opts.songDuration;
    if (this.currentTime >= duration) {
      this.seekToStartInternal();
    }
    if (this.state === 'playing') return;
    // Vältib kahte paralleelset requestAnimationFrame tsüklit (topelt-tempo / kaks ajakella).
    this.cancelRaf();
    this.state = 'playing';
    this.timelineAnchorVirtual = this.currentTime;
    this.timelineAnchorWall = performance.now();
    this.lastFrameTs = performance.now();
    this.scheduleTickLoop();
  }

  pause(): void {
    if (this.state !== 'playing') return;
    this.cancelRaf();
    this.state = 'paused';
  }

  stop(): void {
    this.cancelRaf();
    this.seekToStartInternal();
    this.state = 'stopped';
    this.tickHandler?.({
      time: this.currentTime,
      activeNoteIndex: -1,
      startedNoteIndices: [],
      state: this.state,
    });
  }

  /** Kas nooti i on juba „alustatud“ (visuaal: mängitud) */
  hasNoteStarted(index: number): boolean {
    return this.playedNotes.has(index);
  }

  dispose(): void {
    this.cancelRaf();
    this.song = null;
    this.opts = null;
    this.tickHandler = null;
    this.state = 'idle';
  }

  private seekToStartInternal(): void {
    this.currentTime = 0;
    this.playedNotes.clear();
    this.lastPublishedActive = -1;
  }

  private cancelRaf(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private scheduleTickLoop(): void {
    const song = this.song;
    const opts = this.opts;
    if (!song || !opts || this.state !== 'playing') return;

    // Enne uue tsükli kavandamist tühista vana frame (sama põhjus mis play() juures).
    this.cancelRaf();

    let virtualTime = this.currentTime;

    const tick = (now: number) => {
      if (this.state !== 'playing' || !this.song || !this.opts) return;

      const s = this.song;
      const o = this.opts;
      const notes = s.notes;
      const getVt = o.getVideoTime;

      if (s.hasVideo && getVt) {
        const vt = getVt();
        if (vt != null && Number.isFinite(vt)) {
          virtualTime = vt;
          this.lastFrameTs = now;
        }
      } else {
        virtualTime =
          this.timelineAnchorVirtual + ((now - this.timelineAnchorWall) / 1000) * this.tempo;
        this.lastFrameTs = now;
      }

      this.currentTime = virtualTime;

      let currentActive = -1;
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (virtualTime >= n.time && virtualTime < n.time + n.duration) {
          currentActive = i;
        }
      }

      const startedNoteIndices: number[] = [];
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (!this.playedNotes.has(i) && virtualTime >= n.time && virtualTime < n.time + 0.15) {
          this.playedNotes.add(i);
          startedNoteIndices.push(i);
          if (!isPause(n) && !o.videoOnlyPlayback) {
            playBellNote(n.note, n.duration / this.tempo);
          }
        }
      }

      if (currentActive !== this.lastPublishedActive) {
        this.lastPublishedActive = currentActive;
      }

      this.tickHandler?.({
        time: virtualTime,
        activeNoteIndex: currentActive,
        startedNoteIndices,
        state: this.state,
      });

      const end = o.songDuration + 0.5;
      if (virtualTime < end) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.cancelRaf();
        this.state = 'stopped';
        this.lastPublishedActive = -1;
        this.tickHandler?.({
          time: virtualTime,
          activeNoteIndex: -1,
          startedNoteIndices: [],
          state: this.state,
          didReachEnd: true,
        });
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
