import { useEffect, useState } from "react";
import { Wordmark } from "./marks";
import { Panorama } from "./Panorama";
import type { Pin, Tape } from "./ridge";
import { clock, named } from "./summary";
import { duringCall } from "./texts";
import type { Example, Line } from "./useCall";
import type { State } from "./verdict";

interface Props {
  state: State;
  raised: boolean;
  lines: Line[];
  partial: string;
  quiet: boolean;
  tape: Tape;
  pins: Pin[];
  example?: Example;
  onFinish: () => void;
}

function Clock({ tape }: { tape: Tape }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(tape.levels.length * tape.step), 250);
    return () => clearInterval(timer);
  }, [tape]);
  return <time>{clock(seconds)}</time>;
}

export function Live({ state, raised, lines, partial, quiet, tape, pins, example, onFinish }: Props) {
  const tricks = raised ? [...new Set(lines.flatMap((line) => line.tricks))] : [];
  const { word, advice } = duringCall(state, lines.length > 0, quiet);
  return (
    <main className={`live ${state}`}>
      <header className="bar">
        <Wordmark />
        <p>{example?.name ?? "Słucham przez mikrofon"}</p>
      </header>
      <h1 className="word" aria-live="assertive">
        <span key={word}>{word}</span>
      </h1>
      <section className="advice">
        <p role="status">{advice}</p>
        {tricks.length > 0 && <p className="why">Rozmówca {named(tricks)}.</p>}
      </section>
      <div className="talk">
        <ol>
          {lines.map((line, place) => (
            <li key={place}>
              {raised && line.tricks.length > 0 ? (
                <>
                  <mark>{line.text}</mark>
                  <b>{named(line.tricks)}</b>
                </>
              ) : (
                line.text
              )}
            </li>
          ))}
          {partial && <li className="partial">{partial}</li>}
        </ol>
      </div>
      <Panorama tape={tape} pins={pins} state={state} span={example && example.seconds + 1} live />
      <footer className="ground">
        <Clock tape={tape} />
        <p>Nic nie jest nagrywane ani wysyłane.</p>
        <button onClick={onFinish}>{state === "hang_up" ? "Rozłączone. Co dalej?" : "Zakończ"}</button>
      </footer>
    </main>
  );
}
