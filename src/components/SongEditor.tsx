import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { Song, SongNote, PAUSE_NOTE, isPause } from '@/lib/songs';
import {
  playBellNote,
  NOTE_COLOR_CLASSES,
  preloadBellNotesForSong,
  EXTENDED_HAND_BELL_NOTES,
  noteToColorNote,
} from '@/lib/audio';
import { PlaybackController, type PlaybackState } from '@/lib/playbackController';
import { buildPlaybackRows, noteSlotDimensionsFromDuration } from '@/lib/playbackLineModel';
import { saveVideo, deleteVideo, loadVideo } from '@/lib/videoStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Trash2, Play, Save, ArrowLeft, Video, X, Pause, ChevronUp, ChevronDown, GripVertical, Copy, Square } from 'lucide-react';
import { cn, getNoteLabel } from '@/lib/utils';

const SOLFEGE_KEY = 'kasikellad-use-solfège';

function loadSolfègePreference(): boolean {
  try {
    return localStorage.getItem(SOLFEGE_KEY) === 'true';
  } catch {
    return false;
  }
}
import { toast } from 'sonner';

const DEFAULT_DURATION = 0.5;
const DEFAULT_GAP = 0.1;
const DND_MIME = 'application/x-kasikellad-note-index';
const EDITOR_PREVIEW_SONG_ID = '__editor-preview__';

/** Ühe elemendi lohistamine: uuenda kõiki valitud globaalseid indekseid. */
function remapIndexAfterSingleMove(prevSel: number, fromIndex: number, toIndex: number): number {
  let ins = toIndex;
  if (fromIndex < ins) ins -= 1;
  if (prevSel === fromIndex) return ins;
  if (fromIndex < toIndex) {
    if (prevSel > fromIndex && prevSel <= toIndex) return prevSel - 1;
  } else if (fromIndex > toIndex) {
    if (prevSel >= toIndex && prevSel < fromIndex) return prevSel + 1;
  }
  return prevSel;
}

function selectionIsContiguous(sorted: number[]): boolean {
  if (sorted.length <= 1) return true;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] !== sorted[i - 1] + 1) return false;
  }
  return true;
}

interface SongEditorProps {
  onBack: () => void;
  onSave: (song: Song) => void;
  editSong?: Song | null;
}

