import { Wordmark } from "./marks";
import { Panorama } from "./Panorama";
import type { Reports } from "./reports";
import type { Pin, Tape } from "./ridge";
import { Share } from "./Share";
import { clock, NAMES, stepsFor, summary } from "./summary";
import { afterCall, REASONS, STEPS } from "./texts";
import type { Example, Line } from "./useCall";
import type { State } from "./verdict";

interface Props {
  state: State;
  lines: Line[];
  tape: Tape;
  pins: Pin[];
  example?: Example;
  reports?: Reports;
  onReports: (reports: Reports) => void;
  onAgain: () => void;
}

export function Report({ state, lines, tape, pins, example, reports, onReports, onAgain }: Props) {
  const found = state === "calm" ? [] : summary(lines);
  const tricks = found.map(({ trick }) => trick);
  const steps = stepsFor(state, tricks);
  const seconds = tape.levels.length * tape.step;
  const { ending, closing } = afterCall(state, lines.length > 0);
  return (
    <main className={`report ${state}`}>
      <section className="ending">
        <header className="bar">
          <Wordmark />
          <p>{example?.name ?? "Rozmowa z mikrofonu"}</p>
        </header>
        <h1>{ending}</h1>
        <div className="closing">
          <p>{closing}</p>
          {steps.length > 0 && (
            <section>
              <h2>Co zrobić teraz</h2>
              <ol>
                {steps.map((step) => (
                  <li key={step}>{STEPS[step]}</li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <Panorama tape={tape} pins={pins} state={state} span={Math.max(seconds, 1)} live={false} />
        <footer className="ground">
          <time>{clock(seconds)}</time>
          <nav>
            {tricks.length > 0 && <a href="#zgloszenie">Zgłoś</a>}
            <button onClick={onAgain}>Nowa rozmowa</button>
          </nav>
        </footer>
      </section>
      {tricks.length > 0 && <Share {...{ tricks, reports, onReports }} example={Boolean(example)} />}
      {found.length > 0 && (
        <section className="tricks">
          <h2>Sztuczki z tej rozmowy</h2>
          <ul>
            {found.map(({ trick, quotes }) => (
              <li key={trick}>
                <h3>{NAMES.get(trick)}</h3>
                <p>{REASONS[trick]}</p>
                <ul>
                  {quotes.map(({ text, from }) => (
                    <li key={from}>
                      <time>{clock(from)}</time>
                      <q>{text}</q>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      {lines.length > 0 && (
        <section className="record">
          <details>
            <summary>Cały zapis rozmowy</summary>
            <ol>
              {lines.map(({ text, from }, place) => (
                <li key={place}>
                  <time>{clock(from)}</time>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          </details>
          <p>Zapis jest tylko na tym ekranie. Zniknie, gdy zaczniesz nową rozmowę albo zamkniesz stronę.</p>
        </section>
      )}
    </main>
  );
}
