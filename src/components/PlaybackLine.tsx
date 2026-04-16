import React from 'react';
import { isPause } from '@/lib/songs';
import { NOTE_COLOR_CLASSES, noteToColorNote } from '@/lib/audio';
import { Pause } from 'lucide-react';
import { cn, getNoteLabel } from '@/lib/utils';
import {
  NOTES_PER_VISUAL_ROW,
  noteSlotDimensionsFromDuration,
  noteToOctaveShape,
  splitVisualSubrows,
  type PlaybackLineProps,
} from '@/lib/playbackLineModel';

/**
 * Ühe loogilise rea klotsid (sama grid mis esitusvaates).
 * SongPlayer: variant + aktiivsus; SongEditor võib tulevikus lisada editorRenderSlot.
 */
export const PlaybackLine: React.FC<PlaybackLineProps> = ({
  row,
  activeNoteIndex,
  hasNoteStarted,
  useSolfège,
  variant,
  showPlayheadMarker,
  octaveShapeMode = 'off',
}) => {
  const subRows = splitVisualSubrows(row.notes);

  return (
    <div
      className={cn(
        'relative flex flex-col gap-4 sm:gap-6 p-4 rounded-xl border shadow-xl transition-[opacity,transform] duration-300',
        variant === 'active'
          ? 'bg-card/85 backdrop-blur-md border-primary/50 border-2 ring-1 ring-primary/20'
          : 'bg-card/55 backdrop-blur-sm border-border/70 border-dashed opacity-90'
      )}
    >
      {showPlayheadMarker && (
        <div
          className="absolute top-0 left-3 right-3 h-1 rounded-full bg-primary shadow-[0_0_12px_hsl(var(--primary))]"
          aria-hidden
        />
      )}
      {variant === 'preview' && (
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground -mt-1 mb-1">Järgmine rida (eelvaade)</p>
      )}
      {subRows.map((subRow, subIdx) => (
        <div
          key={subIdx}
          className={cn(
            'flex items-center justify-center gap-3 sm:gap-5 md:gap-6 overflow-x-auto overflow-y-hidden w-full max-w-full px-2 scrollbar-hide',
            subRows.length === 2 && subIdx === 0 && 'border-b border-border/50 pb-4'
          )}
        >
          {subRow.map((n, localIndex) => {
            const globalIndex = row.startIndex + subIdx * NOTES_PER_VISUAL_ROW + localIndex;
            const isActive = globalIndex === activeNoteIndex;
            const isPlayed = hasNoteStarted(globalIndex);
            const isUpcoming = !isPlayed && !isActive;
            const { width: slotW, height: slotH } = noteSlotDimensionsFromDuration(n.duration, {
              baseHeightPx: 44,
            });
            const labelSize = Math.min(slotW, slotH);

            if (isPause(n)) {
              return (
                <div
                  key={`pause-${globalIndex}`}
                  data-note-index={globalIndex}
                  className={cn(
                    'relative flex items-center justify-center rounded-lg transition-all duration-300 select-none flex-shrink-0 border-2 border-dashed',
                    'bg-muted/60 border-muted-foreground/50',
                    isActive && 'ring-4 ring-foreground shadow-xl z-20 scale-110 border-foreground bg-muted brightness-110',
                    isPlayed && !isActive && 'opacity-40',
                    isUpcoming && 'opacity-60'
                  )}
                  style={{ width: slotW, height: slotH }}
                >
                  <Pause
                    className="text-muted-foreground shrink-0"
                    style={{ width: labelSize * 0.38, height: labelSize * 0.38 }}
                  />
                </div>
              );
            }

            const noteName = noteToColorNote(n.note);
            const shape = noteToOctaveShape(n.note, octaveShapeMode);
            const clipTri = 'polygon(50% 6%, 94% 88%, 6% 88%)';
            return (
              <div
                key={`${n.note}-${globalIndex}`}
                data-note-index={globalIndex}
                data-octave-shape={shape}
                className={cn(
                  'relative flex items-center justify-center transition-all duration-300 select-none flex-shrink-0',
                  shape === 'oval' && 'rounded-full',
                  shape === 'rect' && 'rounded-xl',
                  shape === 'tri' && 'rounded-none',
                  NOTE_COLOR_CLASSES[noteName],
                  isActive &&
                    'ring-4 ring-foreground shadow-xl z-20 scale-125 brightness-125 drop-shadow-[0_0_12px_rgba(255,255,255,0.5)]',
                  isPlayed && !isActive && 'opacity-40 scale-90',
                  isUpcoming && 'opacity-60 scale-95'
                )}
                style={{
                  width: slotW,
                  height: slotH,
                  clipPath: shape === 'tri' ? clipTri : undefined,
                }}
              >
                <span
                  className={cn(
                    'font-display font-bold text-foreground/90 select-none z-[1]',
                    shape === 'tri' && 'pt-[12%]',
                    isActive && 'text-foreground'
                  )}
                  style={{ fontSize: `${Math.max(11, Math.round(labelSize * 0.38))}px` }}
                >
                  {getNoteLabel(n.note, useSolfège)}
                </span>
                {isActive && shape === 'oval' && (
                  <span className="absolute inset-0 rounded-full animate-ping opacity-30 bg-white/70 pointer-events-none" />
                )}
                {isActive && shape === 'rect' && (
                  <span className="absolute inset-0 rounded-xl animate-ping opacity-30 bg-white/70 pointer-events-none" />
                )}
                {isActive && shape === 'tri' && (
                  <span
                    className="absolute inset-0 animate-ping opacity-25 bg-white/60 pointer-events-none"
                    style={{ clipPath: clipTri }}
                  />
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};
