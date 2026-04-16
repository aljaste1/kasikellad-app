import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Song, isPause } from '@/lib/songs';
import { preloadBellNotesForSong } from '@/lib/audio';
import { loadVideo } from '@/lib/videoStore';
import { PlaybackController, type PlaybackState } from '@/lib/playbackController';
import { PlaybackLine } from '@/components/PlaybackLine';
import type { OctaveShapeMode } from '@/lib/playbackLineModel';
import {
  buildPlaybackRows,
  playbackRowIndexFromNoteIndex,
  playbackRowIndexForTime,
} from '@/lib/playbackLineModel';
import { loadOctaveShapeMode, saveOctaveShapeMode } from '@/lib/octaveShapePreference';
import HandbellSet from './HandbellSet';
import { Button } from '@/components/ui/button';
import { Play, Pause, Square, Music2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const SOLFEGE_KEY = 'kasikellad-use-solfège';

function loadSolfègePreference(): boolean {
  try {
    return localStorage.getItem(SOLFEGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface SongPlayerProps {
  song: Song;
  onBack: () => void;
}

const TEMPO_OPTIONS = [0.5, 0.75, 1, 1.25] as const;
/** Pikema rea ülemise osa min-kõrgus (px); translateY animatsioon kasutab sama väärtust */
const SLOT_MIN_PX = 200;

const SongPlayer: React.FC<SongPlayerProps> = ({ song, onBack }) => {
  const [playbackState, setPlaybackState] = useState<PlaybackState>('stopped');
  const [currentTime, setCurrentTime] = useState(0);
  const [highlightedNote, setHighlightedNote] = useState<string | null>(null);
  const [activeNoteIndex, setActiveNoteIndex] = useState<number>(-1);
  const [tempo, setTempo] = useState(1);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoFileDurationSec, setVideoFileDurationSec] = useState(0);
  const [useSolfège, setUseSolfège] = useState(loadSolfègePreference);
  const [octaveShapeMode, setOctaveShapeMode] = useState<OctaveShapeMode>(loadOctaveShapeMode);

  /**
   * Loogiline rida, kus playback parasjagu on (Otsus: aktiivse noodi indeks / muidu aeg).
   * nextLineIndex = currentLineIndex + 1 kui järgmine rida eksisteerib — eelvaates näidatakse enne
   * kui activeNoteIndex jõuab selle rea nootidele.
   */
  const rows = useMemo(() => buildPlaybackRows(song.notes), [song.notes]);
  const currentLineIndex = useMemo(() => {
    if (!rows.length) return 0;
    if (activeNoteIndex >= 0) {
      return playbackRowIndexFromNoteIndex(activeNoteIndex, rows.length);
    }
    return playbackRowIndexForTime(song.notes, currentTime);
  }, [rows.length, activeNoteIndex, song.notes, currentTime]);
  const nextLineIndex =
    rows.length > 0 && currentLineIndex + 1 < rows.length ? currentLineIndex + 1 : null;

  /**
   * Visuaalne „aken“: ülemine slot (viewTopRow) + alumine eelvaade (viewBottomRow).
   * Järjestikulisel reavahetusel (currentLineIndex suureneb ühe võrra) nihutame translateY,
   * et alumine eelvaade liiguks üles aktiivseks; seejärel uuendame slot-indeksid (onStripTransitionEnd).
   */
  const [viewTopRow, setViewTopRow] = useState(0);
  const [viewBottomRow, setViewBottomRow] = useState<number | null>(null);
  const [stripTranslateY, setStripTranslateY] = useState(0);
  const animatingRef = useRef(false);
  const lineIndexRef = useRef(currentLineIndex);
  lineIndexRef.current = currentLineIndex;

  const playbackRef = useRef<PlaybackController | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoUrlRef = useRef<string | null>(null);
  const songRef = useRef(song);
  const tempoRef = useRef(tempo);
  songRef.current = song;
  tempoRef.current = tempo;

  if (!playbackRef.current) {
    playbackRef.current = new PlaybackController();
  }

  const noteEnd =
    song.notes.length === 0
      ? 0
      : Math.max(...song.notes.map(n => n.time + n.duration));
  const noteBasedDuration = noteEnd + 1;
  const songDuration =
    videoUrl && videoFileDurationSec > 0
      ? Math.max(noteBasedDuration, videoFileDurationSec)
      : noteBasedDuration;

  const bellHighlight =
    videoUrl &&
    activeNoteIndex >= 0 &&
    song.notes[activeNoteIndex] &&
    !isPause(song.notes[activeNoteIndex])
      ? song.notes[activeNoteIndex].note
      : highlightedNote;

  /** Uus laul / sisu: nulli „aken“ ja animatsiooni olek (hädaseiskamine, üks rida jne). */
  const songContentKey = useMemo(
    () => JSON.stringify({ id: song.id, notes: song.notes, hv: song.hasVideo }),
    [song.id, song.notes, song.hasVideo]
  );

  useEffect(() => {
    const rc = rows.length;
    setViewTopRow(0);
    setViewBottomRow(rc > 1 ? 1 : null);
    setStripTranslateY(0);
    animatingRef.current = false;
  }, [songContentKey, rows.length]);

  useEffect(() => {
    if (!rows.length) return;

    const cli = currentLineIndex;
    const nxt = nextLineIndex;

    const sequentialAdvance =
      viewBottomRow !== null && cli === viewTopRow + 1 && viewBottomRow === cli;

    if (!sequentialAdvance || rows.length <= 1) {
      if (viewTopRow !== cli || viewBottomRow !== nxt) {
        setViewTopRow(cli);
        setViewBottomRow(nxt);
      }
      setStripTranslateY(0);
      animatingRef.current = false;
      return;
    }

    if (animatingRef.current) return;
    animatingRef.current = true;
    setStripTranslateY(-SLOT_MIN_PX);
  }, [currentLineIndex, nextLineIndex, rows.length, viewTopRow, viewBottomRow]);

  const onStripTransitionEnd = useCallback(
    (e: React.TransitionEvent<HTMLDivElement>) => {
      if (e.propertyName !== 'transform') return;
      if (stripTranslateY === 0) return;
      animatingRef.current = false;
      const cli = lineIndexRef.current;
      setStripTranslateY(0);
      setViewTopRow(cli);
      setViewBottomRow(cli + 1 < rows.length ? cli + 1 : null);
    },
    [stripTranslateY]
  );

  useEffect(() => {
    if (!song.hasVideo) {
      setVideoUrl(null);
      setVideoFileDurationSec(0);
      return;
    }
    loadVideo(song.id).then(url => {
      if (url) {
        videoUrlRef.current = url;
        setVideoUrl(url);
      }
    });
    return () => {
      if (videoUrlRef.current) {
        URL.revokeObjectURL(videoUrlRef.current);
        videoUrlRef.current = null;
      }
    };
  }, [song.id, song.hasVideo]);

  useEffect(() => {
    setVideoFileDurationSec(0);
  }, [videoUrl]);

  const getVideoTime = useCallback((): number | null => {
    const v = videoRef.current;
    const s = songRef.current;
    if (!s.hasVideo || !videoUrlRef.current || !v || !Number.isFinite(v.currentTime)) {
      return null;
    }
    return v.currentTime;
  }, []);

  useEffect(() => {
    const p = playbackRef.current;
    if (!p) return;

    p.init(song, {
      songDuration,
      tempo: tempoRef.current,
      getVideoTime,
      videoOnlyPlayback: Boolean(song.hasVideo || videoUrl),
    });

    setCurrentTime(0);
    setActiveNoteIndex(-1);
    setPlaybackState('stopped');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- songDuration teadlikult väljas
  }, [songContentKey, videoUrl, getVideoTime]);

  useEffect(() => {
    playbackRef.current?.updateOptions({
      songDuration,
      getVideoTime,
      videoOnlyPlayback: Boolean(song.hasVideo || videoUrl),
    });
  }, [songDuration, song.hasVideo, videoUrl, getVideoTime]);

  useEffect(() => {
    playbackRef.current?.setTempo(tempo);
  }, [tempo]);

  useEffect(() => {
    const p = playbackRef.current;
    if (!p) return;

    p.onTick(payload => {
      setCurrentTime(payload.time);
      setActiveNoteIndex(payload.activeNoteIndex);
      setPlaybackState(payload.state);

      const s = songRef.current;
      const videoOnlyPlayback = Boolean(s.hasVideo || videoUrlRef.current);
      for (const i of payload.startedNoteIndices) {
        const n = s.notes[i];
        if (!n || isPause(n) || videoOnlyPlayback) continue;
        setHighlightedNote(n.note);
        setTimeout(() => setHighlightedNote(null), 300);
      }
    });

    return () => {
      p.onTick(() => {});
    };
  }, []);

  useEffect(() => {
    return () => {
      playbackRef.current?.dispose();
      playbackRef.current = null;
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playbackState === 'playing') {
      video.playbackRate = tempo;
      video.currentTime = currentTime;
      video.play().catch(() => {});
    } else {
      video.pause();
      video.currentTime = currentTime;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playbackState, tempo]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || playbackState === 'playing') return;
    video.currentTime = currentTime;
  }, [currentTime, playbackState]);

  const handlePlay = useCallback(async () => {
    const p = playbackRef.current;
    if (!p || songRef.current.notes.length === 0) return;

    await preloadBellNotesForSong(songRef.current.notes);

    const startPlayback = () => {
      p.play();
      setPlaybackState('playing');
    };

    const playVideoIfNeeded = async () => {
      const s = songRef.current;
      const v = videoRef.current;
      if (!s.hasVideo || !videoUrlRef.current || !v) return;
      v.playbackRate = tempoRef.current;
      v.currentTime = p.getCurrentTime();
      try {
        await v.play();
      } catch {
        /* autoplay / brauser */
      }
    };

    if (currentTime >= songDuration) {
      p.stop();
      setPlaybackState('stopped');
      setCurrentTime(0);
      setActiveNoteIndex(-1);
      setHighlightedNote(null);
      if (videoRef.current) {
        videoRef.current.currentTime = 0;
        videoRef.current.pause();
      }
      queueMicrotask(() => {
        void (async () => {
          await preloadBellNotesForSong(songRef.current.notes);
          await playVideoIfNeeded();
          startPlayback();
        })();
      });
    } else {
      await playVideoIfNeeded();
      startPlayback();
    }
  }, [currentTime, songDuration]);

  const handlePause = useCallback(() => {
    playbackRef.current?.pause();
    setPlaybackState('paused');
  }, []);

  const handleStop = useCallback(() => {
    playbackRef.current?.stop();
    setPlaybackState('stopped');
    setCurrentTime(0);
    setHighlightedNote(null);
    setActiveNoteIndex(-1);
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.pause();
    }
  }, []);

  /** Ühtne käitumine SongEditoriga: vahekaardi/akna peitmisel paus (vähendab video/RAF desünki). */
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return;
      const p = playbackRef.current;
      if (p?.getState() !== 'playing') return;
      p.pause();
      setPlaybackState('paused');
      if (videoRef.current) videoRef.current.pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const handleNavigateBack = useCallback(() => {
    handleStop();
    onBack();
  }, [handleStop, onBack]);

  const canPlay =
    song.notes.length > 0 && playbackState !== 'playing' && playbackState !== 'idle';
  const canPause = playbackState === 'playing';
  const canStop =
    playbackState === 'playing' ||
    playbackState === 'paused' ||
    (playbackState === 'stopped' && currentTime > 0.02);

  const playback = playbackRef.current;
  const noteStarted = (i: number) => playback?.hasNoteStarted(i) ?? false;

  const topRowData = rows[viewTopRow];
  const bottomRowData =
    viewBottomRow !== null && rows[viewBottomRow] ? rows[viewBottomRow] : null;

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden relative">
      {videoUrl && (
        <video
          ref={videoRef}
          src={videoUrl}
          className="absolute inset-0 w-full h-full object-cover z-0"
          loop
          playsInline
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setVideoFileDurationSec(d);
          }}
        />
      )}
      {videoUrl && <div className="absolute inset-0 bg-background/20 z-0 pointer-events-none" />}

      <div
        className={cn(
          'flex items-center justify-between px-4 py-3 border-b relative z-10',
          videoUrl ? 'bg-card/80 backdrop-blur-sm' : 'bg-card'
        )}
      >
        <Button variant="ghost" onClick={handleNavigateBack} className="text-muted-foreground">
          ← Tagasi
        </Button>
        <div className="text-center">
          <h2 className="text-lg font-display font-bold">{song.title}</h2>
          {videoUrl && (
            <p className="text-[11px] text-muted-foreground mt-0.5 max-w-xs mx-auto">
              Video režiim: heli tuleb videolt; noodid kuvatakse peal (sünteeskell vaikib)
            </p>
          )}
          <div className="flex items-center justify-center gap-2 mt-1 flex-wrap">
            <button
              onClick={() => {
                setUseSolfège((v) => {
                  const next = !v;
                  localStorage.setItem(SOLFEGE_KEY, String(next));
                  return next;
                });
              }}
              className={cn(
                'flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium transition-colors',
                useSolfège ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'
              )}
              title={useSolfège ? 'Do/Re/Mi' : 'C/D/E'}
            >
              <Music2 className="h-3 w-3" />
              {useSolfège ? 'Do Re Mi' : 'C D E'}
            </button>
            {TEMPO_OPTIONS.map((t) => (
              <button
                key={t}
                onClick={() => setTempo(t)}
                className={cn(
                  'px-2 py-0.5 rounded text-xs font-medium transition-colors',
                  tempo === t
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-accent'
                )}
              >
                {t}x
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setOctaveShapeMode((m) => {
                  const next = m === 'off' ? 'shape' : 'off';
                  saveOctaveShapeMode(next);
                  return next;
                });
              }}
              className={cn(
                'px-2 py-0.5 rounded text-xs font-medium transition-colors border border-transparent',
                octaveShapeMode === 'shape'
                  ? 'bg-primary/90 text-primary-foreground border-primary'
                  : 'bg-muted text-muted-foreground hover:bg-accent border-border'
              )}
              title="Madal oktav ristkülik, keskmine (4) ovaal, kõrge (5+) kolmnurk"
            >
              Oktavi kujud
            </button>
          </div>
        </div>
        <div className="flex gap-2 items-center">
          <Button
            type="button"
            variant="default"
            size="icon"
            onClick={handlePlay}
            disabled={!canPlay}
            title="Esita"
            aria-label="Esita"
          >
            <Play className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={handlePause}
            disabled={!canPause}
            title="Paus"
            aria-label="Paus"
          >
            <Pause className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleStop}
            disabled={!canStop}
            title="Stopp (algusesse)"
            aria-label="Stopp"
          >
            <Square className="h-4 w-4 fill-current" />
          </Button>
        </div>
      </div>

      <div
        className={cn(
          'flex-1 flex flex-col items-center justify-center overflow-x-hidden overflow-y-auto scrollbar-hide relative z-10 min-h-0 px-2',
          !videoUrl && 'bg-background'
        )}
      >
        <div className="w-full max-w-4xl flex flex-col gap-2 py-4 sm:py-6">
          <p className="text-[11px] text-muted-foreground text-center px-2">
            Rida {currentLineIndex + 1}
            {nextLineIndex !== null ? ` · eelvaade: ${nextLineIndex + 1}` : ''}
            {octaveShapeMode === 'shape' && (
              <span className="block mt-1 opacity-90">
                ■ oktav ≤3 · ● oktav 4 · ▲ oktav ≥5
              </span>
            )}
          </p>
          {topRowData && (
            <div
              className="relative overflow-hidden rounded-2xl mx-auto w-full"
              style={{
                minHeight:
                  bottomRowData != null ? Math.round(SLOT_MIN_PX * 1.5) : SLOT_MIN_PX,
              }}
            >
              <div
                className="flex flex-col gap-3 will-change-transform"
                style={{
                  transform: `translateY(${stripTranslateY}px)`,
                  transition:
                    stripTranslateY !== 0 ? 'transform 0.38s cubic-bezier(0.32, 0.72, 0, 1)' : 'none',
                }}
                onTransitionEnd={onStripTransitionEnd}
              >
                <div className="min-h-[200px] flex flex-col justify-center">
                  <PlaybackLine
                    row={topRowData}
                    activeNoteIndex={activeNoteIndex}
                    hasNoteStarted={noteStarted}
                    useSolfège={useSolfège}
                    variant="active"
                    showPlayheadMarker
                    octaveShapeMode={octaveShapeMode}
                  />
                </div>
                {bottomRowData != null ? (
                  <div className="min-h-[200px] flex flex-col justify-center opacity-95">
                    <PlaybackLine
                      row={bottomRowData}
                      activeNoteIndex={activeNoteIndex}
                      hasNoteStarted={noteStarted}
                      useSolfège={useSolfège}
                      variant="preview"
                      octaveShapeMode={octaveShapeMode}
                    />
                  </div>
                ) : (
                  <div className="min-h-0" aria-hidden />
                )}
              </div>
            </div>
          )}
        </div>

        <div className="w-full max-w-md px-4 pb-3 flex-shrink-0">
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-100"
              style={{ width: `${Math.min((currentTime / songDuration) * 100, 100)}%` }}
            />
          </div>
        </div>
      </div>

      <div
        className={cn(
          'border-t px-2 relative z-10',
          videoUrl ? 'bg-card/80 backdrop-blur-sm' : 'bg-card'
        )}
      >
        <HandbellSet highlightedNote={bellHighlight} useSolfège={useSolfège} silent={song.hasVideo} />
      </div>
    </div>
  );
};

export default SongPlayer;
