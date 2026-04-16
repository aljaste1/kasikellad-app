import React, { useState, useCallback, memo } from 'react';
import { playBellNote, EXTENDED_HAND_BELL_NOTES, NOTE_COLOR_CLASSES, noteToColorNote } from '@/lib/audio';
import { cn, getNoteLabel } from '@/lib/utils';

const BELL_NOTES = EXTENDED_HAND_BELL_NOTES.map((note) => ({
  note,
  name: noteToColorNote(note),
}));

interface HandbellSetProps {
  highlightedNote?: string | null;
  onBellClick?: (note: string) => void;
  useSolfège?: boolean;
  /** Kui true: ainult visuaal (nt video laulu juures – ei dubleeri sünteeskella) */
  silent?: boolean;
}

const HandbellSetComponent: React.FC<HandbellSetProps> = ({
  highlightedNote,
  onBellClick,
  useSolfège = false,
  silent = false,
}) => {
  const [ringingBell, setRingingBell] = useState<string | null>(null);

  const handleClick = useCallback(
    (note: string) => {
      if (!silent) {
        playBellNote(note);
      }
      setRingingBell(note);
      setTimeout(() => setRingingBell(null), 600);
      onBellClick?.(note);
    },
    [onBellClick, silent]
  );

  return (
    <div className="flex flex-wrap items-end justify-center gap-1.5 sm:gap-2 md:gap-2.5 py-4 sm:py-6 max-w-5xl mx-auto px-1">
      {BELL_NOTES.map(({ note, name }) => {
        const isHighlighted = highlightedNote === note;
        const isRinging = ringingBell === note;

        return (
          <button
            key={note}
            onClick={() => handleClick(note)}
            className={cn(
              'group flex flex-col items-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isHighlighted && 'scale-110'
            )}
          >
            {/* Bell body */}
            <div
              className={cn(
                'relative flex items-center justify-center rounded-t-full transition-transform duration-200',
                'w-8 h-11 sm:w-9 sm:h-12 md:w-10 md:h-14',
                NOTE_COLOR_CLASSES[name],
                'bell-shadow',
                'hover:scale-105 active:scale-95',
                isRinging && 'animate-bell-ring',
                isHighlighted && 'ring-4 ring-foreground/20 scale-110'
              )}
              style={{
                borderBottomLeftRadius: '40%',
                borderBottomRightRadius: '40%',
              }}
            >
              {/* Bell handle */}
              <div className="absolute -top-3 w-4 h-3 bg-foreground/30 rounded-t-full" />
              <span className="text-[10px] sm:text-xs md:text-sm font-display font-bold text-foreground/80 select-none mt-1.5 leading-tight text-center px-0.5">
                {getNoteLabel(note, useSolfège)}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
};

const HandbellSet = memo(HandbellSetComponent);
HandbellSet.displayName = 'HandbellSet';
export default HandbellSet;
