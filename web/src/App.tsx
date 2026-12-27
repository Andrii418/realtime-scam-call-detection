import { useCallback, useEffect, useRef, useState } from "react";
import calls from "./calls.json";
import { fetchDetector } from "./detector";
import { Listener, type Heard, type Score } from "./listener";
import rules from "./rules.json";
import { listenToMicrophone, loadSpeech, playCall } from "./speech";
import type { State } from "./verdict";

const STATES: Record<State, { name: string; advice: string }> = {
  calm: { name: "Spokojnie", advice: "Nic podejrzanego do tej pory." },
  caution: { name: "Uważaj", advice: "Ta rozmowa zaczyna przypominać oszustwo. Niczego nie podawaj i nie instaluj." },
  hang_up: { name: "Rozłącz się", advice: "Tak rozmawiają oszuści. Zakończ rozmowę i zadzwoń pod oficjalny numer banku lub policji." },
};

const NAMES = new Map(rules.tricks.map((trick) => [trick.id, trick.name]));

type Phase = "loading" | "ready" | "listening" | "failed";

export function App() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [problem, setProblem] = useState("");
  const [heard, setHeard] = useState<Heard[]>([]);
  const [partial, setPartial] = useState("");
  const detector = useRef<Score>(undefined);
  const stop = useRef<() => void>(undefined);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    Promise.all([fetchDetector(), loadSpeech()]).then(
      ([score]) => {
        detector.current = score;
        setPhase("ready");
      },
      () => {
        setProblem("Nie udało się wczytać modeli.");
        setPhase("failed");
      },
    );
  }, []);

  const begin = useCallback(async (start: (ears: Parameters<typeof listenToMicrophone>[0]) => Promise<() => void>) => {
    const listener = new Listener(detector.current!);
    setHeard([]);
    setPartial("");
    setProblem("");
    setPhase("listening");
    try {
      stop.current = await start({
        partial: setPartial,
        sentence: (text) => {
          setPartial("");
          queue.current = queue.current.then(async () => {
            const next = await listener.hear(text);
            setHeard((earlier) => [...earlier, next]);
          });
        },
      });
    } catch {
      setProblem("Nie udało się włączyć dźwięku. Sprawdź, czy przeglądarka ma zgodę na mikrofon.");
      setPhase("ready");
    }
  }, []);

  const finish = () => {
    stop.current?.();
    setPhase("ready");
  };

  const state = heard.at(-1)?.state ?? "calm";
  const used = [...new Set(heard.flatMap((sentence) => sentence.tricks))];

  return (
    <main>
      <h1>Ringtrue</h1>
      <p>Słucha rozmowy i ostrzega przed oszustem. Dźwięk nie opuszcza tego komputera.</p>

      <div className="controls">
        {phase === "listening" ? (
          <button onClick={finish}>Zakończ</button>
        ) : (
          <button disabled={phase !== "ready"} onClick={() => begin(listenToMicrophone)}>
            Słuchaj przez mikrofon
          </button>
        )}
        {calls.map((call) => (
          <button
            key={call.id}
            className="quiet"
            disabled={phase !== "ready"}
            onClick={() => begin((ears) => playCall(`/calls/${call.id}.mp3`, ears, () => setPhase("ready")))}
          >
            {call.name}
          </button>
        ))}
      </div>

      {phase === "loading" && <p role="status">Wczytuję rozpoznawanie mowy, za pierwszym razem trwa to chwilę.</p>}
      {problem && <p role="alert">{problem}</p>}

      <section className={`verdict ${state}`} aria-live="assertive">
        <strong>{STATES[state].name}</strong>
        <span>{STATES[state].advice}</span>
      </section>

      <ol className="transcript">
        {heard.map((sentence, place) => (
          <li key={place} className={sentence.tricks.length ? "marked" : undefined}>
            {sentence.text}
            {sentence.tricks.length > 0 && <em>{sentence.tricks.map((trick) => NAMES.get(trick)).join(", ")}</em>}
          </li>
        ))}
        {partial && <li className="partial">{partial}</li>}
      </ol>

      {phase === "ready" && state !== "calm" && used.length > 0 && (
        <section>
          <h2>W tej rozmowie</h2>
          <ul>
            {used.map((trick) => (
              <li key={trick}>{NAMES.get(trick)}</li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
