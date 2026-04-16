# Käsikellad (loput66-app)

Interaktiivne käsikellade õpperakendus HEV-õpilaste toetamiseks digilahendustega. Liikuv noodivisualisatsioon, värvikoodid ja heliline tagasiside.

**Projekt:** `loput66-app` (npm `package.json` nimi). Kohalik kaust võid GitHubis nimetada samuti `loput66-app`.

## Funktsioonid

- **Vaba mäng** – klõpsa kelladele ja kuula helisid
- **Laulude nimekiri** – kohandatud laulud (lisa omi läbi redaktori)
- **Otsing ja sildid** – filtreeri laule pealkirja või sildi järgi
- **Kohandatud laulud** – loo oma laule, lisa noote kellade kaudu
- **Taustavideo** – lisa laulule taustavideo (kuni 100 MB)
- **Tempo reguleerimine** – 0.5× kuni 1.25× (aeglane tempo õppijatele)
- **Nootide värvikoodid** – iga noot (C–B) oma värviga
- **Eesti keel** – kogu kasutajaliides eesti keeles

## Tehnoloogia

- **Vite** + **React** + **TypeScript**
- **Tailwind CSS** + minimaalne UI (button, input, label, tooltip, sonner)
- **IndexedDB** (videod), **localStorage** (kohandatud laulud)
- **Web Audio API** (kellahelid)

## Käivitamine

```bash
npm install
npm run dev
```

Rakendus avaneb tavaliselt aadressil http://localhost:8080

## Build

```bash
npm run build
```

## Kontrollid

```bash
npm run test   # Vitest
npm run lint   # ESLint
```

## Projekti struktuur

```
src/
├── components/     # SongPlayer, SongEditor, HandbellSet, SongCard, UI
├── lib/           # songs.ts, audio.ts, videoStore.ts
├── pages/         # Index
└── App.tsx
```
