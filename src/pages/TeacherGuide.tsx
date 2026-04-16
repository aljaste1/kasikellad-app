import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { TEACHER_FEEDBACK_FORM_URL } from '@/lib/teacherConfig';
import { TEACHER_FEEDBACK_FORM_INTRO } from '@/lib/teacherFeedbackQuestions';
import { ArrowLeft, ExternalLink, ClipboardList } from 'lucide-react';

/** Avalik testimis- / tootmiskeskkond (alamteel juurutatud build). */
const PROD_APP_BASE = 'https://loovnoor.ee/loput66-app';
const PROD_TEACHER_URL = `${PROD_APP_BASE}/opetajale`;

const TeacherGuide: React.FC = () => {
  const hasFormLink = Boolean(TEACHER_FEEDBACK_FORM_URL?.trim());

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="container max-w-3xl mx-auto flex items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/" className="gap-1">
              <ArrowLeft className="h-4 w-4" />
              Avaleht
            </Link>
          </Button>
          <h1 className="font-display font-bold text-lg">Õpetajale</h1>
        </div>
      </header>

      <main className="container max-w-3xl mx-auto px-4 py-8 space-y-10 pb-16">
        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold text-foreground">Mis see rakendus on?</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Käsikellad</strong> on veebirakendus käsikellade harjutamiseks: saab vabalt kellasid kuulata,
            valida (või luua) laule ning mängida neid noodijoonisega. Võimalik on lisada taustavideo ja sünkroonida noodid videoga.
           P.S. See on arenduses olev testversioon – tänud, et proovid ja annad tagasisidet.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold text-foreground">Enne alustamist (tehniline)</h2>
          <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1.5 leading-relaxed">
            <li>
              Eelistatud brauserid: <strong className="text-foreground">Chrome</strong> või <strong className="text-foreground">Edge</strong> (uuemad versioonid).
            </li>
            <li>
              Heli töötab pärast kasutaja tegevust: tee esmalt üks klõps mõnele nupule või kellale, siis peaks süntees käima.
            </li>
            <li>Oma loodud laulud ja laaditud videod säilitatakse <strong className="text-foreground">sinu brauseris ja seadmes</strong> (localStorage / IndexedDB) – teises arvutis neid automaatselt praegu ei näe.</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold text-foreground">Lühijuhend sammude kaupa</h2>
          <ol className="list-decimal pl-5 text-sm text-muted-foreground space-y-3 leading-relaxed">
            <li>
              <strong className="text-foreground">Avaleht</strong> – alt saab vabalt klõpsata kellade helisid; võimalik vahetada noodinimesid (C D E ↔ Do Re Mi).
            </li>
            <li>
              <strong className="text-foreground">Alusta õppimist</strong> – avaneb laulude nimekiri. Vajuta laulul, et <strong className="text-foreground">mängida</strong> seda (noodid, tempo, videoga laulul video taust).
            </li>
            <li>
              <strong className="text-foreground">Lisa laul</strong> – avaneb redaktor: klõpsatavad noodid ja pausid, võimalik määrata järjekord, algusaeg ja kestus; soovi korral <strong className="text-foreground">video</strong> fail ja „video ajajoon“ nootide jaoks video sekundite järgi.
            </li>
            <li>
              Suuremal ekraanil võib redaktoris video ja noodijada <strong className="text-foreground">kõrvuti</strong> olla; all on noodijoone eelvaade ja punane joon näitab video hetke.
            </li>
          </ol>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold text-foreground">Kuidas testida (üldine juhend)</h2>
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground leading-relaxed space-y-2">
            <p>
              <strong className="text-foreground">Tootmise testimine:</strong> ava brauseris rakendus aadressil{' '}
              <a
                href={`${PROD_APP_BASE}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-medium underline underline-offset-2"
              >
                {PROD_APP_BASE}/
              </a>
              . Sellele juhendile pääsed avalehelt lingi „Õpetajale“ kaudu või otse{' '}
              <a
                href={PROD_TEACHER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-medium underline underline-offset-2 inline-flex items-center gap-1"
              >
                {PROD_TEACHER_URL}
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
              </a>
              .
            </p>
            <p className="text-xs opacity-90">
              Kopeeritav otsetee õpetaja lehele: <code className="text-[11px] bg-background/80 px-1.5 py-0.5 rounded">{PROD_TEACHER_URL}</code>
            </p>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Allpool on <strong className="text-foreground">kontrollnimekiri</strong>, mida võid läbi käia oma tempos — pole vaja midagi käsurealt
            käivitada. Eesmärk on veenduda, et põhifunktsioonid sinu brauseris loogiliselt töötavad ja leiad üles, mis võiks veel segada õppijat või
            õpetajat. Kui miski ei käitu ootuspäraselt, kirjelda see hiljem tagasisides (milline brauser, mis samm, mis juhtus).
          </p>
          <h3 className="font-display text-sm font-semibold text-foreground pt-1">Enne kontrolli</h3>
          <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1.5 leading-relaxed">
            <li>Kasuta eelistatult <strong className="text-foreground">Chrome</strong> või <strong className="text-foreground">Edge</strong>.</li>
            <li>
              Enne heli kontrolli tee brauseris <strong className="text-foreground">üks klõps</strong> rakenduse sees (nt kell või nupp), et heli ei
              jääks vaiksesse blokeeringusse.
            </li>
          </ul>
          <h3 className="font-display text-sm font-semibold text-foreground pt-2">Kontrollnimekiri</h3>
          <ol className="list-decimal pl-5 text-sm text-muted-foreground space-y-2.5 leading-relaxed">
            <li>
              <strong className="text-foreground">Avaleht:</strong> mängi mõnda kella; vaheta noodinimede režiimi (C D E ↔ Do Re Mi), kui see on
              nähtav. Kas nupud ja heli reageerivad kohe?
            </li>
            <li>
              <strong className="text-foreground">Laulu esitus:</strong> ava olemasolev laul, vajuta esitus. Kas noodijoonisel liigub aktiivne rida ja
              järgmise rea eelvaade paistab mõistlik? Proovi <strong className="text-foreground">pausi ja jätkamist</strong>, vajadusel{' '}
              <strong className="text-foreground">tempot</strong> (kui vastavad nupud on näha).
            </li>
            <li>
              <strong className="text-foreground">Oktavi kujud (valikuline):</strong> kui esituses on nupp „Oktavi kujud“, lülita see sisse ja välja.
              Kas madalam oktav paistab ristkülikuna, keskmine ovaalina ja kõrgem kolmnurgana ning legend selgitab seda?
            </li>
            <li>
              <strong className="text-foreground">Navigatsioon:</strong> mine tagasi avalehele või teise vaatesse ja kontrolli, kas pooleli jäänud
              esitus <strong className="text-foreground">peatub</strong> loogiliselt (või ei jää heli taustale piiluma).
            </li>
            <li>
              <strong className="text-foreground">Redaktor:</strong> lisa lühike testlaul (mõned noodid ja paus). Salvesta, mine tagasi nimekirja ja
              <strong className="text-foreground"> mängi uut laulu</strong>. Kas kuuled õiget järjekorda?
            </li>
            <li>
              <strong className="text-foreground">Video (kui kasutad):</strong> lisa testvideo ühele laulule või kasuta videoga näidet. Kas video käivitus
              pärast kasutaja klõpsu; kas noodijoonise punane/video rida liigub koos pildiga mõistlikult?
            </li>
            <li>
              <strong className="text-foreground">Pärast värskendamist:</strong> tee lehel värskendus (F5). Kas loodud laulud <strong className="text-foreground">säilivad</strong> samas brauseris —
              ja kas sa mõistad, et teises seadmes need automaatselt ei ilmu?
            </li>
          </ol>
          <p className="text-sm text-muted-foreground leading-relaxed border-l-2 border-border pl-3">
            Märgi üles: mis sammus tekkis küsimus, kas see kordub alati, ja kas olid erilised sisendid (väga pikk laul, teine failitüüp jne). See
            muudab tagasiside põhjal arendajale arusaadavaks.
          </p>
        </section>

        <section className="rounded-xl border border-primary/30 bg-primary/5 p-5 space-y-4">
          <div className="flex items-start gap-2">
            <ClipboardList className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div className="space-y-2 min-w-0">
              <h2 className="font-display text-xl font-bold text-foreground">Käsikellad – õpetajate tagasiside</h2>
              <p className="text-sm text-muted-foreground leading-relaxed border-l-2 border-primary/40 pl-3">
                {TEACHER_FEEDBACK_FORM_INTRO}
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Sinu märkused aitavad määrata, mida täiendada. Palun kirjelda ausalt nii head kui segast kogemust.
              </p>
              {hasFormLink ? (
                <Button asChild className="mt-2">
                  <a href={TEACHER_FEEDBACK_FORM_URL} target="_blank" rel="noopener noreferrer" className="gap-2 inline-flex">
                    Ava tagasiside küsimustik
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
              ) : (
                <p className="text-xs text-amber-800 dark:text-amber-200/90 bg-amber-100/80 dark:bg-amber-950/50 rounded-md px-3 py-2 border border-amber-200/80 dark:border-amber-900">
                  Veebivormi link pole veel seadistatud. Arendaja saab lisada URL-i päises faili{' '}
                  <code className="text-[11px] bg-background/80 px-1 rounded">src/lib/teacherConfig.ts</code> muutujale{' '}
                  <code className="text-[11px] bg-background/80 px-1 rounded">TEACHER_FEEDBACK_FORM_URL</code>.
                  Seniks võid vastused näiteks e-postiga saata.
                </p>
              )}
            </div>
          </div>
        </section>

        <p className="text-xs text-muted-foreground text-center">
          Aitäh, et aitad rakendust paremaks muuta.
        </p>
      </main>
    </div>
  );
};

export default TeacherGuide;
