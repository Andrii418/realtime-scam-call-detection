import calls from "./calls.json";
import { Microphone, Play, Wordmark } from "./marks";
import { hills, silhouette } from "./ridge";
import { clock } from "./summary";
import type { Example, Phase } from "./useCall";

const NOTES: Partial<Record<Phase, string>> = {
  loading: "Wczytuję rozpoznawanie mowy. Pierwszy raz trwa dłużej.",
  asking: "Przeglądarka zapyta o mikrofon. Wybierz „Zezwól”.",
};

function Horizon({ outline }: { outline: number[] }) {
  const heights = outline.map((value) => value / 100);
  return (
    <svg className="horizon" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className="far" d={silhouette(hills(heights, 5).map((height) => height * 0.94), 100, 100)} />
      <path d={silhouette(heights.map((height) => height * 0.86), 100, 100)} />
    </svg>
  );
}

interface Props {
  phase: Phase;
  problem: string;
  onListen: () => void;
  onExample: (example: Example) => void;
}

export function Start({ phase, problem, onListen, onExample }: Props) {
  const ready = phase === "ready";
  return (
    <main className="start">
      <header className="bar">
        <Wordmark />
      </header>
      <h1>Brzmi fałszywie?</h1>
      <div className="lead">
        <p>Włącz głośnik i połóż telefon obok. Ringtrue słucha rozmowy i mówi, kiedy się rozłączyć.</p>
        <div>
          <button className="listen" disabled={!ready} onClick={onListen}>
            <Microphone />
            Słuchaj rozmowy
          </button>
          {problem ? (
            <p className="note" role="alert">
              {problem}
            </p>
          ) : (
            <p className={`note ${phase}`} role="status">
              {NOTES[phase]}
            </p>
          )}
        </div>
      </div>
      <section className="examples">
        <h2>Nie masz teraz rozmowy? Włącz przykład.</h2>
        <ul>
          {calls.map((call) => (
            <li key={call.id}>
              <button disabled={!ready} onClick={() => onExample(call)}>
                <span className="name">
                  <Play />
                  {call.name}
                </span>
                <span className="time">{clock(call.seconds)}</span>
                <Horizon outline={call.outline} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <footer className="ground">
        <p>Dźwięk i tekst zostają w tej przeglądarce. Nic nie jest nagrywane ani wysyłane.</p>
      </footer>
    </main>
  );
}
