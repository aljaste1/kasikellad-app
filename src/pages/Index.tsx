import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SONGS, Song } from '@/lib/songs';
import { deleteVideo } from '@/lib/videoStore';
import { usesOnlySimpleNotes } from '@/lib/utils';
import { warmupAudioContext } from '@/lib/audio';
import HandbellSet from '@/components/HandbellSet';
import SongCard from '@/components/SongCard';
import SongPlayer from '@/components/SongPlayer';
import SongEditor from '@/components/SongEditor';
import { Bell, Music2, Sparkles, Plus, Search, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type View = 'home' | 'play' | 'songs' | 'editor';

const CUSTOM_SONGS_KEY = 'kasikellad-custom-songs';
const SOLFEGE_KEY = 'kasikellad-use-solfège';

function loadCustomSongs(): Song[] {
  try {
    const data = localStorage.getItem(CUSTOM_SONGS_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

function saveCustomSongs(songs: Song[]) {
  localStorage.setItem(CUSTOM_SONGS_KEY, JSON.stringify(songs));
}

function loadSolfègePreference(): boolean {
  try {
    return localStorage.getItem(SOLFEGE_KEY) === 'true';
  } catch {
    return false;
  }
}

const Index: React.FC = () => {
  const [view, setView] = useState<View>('home');
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [customSongs, setCustomSongs] = useState<Song[]>(loadCustomSongs);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [simpleMode, setSimpleMode] = useState(false);
  const [useSolfège, setUseSolfège] = useState(loadSolfègePreference);

  useEffect(() => {
    const unlock = () => {
      warmupAudioContext();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, once: true });
    return () => window.removeEventListener('pointerdown', unlock, { capture: true });
  }, []);

  const allSongs = [...SONGS, ...customSongs];
  const allTags = Array.from(new Set(allSongs.flatMap(s => s.tags || []))).sort();
  let filteredSongs = allSongs
    .filter(s => selectedTag ? s.tags?.includes(selectedTag) : true)
    .filter(s => searchTerm ? s.title.toLowerCase().includes(searchTerm.toLowerCase()) : true);
  if (simpleMode) {
    filteredSongs = filteredSongs.filter(s => usesOnlySimpleNotes(s.notes));
  }

  const handleSaveSong = (song: Song) => {
    setCustomSongs(prev => {
      const existing = prev.findIndex(s => s.id === song.id);
      const updated = existing >= 0
        ? prev.map(s => s.id === song.id ? song : s)
        : [...prev, song];
      saveCustomSongs(updated);
      return updated;
    });
    setEditingSong(null);
    setView('songs');
  };

  const handleDeleteSong = async (songId: string) => {
    setCustomSongs(prev => {
      const updated = prev.filter(s => s.id !== songId);
      saveCustomSongs(updated);
      return updated;
    });
    // Delete associated video
    await deleteVideo(songId);
  };

  if (view === 'editor') {
    return <SongEditor onBack={() => { setEditingSong(null); setView('songs'); }} onSave={handleSaveSong} editSong={editingSong} />;
  }

  if (view === 'play' && selectedSong) {
    return <SongPlayer song={selectedSong} onBack={() => { setView('songs'); setSelectedSong(null); }} />;
  }

  if (view === 'songs') {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b bg-card/80 backdrop-blur-sm sticky top-0 z-10">
          <div className="container max-w-2xl mx-auto flex items-center justify-between px-4 py-3">
            <button onClick={() => setView('home')} className="text-muted-foreground hover:text-foreground transition-colors font-body">
              ← Avaleht
            </button>
            <h1 className="font-display font-bold text-lg">Laulud</h1>
            <Button variant="outline" size="sm" onClick={() => setView('editor')}>
              <Plus className="h-4 w-4 mr-1" />
              Lisa laul
            </Button>
          </div>
        </header>
        <main className="container max-w-2xl mx-auto px-4 py-8">
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Otsi laulu pealkirja järgi..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex overflow-x-auto pb-4 mb-2 -mx-4 px-4 gap-2 scrollbar-none flex-wrap">
            <button
              onClick={() => setSimpleMode((v) => !v)}
              className={`whitespace-nowrap px-3 py-1.5 rounded-full text-sm font-medium transition-colors border ${
                simpleMode
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:bg-accent"
              }`}
            >
              Lihtne (C–G)
            </button>
            <button
              onClick={() => setSelectedTag(null)}
              className={`whitespace-nowrap px-3 py-1.5 rounded-full text-sm font-medium transition-colors border ${
                selectedTag === null
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:bg-accent"
              }`}
            >
              Kõik
            </button>
            {allTags.map(tag => (
                <button
                  key={tag}
                  onClick={() => setSelectedTag(tag)}
                  className={`whitespace-nowrap px-3 py-1.5 rounded-full text-sm font-medium transition-colors border ${
                    selectedTag === tag
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:bg-accent"
                  }`}
                >
                  {tag}
                </button>
            ))}
          </div>
          <div className="grid gap-4">
            {filteredSongs.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Search className="h-8 w-8 mx-auto mb-3 opacity-40" />
                <p className="font-body">Laule ei leitud</p>
              </div>
            ) : filteredSongs.map((song, i) => (
              <div key={song.id} style={{ animationDelay: `${i * 100}ms` }}>
                <SongCard
                  song={song}
                  onClick={() => { setSelectedSong(song); setView('play'); }}
                  onDelete={song.id.startsWith('custom-') ? () => handleDeleteSong(song.id) : undefined}
                  onEdit={song.id.startsWith('custom-') ? () => { setEditingSong(song); setView('editor'); } : undefined}
                />
              </div>
            ))}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Hero */}
      <div
        className="relative flex flex-col items-center justify-center px-4 pt-16 pb-12"
        style={{ background: 'var(--hero-gradient)' }}
      >
        <div className="animate-gentle-float mb-6">
          <div className="w-20 h-20 rounded-2xl bg-card bell-shadow flex items-center justify-center">
            <Bell className="h-10 w-10 text-primary" />
          </div>
        </div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-foreground text-center mb-3">
          Käsikellad
        </h1>
        <p className="text-center text-muted-foreground font-body max-w-md text-base sm:text-lg mb-8">
          Interaktiivne käsikellade õpperakendus liikuva noodivisualisatsiooniga
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 flex-wrap">
          <button
            onClick={() => setView('songs')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-primary-foreground font-display font-bold transition-all hover:scale-105 bell-shadow"
          >
            <Music2 className="h-5 w-5" />
            Alusta õppimist
          </button>
          <Button variant="outline" size="lg" className="font-display font-semibold gap-2" asChild>
            <Link to="/opetajale">
              <GraduationCap className="h-5 w-5" />
              Õpetajale: juhend ja testimine
            </Link>
          </Button>
        </div>
      </div>

      {/* Free play section */}
      <div className="container max-w-2xl mx-auto px-4 py-10">
        <div className="text-center mb-4">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground font-display">
            <Sparkles className="h-4 w-4" />
            Vaba mäng
          </span>
          <p className="text-xs text-muted-foreground mt-1 mb-3">Klõpsa kelladele, et kuulata helisid</p>
          <button
            onClick={() => {
              setUseSolfège((v) => {
                const next = !v;
                localStorage.setItem(SOLFEGE_KEY, String(next));
                return next;
              });
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
              useSolfège
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card text-muted-foreground border-border hover:bg-accent"
            }`}
          >
            {useSolfège ? "Do Re Mi" : "C D E"}
          </button>
        </div>
        <div className="bg-card rounded-2xl p-4 soft-shadow border border-border">
          <HandbellSet useSolfège={useSolfège} />
        </div>
      </div>

      {/* Features */}
      <div className="container max-w-2xl mx-auto px-4 pb-16">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { icon: '🎵', title: 'Liikuv noodivisualisatsioon', desc: 'Noodid langevad sünkroonis muusikaga' },
            { icon: '🌈', title: 'Värvikoodid', desc: 'Iga noot oma värviga – C kuni B' },
            { icon: '📚', title: 'Raskusastmed', desc: 'Lihtne, keskmine, raske – igaühele sobiv' },
          ].map((f, i) => (
            <div
              key={i}
              className="bg-card rounded-xl p-5 border border-border text-center animate-fade-in-up"
              style={{ animationDelay: `${i * 150}ms` }}
            >
              <span className="text-2xl mb-2 block">{f.icon}</span>
              <h3 className="font-display font-bold text-sm mb-1">{f.title}</h3>
              <p className="text-xs text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Index;