const SongEditor: React.FC<SongEditorProps> = ({ onBack, onSave, editSong }) => {
  const [title, setTitle] = useState(editSong?.title || '');
  const [description, setDescription] = useState(editSong?.description || '');
  const [tagsInput, setTagsInput] = useState(editSong?.tags?.join(', ') || '');
  const [difficulty, setDifficulty] = useState<Song['difficulty']>(editSong?.difficulty || 'lihtne');
  const [notes, setNotes] = useState<SongNote[]>(editSong?.notes || []);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  /** Mitme noodi valik (sorteeritud unikaalsed indeksid). Shift = vahemik, Ctrl/Cmd = lisa/eemalda. */
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const selectionAnchorRef = useRef<number | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [hasExistingVideo, setHasExistingVideo] = useState(editSong?.hasVideo || false);
  const [useSolfège] = useState(loadSolfègePreference);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  // Sama PlaybackController API mis SongPlayer — propsid pole vaja laiendada; eelvaade on ainult kohalik olek + ref.
  const previewPlaybackRef = useRef<PlaybackController | null>(null);
  const [previewPlaybackState, setPreviewPlaybackState] = useState<PlaybackState>('stopped');

  if (!previewPlaybackRef.current) {
    previewPlaybackRef.current = new PlaybackController();
  }

  /** Videoga sünkroon: noodi aeg = video hetkeaeg (sekundid) */
  const [useVideoTimeline, setUseVideoTimeline] = useState(false);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [videoHudTime, setVideoHudTime] = useState(0);
  const [editorVideoDurationSec, setEditorVideoDurationSec] = useState(0);

  /** Paljunda salm: 1-põhised indeksid [alates, kuni], mitu kopiat lisada lõppu */
  const [dupRangeFrom, setDupRangeFrom] = useState(1);
  const [dupRangeTo, setDupRangeTo] = useState(1);
  const [dupRepeatCount, setDupRepeatCount] = useState(1);

  const [nextNoteDuration, setNextNoteDuration] = useState(DEFAULT_DURATION);
  const DURATION_OPTIONS = [
    { value: 0.25, label: '¼' },
    { value: 0.5, label: '½' },
    { value: 1.0, label: '1' },
    { value: 1.5, label: '1½' },
  ] as const;

  const noteCount = notes.filter(n => !isPause(n)).length;

  /** Video + noodid: ühine skaala telje jooniseks (sekundid) */
  const editorTimelineScaleSec = useMemo(() => {
    if (!videoPreviewUrl || notes.length === 0) return 0;
    const fromNotes = Math.max(0, ...notes.map((n) => n.time + n.duration));
    const end = Math.max(editorVideoDurationSec || 0, fromNotes, 0.5);
    return Number.isFinite(end) ? end : 0;
  }, [videoPreviewUrl, notes, editorVideoDurationSec]);

  const getVideoTimelineNow = useCallback(() => {
    const v = videoPreviewRef.current;
    if (!v || !Number.isFinite(v.currentTime)) return 0;
    return Math.round(v.currentTime * 100) / 100;
  }, []);

  const addNote = useCallback((noteStr: string, duration?: number) => {
    const dur = duration ?? nextNoteDuration;
    /** Sisestusel kella eelvaade; salvestatud laulu mängijas (videoga) süntees ei käi */
    const ringBell = noteStr !== PAUSE_NOTE;
    if (ringBell) {
      // Sama kõla kui avalehel (playBellNote vaikimisi ~1.5 s); laulusalvestuses jääb kestus dur
      try {
        playBellNote(noteStr);
      } catch { /* audio võib ebaõnnestuda */ }
    }
    setNotes(prev => {
      if (useVideoTimeline) {
        const t = getVideoTimelineNow();
        const next = [...prev, { note: noteStr, time: t, duration: dur }];
        // Sama video hetkega mitu nooti: ainult aja järgi; võrdsete ajade puhul säilib sisestusjärjekord (mitte tähestik)
        return next.sort((a, b) => a.time - b.time);
      }
      const nextTime =
        prev.length === 0
          ? 0
          : Math.round((prev[prev.length - 1].time + prev[prev.length - 1].duration + DEFAULT_GAP) * 100) / 100;
      return [...prev, { note: noteStr, time: nextTime, duration: dur }];
    });
  }, [nextNoteDuration, useVideoTimeline, getVideoTimelineNow]);

  const addPause = useCallback(() => {
    setNotes(prev => {
      if (useVideoTimeline) {
        const t = getVideoTimelineNow();
        const next = [...prev, { note: PAUSE_NOTE, time: t, duration: DEFAULT_DURATION }];
        return next.sort((a, b) => a.time - b.time);
      }
      const nextTime =
        prev.length === 0
          ? 0
          : Math.round((prev[prev.length - 1].time + prev[prev.length - 1].duration + DEFAULT_GAP) * 100) / 100;
      return [...prev, { note: PAUSE_NOTE, time: nextTime, duration: DEFAULT_DURATION }];
    });
  }, [useVideoTimeline, getVideoTimelineNow]);

  const removeNotesAt = useCallback(
    (indices: Iterable<number>) => {
      const removeSet = new Set(indices);
      if (removeSet.size === 0) return;
      setNotes((prev) => {
        const updated = prev.filter((_, idx) => !removeSet.has(idx));
        if (useVideoTimeline) return updated;
        if (updated.length === 0) return updated;
        return updated.map((n, i) => {
          if (i === 0) return { ...n, time: 0 };
          const prevNote = updated[i - 1];
          return { ...n, time: Math.round((prevNote.time + prevNote.duration + DEFAULT_GAP) * 100) / 100 };
        });
      });
      setSelectedIndices((prev) => {
        const kept = prev.filter((i) => !removeSet.has(i));
        return kept
          .map((oldIdx) => {
            let dec = 0;
            removeSet.forEach((r) => {
              if (r < oldIdx) dec++;
            });
            return oldIdx - dec;
          })
          .sort((a, b) => a - b);
      });
      selectionAnchorRef.current = null;
    },
    [useVideoTimeline]
  );

  const handleNoteGridClick = useCallback((i: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (e.shiftKey && selectionAnchorRef.current !== null) {
      const a = selectionAnchorRef.current;
      const lo = Math.min(a, i);
      const hi = Math.max(a, i);
      const range: number[] = [];
      for (let k = lo; k <= hi; k++) range.push(k);
      setSelectedIndices(range);
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      setSelectedIndices((prev) => {
        const set = new Set(prev);
        if (set.has(i)) set.delete(i);
        else set.add(i);
        const next = [...set].sort((a, b) => a - b);
        selectionAnchorRef.current = i;
        return next;
      });
      return;
    }
    selectionAnchorRef.current = i;
    setSelectedIndices([i]);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (selectedIndices.length === 0) return;
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedIndices([]);
        selectionAnchorRef.current = null;
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeNotesAt(selectedIndices);
        selectionAnchorRef.current = null;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIndices, removeNotesAt]);

  const updateNoteDuration = useCallback(
    (index: number, duration: number) => {
      setNotes(prev => {
        const updated = [...prev];
        updated[index] = { ...updated[index], duration };
        if (useVideoTimeline) return updated;
        for (let i = index + 1; i < updated.length; i++) {
          const prevNote = updated[i - 1];
          updated[i] = { ...updated[i], time: Math.round((prevNote.time + prevNote.duration + DEFAULT_GAP) * 100) / 100 };
        }
        return updated;
      });
    },
    [useVideoTimeline]
  );

  /** Sama kestus kõikidele valitud noodile korraga (järjestikus režiimis arvestatakse ajad ümber). */
  const updateDurationForIndices = useCallback(
    (indices: number[], duration: number) => {
      if (indices.length === 0) return;
      const d = Math.max(0.05, Math.round(duration * 100) / 100);
      const idxSet = new Set(indices);
      setNotes((prev) => {
        const updated = prev.map((n, i) => (idxSet.has(i) ? { ...n, duration: d } : n));
        if (useVideoTimeline) return updated;
        const out = [...updated];
        out[0] = { ...out[0], time: 0 };
        for (let j = 1; j < out.length; j++) {
          const p = out[j - 1];
          out[j] = { ...out[j], time: Math.round((p.time + p.duration + DEFAULT_GAP) * 100) / 100 };
        }
        return out;
      });
    },
    [useVideoTimeline]
  );

  /** Noodi algus sekundites (video või järjestikune rida) */
  const updateNoteTime = useCallback(
    (index: number, rawTime: number) => {
      const t = Math.round(Math.max(0, rawTime) * 100) / 100;
      setNotes(prev => {
        if (index < 0 || index >= prev.length) return prev;
        const updated = [...prev];
        const marker = { ...updated[index], time: t };
        updated[index] = marker;
        if (useVideoTimeline) {
          const sorted = updated.sort((a, b) => a.time - b.time);
          queueMicrotask(() => {
            const ni = sorted.findIndex(
              (n) => n.time === marker.time && n.note === marker.note && n.duration === marker.duration
            );
            setSelectedIndices((prev) => {
              if (prev.length !== 1 || prev[0] !== index) return prev;
              return ni >= 0 ? [ni] : [];
            });
          });
          return sorted;
        }
        for (let i = index + 1; i < updated.length; i++) {
          const p = updated[i - 1];
          updated[i] = { ...updated[i], time: Math.round((p.time + p.duration + DEFAULT_GAP) * 100) / 100 };
        }
        return updated;
      });
    },
    [useVideoTimeline]
  );

  /** Lohistamine / nooled: uus järjekord; järjestikus režiimis ajad nullist; video ajajoonis ajad ümber jaotatud (sorditud ajad uue järjekorra järgi) */
  const reorderIndices = useCallback((fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setNotes(prev => {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) return prev;
      const copy = [...prev];
      const [removed] = copy.splice(fromIndex, 1);
      let insertAt = toIndex;
      if (fromIndex < insertAt) insertAt -= 1;
      copy.splice(insertAt, 0, removed);

      let nextNotes: SongNote[];
      if (useVideoTimeline) {
        const sortedTimes = copy.map(n => n.time).sort((a, b) => a - b);
        nextNotes = copy.map((n, idx) => ({ ...n, time: sortedTimes[idx] }));
      } else {
        const out = [...copy];
        out[0] = { ...out[0], time: 0 };
        for (let j = 1; j < out.length; j++) {
          const p = out[j - 1];
          out[j] = { ...out[j], time: Math.round((p.time + p.duration + DEFAULT_GAP) * 100) / 100 };
        }
        nextNotes = out;
      }

      queueMicrotask(() => {
        setSelectedIndices((prevSel) => {
          if (prevSel.length === 0) return prevSel;
          const next = prevSel
            .map((p) => remapIndexAfterSingleMove(p, fromIndex, toIndex))
            .filter((v, i, arr) => arr.indexOf(v) === i)
            .sort((a, b) => a - b);
          return next;
        });
      });
      return nextNotes;
    });
  }, [useVideoTimeline]);

  /** Järjestikune plokk üks samm üles/alla (sama loogika mis järjestikuste aegade korral). */
  const moveContiguousBlock = useCallback(
    (dir: -1 | 1) => {
      const sorted = [...selectedIndices].sort((a, b) => a - b);
      if (!selectionIsContiguous(sorted)) {
        toast.error('Ploki nihutamiseks vali järjestikused noodid (Shift+klõps vahemiku jaoks).');
        return;
      }
      const a = sorted[0];
      const b = sorted[sorted.length - 1];
      setNotes((prev) => {
        const len = prev.length;
        if (a < 0 || b >= len) return prev;
        if (dir === -1 && a <= 0) return prev;
        if (dir === 1 && b >= len - 1) return prev;
        const copy = [...prev];
        if (dir === -1) {
          const [item] = copy.splice(a - 1, 1);
          copy.splice(b, 0, item);
        } else {
          const [item] = copy.splice(b + 1, 1);
          copy.splice(a, 0, item);
        }
        let nextNotes: SongNote[];
        if (useVideoTimeline) {
          const sortedTimes = copy.map((n) => n.time).sort((a2, b2) => a2 - b2);
          nextNotes = copy.map((n, idx) => ({ ...n, time: sortedTimes[idx] }));
        } else {
          const out = [...copy];
          out[0] = { ...out[0], time: 0 };
          for (let j = 1; j < out.length; j++) {
            const p = out[j - 1];
            out[j] = { ...out[j], time: Math.round((p.time + p.duration + DEFAULT_GAP) * 100) / 100 };
          }
          nextNotes = out;
        }
        queueMicrotask(() => {
          setSelectedIndices((prevSel) =>
            prevSel.length ? prevSel.map((i) => i + dir).sort((x, y) => x - y) : prevSel
          );
        });
        return nextNotes;
      });
    },
    [selectedIndices, useVideoTimeline]
  );

  // Muutmisel: laadi olemasolev video eelvaatesse
  useEffect(() => {
    if (videoFile || !editSong?.hasVideo || !editSong.id) return;
    let cancelled = false;
    loadVideo(editSong.id).then(url => {
      if (!cancelled && url) setVideoPreviewUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [editSong?.id, editSong?.hasVideo, videoFile]);

  // Revoke blob URL kui eelvaate URL vahetub või komponent lahkub
  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    };
  }, [videoPreviewUrl]);

  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      toast.error('Palun vali videofail');
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      toast.error('Video peab olema väiksem kui 100MB');
      return;
    }
    setVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
    setHasExistingVideo(false);
  };

  const removeVideo = () => {
    setVideoFile(null);
    setVideoPreviewUrl(null);
    setHasExistingVideo(false);
    setUseVideoTimeline(false);
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error('Palun sisesta laulu pealkiri');
      return;
    }
    if (noteCount < 2) {
      toast.error('Lisa vähemalt 2 nooti');
      return;
    }

    const songId = editSong?.id || `custom-${Date.now()}`;

    // Save video to IndexedDB
    if (videoFile) {
      await saveVideo(songId, videoFile);
    } else if (!hasExistingVideo && editSong?.hasVideo) {
      await deleteVideo(songId);
    }

    const song: Song = {
      id: songId,
      title: title.trim(),
      description: description.trim() || 'Kohandatud laul',
      difficulty,
      bpm: editSong?.bpm ?? 90,
      notes,
      hasVideo: !!(videoFile || hasExistingVideo),
      tags: tagsInput.split(',').map(t => t.trim()).filter(Boolean),
    };
    onSave(song);
    toast.success('Laul salvestatud!');
  };

  useEffect(() => {
    const p = previewPlaybackRef.current;
    if (!p) return;
    p.onTick((payload) => setPreviewPlaybackState(payload.state));
    return () => {
      p.dispose();
      previewPlaybackRef.current = null;
    };
  }, []);

  const handlePreviewStop = useCallback(() => {
    const p = previewPlaybackRef.current;
    if (p) {
      p.stop();
      setPreviewPlaybackState('stopped');
    }
    const v = videoPreviewRef.current;
    if (v && videoPreviewUrl) {
      v.pause();
      v.currentTime = 0;
    }
  }, [videoPreviewUrl]);

  /** Tagasi / lahkumisel: täielik peatamine — sama eesmärk mis SongPlayer enne vaate sulgemist. */
  const stopEditorPreview = useCallback(() => {
    handlePreviewStop();
  }, [handlePreviewStop]);

  /** Peida vahekaart: paus (jätkamine „Jätka“), et käituks sarnaselt salvestatud laulu esitajaga. */
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return;
      const p = previewPlaybackRef.current;
      if (p?.getState() !== 'playing') return;
      p.pause();
      setPreviewPlaybackState('paused');
      if (videoPreviewRef.current) videoPreviewRef.current.pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const handleEditorBack = useCallback(() => {
    stopEditorPreview();
    onBack();
  }, [stopEditorPreview, onBack]);

  const handlePreviewPause = useCallback(() => {
    const p = previewPlaybackRef.current;
    if (!p || p.getState() !== 'playing') return;
    p.pause();
    setPreviewPlaybackState('paused');
    const v = videoPreviewRef.current;
    if (v && videoPreviewUrl) v.pause();
  }, [videoPreviewUrl]);

  const handlePreviewPlay = useCallback(async () => {
    const p = previewPlaybackRef.current;
    if (!p || notes.length === 0) return;

    const v = videoPreviewRef.current;
    const st = p.getState();

    if (st === 'playing') return;

    if (st === 'paused') {
      p.play();
      setPreviewPlaybackState('playing');
      return;
    }

    await preloadBellNotesForSong(notes);

    if (v && videoPreviewUrl) {
      v.pause();
      v.currentTime = 0;
    }

    const noteEnd = Math.max(...notes.map((n) => n.time + n.duration));
    const songDuration = noteEnd + 1;
    const previewSongPayload: Song = {
      id: EDITOR_PREVIEW_SONG_ID,
      title: title.trim() || 'Eelvaade',
      description: '',
      difficulty,
      bpm: editSong?.bpm ?? 90,
      notes,
      hasVideo: false,
    };

    // init() eellaadib helid (vt playbackController + audio.ts) — väldib esimese Esita „liiga kiire“ algust.
    p.init(previewSongPayload, {
      songDuration,
      tempo: 1,
      videoOnlyPlayback: false,
    });
    p.play();
    setPreviewPlaybackState('playing');
  }, [notes, title, difficulty, editSong?.bpm, videoPreviewUrl]);

  /** Lisa lõpu järjestikuse vahemiku (0-põhised indeksid) koopiad — ühine tee nii valiku kui käsitsi vahemiku jaoks. */
  const appendBlockCopiesToEnd = useCallback((fromIdx: number, toIdx: number, repeatCount: number) => {
    if (repeatCount < 1 || repeatCount > 30) {
      toast.error('Korduste arv peab olema 1…30.');
      return;
    }
    const prev = notesRef.current;
    if (prev.length === 0 || fromIdx < 0 || toIdx >= prev.length || fromIdx > toIdx) {
      toast.error('Määra korrektne vahemik (alates ≤ kuni).');
      return;
    }
    const block = prev.slice(fromIdx, toIdx + 1).map((n) => ({ ...n }));
    const lastEnd = Math.max(...prev.map((n) => n.time + n.duration));
    const blockMin = Math.min(...block.map((n) => n.time));
    const blockEnd = Math.max(...block.map((n) => n.time + n.duration));
    const blockDur = blockEnd - blockMin;
    const gap = DEFAULT_GAP;
    const copies: SongNote[] = [];
    for (let rep = 1; rep <= repeatCount; rep++) {
      const startK = lastEnd + gap + (rep - 1) * (blockDur + gap);
      for (const n of block) {
        copies.push({
          ...n,
          time: Math.round((n.time - blockMin + startK) * 100) / 100,
        });
      }
    }
    let next = [...prev, ...copies];
    if (useVideoTimeline) {
      next = next.sort((a, b) => a.time - b.time);
    }
    setNotes(next);
    toast.success(
      repeatCount === 1
        ? 'Üks kordus lisatud noodijada lõppu.'
        : `${repeatCount} kordust lisatud lõppu.`
    );
  }, [useVideoTimeline]);

  const appendDuplicateBlocks = useCallback(() => {
    appendBlockCopiesToEnd(dupRangeFrom - 1, dupRangeTo - 1, dupRepeatCount);
  }, [dupRangeFrom, dupRangeTo, dupRepeatCount, appendBlockCopiesToEnd]);

  /** Valitud järjestik lõik → N koopiat lõppu (1 koopia = „üks kordus“). */
  const repeatSelectedBlock = useCallback(
    (repeatCount: number) => {
      const sorted = [...selectedIndices].sort((a, b) => a - b);
      if (sorted.length === 0) {
        toast.error('Vali esmalt lõik: klõpsa nooti, seejärel Shift+klõps vahemiku lõpuni.');
        return;
      }
      if (!selectionIsContiguous(sorted)) {
        toast.error('Kordamiseks vali järjestikud noodid ühe lõiguna (Shift+klõps).');
        return;
      }
      appendBlockCopiesToEnd(sorted[0], sorted[sorted.length - 1], repeatCount);
    },
    [selectedIndices, appendBlockCopiesToEnd]
  );

  const fillDupRangeFromSelection = useCallback(() => {
    const sorted = [...selectedIndices].sort((a, b) => a - b);
    if (!selectionIsContiguous(sorted) || sorted.length === 0) {
      toast.error('Vali järjestik vahemik (Shift), et täita „Alates/Kuni“ väljad.');
      return;
    }
    setDupRangeFrom(sorted[0] + 1);
    setDupRangeTo(sorted[sorted.length - 1] + 1);
    toast.message(`Vahemik määratud: ${sorted[0] + 1}–${sorted[sorted.length - 1] + 1}`);
  }, [selectedIndices]);

  useEffect(() => {
    if (notes.length === 0) return;
    setDupRangeFrom((f) => Math.min(Math.max(1, f), notes.length));
    setDupRangeTo((t) => Math.min(Math.max(1, t), notes.length));
  }, [notes.length]);

  useEffect(() => {
    if (!videoPreviewUrl) {
      setVideoHudTime(0);
      setEditorVideoDurationSec(0);
    }
  }, [videoPreviewUrl]);

  /** Noodijada eelvaade (süntees) — visuaalselt video / noodijoone kõrval, et ei segi brauseri videovaldkonnaga. */
  const previewTransport = (
    <div className="flex flex-wrap gap-1.5 items-center">
      <Button
        type="button"
        variant="default"
        size="sm"
        onClick={() => void handlePreviewPlay()}
        disabled={notes.length === 0 || previewPlaybackState === 'playing'}
        title={previewPlaybackState === 'paused' ? 'Jätka' : 'Esita noodijada eelvaadet (süntees)'}
        aria-label={previewPlaybackState === 'paused' ? 'Jätka' : 'Esita'}
      >
        <Play className="h-4 w-4 mr-1" />
        {previewPlaybackState === 'paused' ? 'Jätka' : 'Esita'}
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={handlePreviewPause}
        disabled={previewPlaybackState !== 'playing'}
        title="Paus"
        aria-label="Paus"
      >
        <Pause className="h-4 w-4 mr-1" />
        Paus
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handlePreviewStop}
        disabled={
          notes.length === 0 ||
          (previewPlaybackState === 'stopped' &&
            (previewPlaybackRef.current?.getCurrentTime() ?? 0) <= 0.02)
        }
        title="Stopp (eelvaade algusesse)"
        aria-label="Stopp"
      >
        <Square className="h-4 w-4 mr-1 fill-current" />
        Stopp
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b bg-card/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="container max-w-6xl mx-auto flex items-center justify-between px-4 py-3 gap-2">
          <Button variant="ghost" onClick={handleEditorBack} size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Tagasi
          </Button>
          <h1 className="font-display font-bold text-lg">{editSong ? 'Muuda laulu' : 'Loo uus laul'}</h1>
          <Button size="sm" onClick={handleSave} className="shrink-0">
            <Save className="h-4 w-4 mr-1" />
            Salvesta
          </Button>
        </div>
      </header>

      <main className="container max-w-6xl mx-auto px-4 py-6 flex flex-col gap-6">
        {/* Song metadata */}
        <div className="bg-card rounded-xl border border-border p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="title">Pealkiri</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Laulu nimi"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Kirjeldus</Label>
              <Input
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Lühike kirjeldus"
                maxLength={200}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tags">Sildid (eralda komaga)</Label>
            <Input
              id="tags"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="nt. lastele, jõulud, kiire"
            />
          </div>
          <div className="space-y-2">
            <Label>Raskusaste</Label>
            <div className="flex gap-2">
              {(['lihtne', 'keskmine', 'raske'] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors capitalize',
                    difficulty === d
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-accent'
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          className={cn(
            'flex flex-col gap-6',
            (videoPreviewUrl || hasExistingVideo) &&
              'lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start'
          )}
        >
        {/* Video upload */}
        <div
          className={cn(
            'bg-card rounded-xl border border-border p-4 space-y-3',
            (videoPreviewUrl || hasExistingVideo) && 'lg:sticky lg:top-[5.25rem] lg:z-[5] lg:self-start'
          )}
        >
          <Label className="text-sm font-display">Taustavideo (valikuline)</Label>
          <div className="rounded-lg border border-border/80 bg-muted/25 p-2.5 space-y-2">
            <p className="text-[11px] text-muted-foreground leading-snug">
              <strong>Noodijada eelvaade:</strong> allolevad nupud mängivad <em>sisestatud noodisirget</em> (süntees). Video
              käivitub ja seiskub all olevate brauseri juhtnuppudega — need kaks on eraldi.
            </p>
            {previewTransport}
          </div>
          {videoPreviewUrl || hasExistingVideo ? (
            <div className="relative space-y-3">
              {videoPreviewUrl && (
                <>
                  <video
                    ref={videoPreviewRef}
                    src={videoPreviewUrl}
                    className="w-full max-h-56 lg:max-h-[min(50vh,24rem)] rounded-lg bg-black object-contain"
                    controls
                    playsInline
                    onTimeUpdate={(e) => setVideoHudTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setEditorVideoDurationSec(d);
                    }}
                  />
                  {editorTimelineScaleSec > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] text-muted-foreground">
                        Noodijoon: värvilised = toonid, hall = paus. Punane joon = video hetk. Klõps teljel kerib videot.
                      </p>
                      <div
                        role="presentation"
                        className="relative h-10 rounded-md border border-border bg-background/80 cursor-pointer overflow-hidden"
                        onClick={(e) => {
                          const v = videoPreviewRef.current;
                          if (!v || editorTimelineScaleSec <= 0) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const r = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                          const t = r * editorTimelineScaleSec;
                          v.currentTime = t;
                          setVideoHudTime(t);
                        }}
                      >
                        {notes.map((n, i) => {
                          const left = (n.time / editorTimelineScaleSec) * 100;
                          const w = Math.max((n.duration / editorTimelineScaleSec) * 100, 0.35);
                          if (isPause(n)) {
                            return (
                              <div
                                key={`ed-tl-p-${i}-${n.time}`}
                                className="absolute top-1 bottom-1 rounded-sm bg-muted-foreground/30 border border-dashed border-muted-foreground/50 pointer-events-none"
                                style={{ left: `${left}%`, width: `${w}%` }}
                                title={`Paus ${n.time.toFixed(2)}–${(n.time + n.duration).toFixed(2)} s`}
                              />
                            );
                          }
                          const noteName = noteToColorNote(n.note);
                          return (
                            <div
                              key={`ed-tl-n-${i}-${n.note}-${n.time}`}
                              className={cn(
                                'absolute top-1 bottom-1 rounded-sm pointer-events-none flex items-center justify-center text-[9px] font-bold text-foreground/90 border border-foreground/15 overflow-hidden',
                                NOTE_COLOR_CLASSES[noteName]
                              )}
                              style={{ left: `${left}%`, width: `${w}%` }}
                              title={`${n.note} ${n.time.toFixed(2)} s, ${n.duration} s`}
                            >
                              <span className="truncate px-0.5">{getNoteLabel(n.note, useSolfège)}</span>
                            </div>
                          );
                        })}
                        <div
                          className="absolute top-0 bottom-0 w-px bg-red-500 z-10 pointer-events-none shadow-[0_0_4px_rgba(239,68,68,0.9)]"
                          style={{
                            left: `${Math.min(100, Math.max(0, (videoHudTime / editorTimelineScaleSec) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-foreground">
                    <span className="rounded-md bg-muted/60 px-2 py-1">
                      Video hetk: <strong>{videoHudTime.toFixed(2)}</strong> s
                      {editorVideoDurationSec > 0 && (
                        <span className="text-muted-foreground"> / {editorVideoDurationSec.toFixed(2)} s</span>
                      )}
                    </span>
                    <span className="text-muted-foreground max-w-[14rem] leading-snug">
                      Videot kuuled video juhtnuppudest; noodi lisamisel kõlab lühike kella eelvaade.
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 items-center">
                    <button
                      type="button"
                      onClick={() => setUseVideoTimeline(v => !v)}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors',
                        useVideoTimeline
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-card text-muted-foreground border-border hover:bg-accent'
                      )}
                    >
                      {useVideoTimeline ? 'Video ajajoon: sees' : 'Video ajajoon: väljas'}
                    </button>
                  </div>
                  {useVideoTimeline ? (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Mängi videot (või peatusega keri õigesse kohta). Klõpsa noote täpselt siis, kui need helisema peavad –
                      aeg salvestatakse video sekundite järgi (sh pärast eelmängu).
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      <strong>Vahemängud täpselt:</strong> kuula videot juhtnuppudest. Vali paus, vajuta „Algus = video hetk“ pausi alguses,
                      keri järgmise tooni alguseni ja „Paus kuni video hetk“. Või lülita „Video ajajoon: sees“ ja klõpsa järjest –
                      ajad tulevad otse videost.
                    </p>
                  )}
                </>
              )}
              {!videoPreviewUrl && hasExistingVideo && (
                <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-lg">
                  <Video className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">Video laaditakse… või lae uuesti salvestades</span>
                </div>
              )}
              <button
                onClick={removeVideo}
                className="absolute top-2 right-2 p-1 rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div
              onClick={() => videoInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 py-8 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/40 hover:bg-accent/30 transition-colors"
            >
              <Video className="h-8 w-8 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Klõpsa video üleslaadimiseks</span>
              <span className="text-xs text-muted-foreground">Max 100MB</span>
            </div>
          )}
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            onChange={handleVideoSelect}
            className="hidden"
          />
        </div>

        {/* Noodijada – loomine */}
        <div className="bg-card rounded-xl border border-border p-4 space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-foreground">Noodijada</h3>
            {notes.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setNotes([])} className="text-destructive hover:text-destructive">
                <Trash2 className="h-3 w-3 mr-1" />
                Tühjenda
              </Button>
            )}
          </div>

          {/* Loodav noodijada */}
          {notes.length === 0 ? (
            <div className="flex flex-wrap gap-2 min-h-[60px] items-center justify-center py-4 rounded-lg bg-muted/30 border border-dashed border-muted-foreground/30">
              <p className="text-sm text-muted-foreground w-full text-center">Klõpsa allpool noote – noodid ilmuvad siia</p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                {notes.length} elemendi, {noteCount} nooti
                {useVideoTimeline && ' · ajad video sekundite järgi'}
              </p>
              <div className="flex flex-col gap-3 rounded-lg border border-border/80 bg-muted/20 p-3">
                <div>
                  <p className="text-xs font-semibold text-foreground">Kordused ja lõigud</p>
                  <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                    Vali <strong>järjestik</strong> vahemik (Shift+klõps esimesest viimase noodini). Siis saad ühe klõpsuga korrata lõppu või kustutada kogu ploki.
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 shrink-0 justify-center"
                    onClick={() => repeatSelectedBlock(1)}
                    title="Kopeerib valitud järjestiku lõigu üks kord noodijada lõppu"
                  >
                    <Copy className="h-3.5 w-3.5 mr-1.5" />
                    Lisa üks kordus lõppu
                  </Button>
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Korduste arv</Label>
                      <Input
                        type="number"
                        min={1}
                        max={30}
                        className="h-9 w-14 text-sm"
                        value={dupRepeatCount}
                        onChange={(e) => setDupRepeatCount(Math.max(1, Number(e.target.value) || 1))}
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-9 shrink-0"
                      onClick={() => repeatSelectedBlock(dupRepeatCount)}
                      title="Valitud lõik kopeeritakse N korda järjest lõppu"
                    >
                      Korda valitud lõiku {dupRepeatCount}×
                    </Button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 shrink-0 border-destructive/50 text-destructive hover:bg-destructive/10"
                    disabled={selectedIndices.length === 0}
                    onClick={() => removeNotesAt([...selectedIndices].sort((a, b) => a - b))}
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                    Kustuta valitud lõik ({selectedIndices.length || '—'})
                  </Button>
                </div>
                <div className="border-t border-border/50 pt-3 space-y-2">
                  <p className="text-xs font-medium text-foreground">Täpsem: vahemik numbritega (kui valid käsitsi, mitte võrgust)</p>
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Alates (nr)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={notes.length}
                        className="h-8 w-16 text-sm"
                        value={dupRangeFrom}
                        onChange={(e) => setDupRangeFrom(Number(e.target.value) || 1)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Kuni (nr)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={notes.length}
                        className="h-8 w-16 text-sm"
                        value={dupRangeTo}
                        onChange={(e) => setDupRangeTo(Number(e.target.value) || 1)}
                      />
                    </div>
                    <Button type="button" size="sm" variant="secondary" className="h-8" onClick={appendDuplicateBlocks}>
                      <Copy className="h-3.5 w-3.5 mr-1" />
                      Lisa käsitsi vahemik lõppu ({dupRepeatCount}×)
                    </Button>
                    {selectedIndices.length > 0 && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={fillDupRangeFromSelection}
                          title="Järjestik valik → täidab Alates ja Kuni"
                        >
                          Täida vahemik valikuga
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs"
                          onClick={() => setDupRangeTo(Math.max(...selectedIndices) + 1)}
                        >
                          Kuni = suurim valitud
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs"
                      onClick={() => {
                        setDupRangeFrom(1);
                        setDupRangeTo(notes.length);
                      }}
                    >
                      Kogu rida (1…{notes.length})
                    </Button>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Näide: vali noodi 1–7, „Lisa üks kordus lõppu“ lisab sama salmi kohe järgi. Mittejärjestiku valikuga saad kustutada/kestust muuta, kuid kordamiseks kasuta ühte Shift-vahemikku.
                </p>
              </div>
              {/* Sama buildPlaybackRows loogika kui SongPlayer / PlaybackLine — ridade piirid ühtne; animatsiooni pole. */}
              <div className="flex flex-col gap-4">
                {buildPlaybackRows(notes).map((row, rIdx) => (
                  <div key={row.startIndex} className="rounded-lg border border-border/60 bg-muted/10 p-2 space-y-1.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Rida {rIdx + 1} · noodid {row.startIndex + 1}–{row.startIndex + row.notes.length}
                    </p>
                    <div className="flex flex-wrap gap-2 items-center">
                      {row.notes.map((n, j) => {
                        const i = row.startIndex + j;
                        const isSelected = selectedIndices.includes(i);
                        const noteName = !isPause(n) ? noteToColorNote(n.note) : null;
                        const slotDim = noteSlotDimensionsFromDuration(n.duration, { baseHeightPx: 42 });
                        const labelPx = Math.max(10, Math.round(Math.min(slotDim.width, slotDim.height) * 0.36));
                        return (
                          <div
                            key={`slot-${i}-${n.note}-${n.time}`}
                            className={cn(
                              'flex items-center gap-0.5 rounded-md p-0.5 transition-shadow',
                              dragOverIndex === i && 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                            )}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              setDragOverIndex(i);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              setDragOverIndex(null);
                              const raw = e.dataTransfer.getData(DND_MIME);
                              const from = parseInt(raw, 10);
                              if (!Number.isFinite(from)) return;
                              reorderIndices(from, i);
                            }}
                          >
                            <span
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.setData(DND_MIME, String(i));
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => setDragOverIndex(null)}
                              className="inline-flex cursor-grab active:cursor-grabbing touch-none rounded p-0.5 text-muted-foreground hover:bg-muted/80 select-none"
                              title="Lohista järjekorra muutmiseks"
                              aria-label="Lohista järjekorra muutmiseks"
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
                              }}
                            >
                              <GripVertical className="h-4 w-4 shrink-0 pointer-events-none" />
                            </span>
                            {isPause(n) ? (
                              <button
                                type="button"
                                onClick={(e) => handleNoteGridClick(i, e)}
                                className={cn(
                                  'relative flex items-center justify-center rounded-lg transition-all duration-200 border-2 border-dashed border-muted-foreground/40',
                                  'bg-muted/50 shrink-0',
                                  isSelected && 'ring-2 ring-foreground/40 scale-110 border-foreground/50',
                                  'hover:scale-105 hover:border-muted-foreground/60'
                                )}
                                style={{ width: slotDim.width, height: slotDim.height }}
                              >
                                <Pause
                                  className="text-muted-foreground shrink-0"
                                  style={{ width: labelPx * 1.1, height: labelPx * 1.1 }}
                                />
                              </button>
                            ) : noteName ? (
                              <button
                                type="button"
                                onClick={(e) => handleNoteGridClick(i, e)}
                                className={cn(
                                  'relative flex items-center justify-center rounded-full transition-all duration-200 shrink-0',
                                  NOTE_COLOR_CLASSES[noteName],
                                  isSelected && 'ring-2 ring-foreground/40 scale-110',
                                  'hover:scale-105'
                                )}
                                style={{ width: slotDim.width, height: slotDim.height }}
                              >
                                <span
                                  className="font-display font-bold text-foreground/80 select-none leading-none"
                                  style={{ fontSize: `${labelPx}px` }}
                                >
                                  {getNoteLabel(n.note, useSolfège)}
                                </span>
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Tavaline klõps valib ühe; Shift+klõps vahemik; Ctrl/Cmd+klõps lisab või eemaldab. Haake lohistad ühte nooti.
                Kestus määrab kloti kuju; Esc tühjendab valiku.
              </p>
              {selectedIndices.length > 0 &&
                selectedIndices.every((i) => i >= 0 && i < notes.length) && (
                  <div className="p-3 bg-primary/10 border border-primary/30 rounded-lg flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    {(() => {
                      const selSorted = [...selectedIndices].sort((a, b) => a - b);
                      const contiguous = selectionIsContiguous(selSorted);
                      const a = selSorted[0];
                      const b = selSorted[selSorted.length - 1];
                      const primary = selSorted.length === 1 ? a : null;
                      const durationDisplayIdx = a;
                      const selLabel =
                        primary !== null
                          ? isPause(notes[primary])
                            ? `Paus (${primary + 1})`
                            : `Noot (${primary + 1}): ${notes[primary].note}`
                          : contiguous
                            ? `${selSorted.length} nooti (${a + 1}–${b + 1})`
                            : `${selSorted.length} nooti valitud`;
                      return (
                        <>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-8 w-8 shrink-0"
                              disabled={!contiguous || a <= 0}
                              onClick={() => moveContiguousBlock(-1)}
                              title={
                                contiguous
                                  ? useVideoTimeline
                                    ? 'Nihuta plokk üles (video ajad ümber)'
                                    : 'Nihuta järjestikune plokk üles'
                                  : 'Vali järjestikud noodid'
                              }
                            >
                              <ChevronUp className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-8 w-8 shrink-0"
                              disabled={!contiguous || b >= notes.length - 1}
                              onClick={() => moveContiguousBlock(1)}
                              title={
                                contiguous
                                  ? useVideoTimeline
                                    ? 'Nihuta plokk alla (video ajad ümber)'
                                    : 'Nihuta järjestikune plokk alla'
                                  : 'Vali järjestikud noodid'
                              }
                            >
                              <ChevronDown className="h-4 w-4" />
                            </Button>
                          </div>
                          <span className="text-sm font-medium text-foreground min-w-[8rem]">{selLabel}</span>
                          {primary !== null && (
                            <>
                              <div className="flex items-center gap-2 flex-wrap">
                                <Label className="text-xs whitespace-nowrap">Algus (s):</Label>
                                <Input
                                  type="number"
                                  min={0}
                                  step={0.05}
                                  className="w-24 h-8 text-sm"
                                  value={notes[primary].time}
                                  onChange={(e) => updateNoteTime(primary, Number(e.target.value))}
                                  title={
                                    useVideoTimeline
                                      ? 'Aeg video algusest'
                                      : 'Aeg sekundites; järgnevad noodid nihkuvad järjestikus režiimis'
                                  }
                                />
                              </div>
                              {videoPreviewUrl && (
                                <div className="flex flex-wrap gap-2 w-full">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="h-8 text-xs"
                                    onClick={() => {
                                      updateNoteTime(primary, getVideoTimelineNow());
                                      toast.message('Algus määratud video hetkega');
                                    }}
                                  >
                                    Algus = video hetk
                                  </Button>
                                  {isPause(notes[primary]) && (
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      className="h-8 text-xs"
                                      onClick={() => {
                                        const t = getVideoTimelineNow();
                                        const p = notes[primary];
                                        const raw = t - p.time;
                                        if (raw < 0.05) {
                                          toast.error('Keri video edasi — hetk peab olema pärast pausi algust.');
                                          return;
                                        }
                                        const d = Math.round(raw * 100) / 100;
                                        updateNoteDuration(primary, d);
                                        toast.success(`Pausi kestus ${d} s (video hetkeni)`);
                                      }}
                                    >
                                      Paus kuni video hetk
                                    </Button>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                          {selSorted.length > 1 && (
                            <p className="text-[11px] text-muted-foreground w-full sm:w-auto">
                              Algusaega saab muuta kui valid ühe noodi. Kestus rakendub kõigile valitutele.
                            </p>
                          )}
                          <div className="flex flex-col gap-1.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Label className="text-xs whitespace-nowrap">Kestvus (s):</Label>
                              <Input
                                type="number"
                                min={0.05}
                                step={0.05}
                                className="w-24 h-8 text-sm"
                                value={notes[durationDisplayIdx].duration}
                                onChange={(e) => {
                                  const raw = Number(e.target.value);
                                  if (!Number.isFinite(raw)) return;
                                  updateDurationForIndices(
                                    selSorted,
                                    Math.max(0.05, Math.round(raw * 100) / 100)
                                  );
                                }}
                                title="Rakendub kõikidele valitud nootidele / pausidele"
                              />
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] text-muted-foreground mr-0.5">Kiire:</span>
                              {(
                                [
                                  [0.25, '¼'],
                                  [0.5, '½'],
                                  [0.75, '¾'],
                                  [1.0, '1'],
                                  [1.5, '1½'],
                                ] as const
                              ).map(([v, label]) => (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() => updateDurationForIndices(selSorted, v)}
                                  className={cn(
                                    'min-w-[1.75rem] px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors',
                                    selSorted.every((idx) => Math.abs(notes[idx].duration - v) < 0.001)
                                      ? 'bg-primary text-primary-foreground border-primary'
                                      : 'bg-muted/80 text-muted-foreground border-border hover:bg-accent'
                                  )}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => removeNotesAt(selSorted)}
                            title="Või Delete/Backspace — kogu valik"
                          >
                            <Trash2 className="h-3 w-3 mr-1" />
                            Kustuta ({selSorted.length})
                          </Button>
                        </>
                      );
                    })()}
                  </div>
                )}
            </div>
          )}

          {/* Kestus + Noodiklaviatuur */}
          <div className="space-y-3 pt-4 border-t border-border">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-foreground">Järgmise noodi kestus:</span>
              <div className="flex gap-1">
                {DURATION_OPTIONS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setNextNoteDuration(value)}
                    className={cn(
                      'min-w-[2.25rem] px-2 py-1.5 rounded-md text-sm font-medium transition-colors',
                      nextNoteDuration === value ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-muted text-muted-foreground hover:bg-accent'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Klõpsa nooti või pausi, et lisada järjekorda</p>
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-5xl mx-auto">
              {EXTENDED_HAND_BELL_NOTES.map((noteStr) => {
                const noteName = noteToColorNote(noteStr);
                return (
                  <button
                    key={noteStr}
                    type="button"
                    onClick={() => addNote(noteStr)}
                    className={cn(
                      'flex flex-col items-center justify-center rounded-xl transition-all duration-200',
                      'w-9 h-12 sm:w-10 sm:h-14',
                      NOTE_COLOR_CLASSES[noteName],
                      'hover:scale-105 active:scale-95',
                      'bell-shadow'
                    )}
                  >
                    <span className="font-display font-bold text-foreground/90 text-sm select-none">
                      {getNoteLabel(noteStr, useSolfège)}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={addPause}
                className={cn(
                  'flex flex-col items-center justify-center rounded-xl transition-all duration-200',
                  'w-12 h-16 sm:w-14 sm:h-20 border-2 border-dashed border-muted-foreground/50 bg-muted/30',
                  'hover:scale-105 active:scale-95 hover:border-muted-foreground/70 hover:bg-muted/50'
                )}
                title="Lisa paus (nootidevaheline vaikus)"
              >
                <Pause className="h-5 w-5 text-muted-foreground" />
                <span className="text-[10px] text-muted-foreground select-none mt-1">Paus</span>
              </button>
            </div>
          </div>
        </div>
        </div>
      </main>
    </div>
  );
};

export default SongEditor;
