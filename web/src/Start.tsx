import type { CSSProperties } from "react";
import calls from "./calls.json";
import { Microphone, Play, Wordmark } from "./marks";
import { firstVisit, useMegabytes } from "./models";
import { Range } from "./Range";
import { commonest, counted, type Reports } from "./reports";
import { hills, silhouette } from "./ridge";
import { clock, named } from "./summary";
import type { Example, Phase } from "./useCall";

const TOTAL = MODELS.megabytes;

function noteFor(phase: Phase, megabytes: number): string {
  if (phase === "asking") return "Przeglądarka zapyta o mikrofon. Wybierz „Zezwól”.";
  if (phase === "ready") return firstVisit && !megabytes ? `Za pierwszym razem strona pobierze ${TOTAL} MB. Potem działa od razu.` : "";
  if (!megabytes) return "Wczytuję rozpoznawanie mowy.";
  return megabytes < TOTAL ? "Pobieram rozpoznawanie mowy. Tylko za pierwszym razem." : "Pobrane. Jeszcze chwila na przygotowanie.";
}

function Horizon({ outline, drawn }: { outline: number[]; drawn: number }) {
  const heights = outline.map((value) => value / 100);
  return (
    <svg className="horizon" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className="far" d={silhouette(hills(heights, 5).map((height) => height * 0.94), 100, 100)} />
      <path
        className="near"
        d={silhouette(heights.map((height) => height * 0.86), 100, 100)}
        style={{ "--drawn": drawn } as CSSProperties}
      />
    </svg>
  );
}

interface Props {
  phase: Phase;
  problem: string;
  reports?: Reports;
  onListen: () => void;
  onExample: (example: Example) => void;
}

export function Start({ phase, problem, reports, onListen, onExample }: Props) {
  const megabytes = Math.min(useMegabytes(), TOTAL);
  const arriving = phase === "loading" && megabytes > 0;
  const drawn = arriving ? (megabytes / TOTAL) * calls.length : calls.length;
  const known = reports && reports.reports > 0 ? reports : undefined;
  const habits = known ? commonest(known) : [];
  return (
    <main>
      <div className="start">
        <header className="bar">
          <Wordmark />
        </header>
        <h1>Brzmi fałszywie?</h1>
        <div className="lead">
          <p>Włącz głośnik i połóż telefon obok tego urządzenia. Ringtrue słucha rozmowy i mówi, kiedy się rozłączyć.</p>
          <div>
            <button className="listen" onClick={onListen}>
              <Microphone />
              Słuchaj rozmowy
            </button>
            {problem ? (
              <p className="note" role="alert">
                {problem}
              </p>
            ) : (
              <p className="note" role="status">
                {noteFor(phase, megabytes)}
              </p>
            )}
            {arriving && (
              <p className="arriving">
                <progress value={megabytes} max={TOTAL} aria-label="Pobieranie rozpoznawania mowy" />
                <span aria-hidden="true">
                  {megabytes} z {TOTAL} MB
                </span>
              </p>
            )}
          </div>
        </div>
        <section className="examples">
          <h2>Nie masz teraz rozmowy? Włącz przykład.</h2>
          <ul>
            {calls.map((call, place) => (
              <li key={call.id}>
                <button onClick={() => onExample(call)}>
                  <span className="name">
                    <Play />
                    {call.name}
                  </span>
                  <span className="time">{clock(call.seconds)}</span>
                  <Horizon outline={call.outline} drawn={Math.min(1, Math.max(0, drawn - place))} />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <footer className="ground">
          <p>Dźwięk i tekst rozmowy zostają w tej przeglądarce. Nic nie jest nagrywane.</p>
          {known && <a href="#zgloszenia">Za kogo podają się oszuści</a>}
        </footer>
      </div>
      {known && (
        <section className="reports" id="zgloszenia">
          <h2>Za kogo podają się oszuści</h2>
          <p>
            {counted(known.reports)} z ostatnich {known.days} dni.
            {habits.length > 0 && ` Najczęściej rozmówca ${named(habits)}.`}
          </p>
          <Range reports={known} />
          <footer className="ground">
            <p>Zgłaszają to osoby, które korzystają z Ringtrue. Nikt nie sprawdza, czy mają rację.</p>
          </footer>
        </section>
      )}
    </main>
  );
}
