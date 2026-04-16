import React from 'react';
import { Song } from '@/lib/songs';
import { cn } from '@/lib/utils';
import { Music, Star, Trash2, Pencil } from 'lucide-react';

interface SongCardProps {
  song: Song;
  onClick: () => void;
  onDelete?: () => void;
  onEdit?: () => void;
}

const difficultyConfig = {
  lihtne: { stars: 1, label: 'Lihtne', className: 'bg-bell-f/20 text-bell-f' },
  keskmine: { stars: 2, label: 'Keskmine', className: 'bg-bell-d/20 text-bell-d' },
  raske: { stars: 3, label: 'Raske', className: 'bg-bell-c/20 text-bell-c' },
};

const SongCard: React.FC<SongCardProps> = ({ song, onClick, onDelete, onEdit }) => {
  const diff = difficultyConfig[song.difficulty];

  return (
    <div className={cn(
      'group relative w-full text-left rounded-xl p-5 bg-card border border-border',
      'transition-all duration-300 hover:bell-shadow hover:scale-[1.02] hover:border-primary/20',
      'animate-fade-in-up'
    )}>
      <button
        onClick={onClick}
        className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
      >
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center group-hover:bg-primary/10 transition-colors">
              <Music className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
            <div>
              <h3 className="font-display font-bold text-foreground text-lg leading-tight">{song.title}</h3>
              <p className="text-sm text-muted-foreground mt-0.5">{song.description}</p>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className={cn('inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold', diff.className)}>
            {Array.from({ length: diff.stars }).map((_, i) => (
              <Star key={i} className="h-3 w-3 fill-current" />
            ))}
            {diff.label}
          </span>
          <span className="text-xs text-muted-foreground">{song.notes.length} nooti</span>
        </div>
        {song.tags && song.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-3">
            {song.tags.map(tag => (
              <span key={tag} className="px-2 py-0.5 rounded-md bg-secondary/50 text-secondary-foreground text-[10px] font-medium border border-border/50">
                {tag}
              </span>
            ))}
          </div>
        )}
      </button>
      {(onEdit || onDelete) && (
        <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {onEdit && (
            <button
              onClick={(e) => { e.stopPropagation(); onEdit(); }}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
              title="Muuda"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              title="Kustuta"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default SongCard;
