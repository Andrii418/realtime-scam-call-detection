import { useCallback, useEffect, useRef, useState } from "react";
import calls from "./calls.json";
import { Listener, type Heard, type Score } from "./listener";
import type { Tape } from "./ridge";
import type { Ears } from "./speech";

export type Phase = "loading" | "failed" | "ready" | "asking" | "listening" | "ended";
export type Example = (typeof calls)[number];

export interface Line extends Heard {
  from: number;
  to: number;
}

interface Tools {
  score: Score;
  speech: typeof import("./speech");
}

const QUIET = 0.004;
const PATIENCE = 8;
const LAST_LOOK = 2600;

let tools: Promise<Tools> | undefined;

async function prepare(): Promise<Tools> {
  const [detector, speech] = await Promise.all([import("./detector"), import("./speech")]);
  const [score] = await Promise.all([detector.fetchDetector(), speech.loadSpeech()]);
  return { score, speech };
}

function explain(error: unknown): string {
  if (!navigator.mediaDevices) return "Mikrofon działa tylko na stronie z adresem https albo na tym samym komputerze.";
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") {
    return "Przeglądarka nie ma zgody na mikrofon. Kliknij ikonę obok adresu strony, zezwól na mikrofon i spróbuj jeszcze raz.";
  }
  if (name === "NotFoundError") return "Nie widzę mikrofonu. Podłącz go i spróbuj jeszcze raz.";
  if (name === "NotReadableError") return "Mikrofonu używa inny program. Zamknij go i spróbuj jeszcze raz.";
  return "Nie udało się włączyć dźwięku. Spróbuj jeszcze raz.";
}

export function useCall() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [problem, setProblem] = useState("");
  const [example, setExample] = useState<Example>();
  const [lines, setLines] = useState<Line[]>([]);
  const [partial, setPartial] = useState("");
  const [quiet, setQuiet] = useState(false);
  const [tape, setTape] = useState<Tape>({ levels: [], step: 0.1 });
  const turn = useRef(0);
  const stop = useRef<() => void>(undefined);

  useEffect(() => {
    tools ??= prepare();
    tools.then(
      () => setPhase("ready"),
      () => {
        setProblem("Nie udało się wczytać rozpoznawania mowy. Sprawdź połączenie i odśwież stronę.");
        setPhase("failed");
      },
    );
  }, []);

  useEffect(() => {
    if (phase !== "listening" || !("wakeLock" in navigator)) return;
    const lock = navigator.wakeLock.request("screen").catch(() => undefined);
    return () => void lock.then((held) => held?.release());
  }, [phase]);

  const begin = useCallback(async (chosen?: Example) => {
    turn.current += 1;
    const mine = turn.current;
    const current = () => mine === turn.current;
    const recorded: Tape = { levels: [], step: 0.1 };
    setProblem("");
    setExample(chosen);
    setLines([]);
    setPartial("");
    setQuiet(false);
    setTape(recorded);
    setPhase(chosen ? "listening" : "asking");
    const { score, speech } = await tools!;
    const listener = new Listener(score);
    let work = Promise.resolve();
    let silence = 0;
    const ears: Ears = {
      partial: (text) => {
        if (current()) setPartial(text);
      },
      sentence: (text, from, to) => {
        if (!current()) return;
        setPartial("");
        work = work.then(async () => {
          const heard = await listener.hear(text);
          if (current()) setLines((earlier) => [...earlier, { ...heard, from, to }]);
        });
      },
      sound: (loudness, seconds) => {
        recorded.step = seconds;
        recorded.levels.push(loudness);
        silence = loudness > QUIET ? 0 : silence + seconds;
        if (!chosen && current()) setQuiet(silence > PATIENCE);
      },
    };
    const over = () =>
      setTimeout(() => {
        if (current()) setPhase("ended");
      }, LAST_LOOK);
    try {
      const end = chosen
        ? await speech.playCall(`/calls/${chosen.id}.mp3`, ears, over)
        : await speech.listenToMicrophone(ears);
      if (!current()) return end();
      stop.current = end;
      setPhase("listening");
    } catch (error) {
      if (!current()) return;
      setProblem(explain(error));
      setPhase("ready");
    }
  }, []);

  const finish = useCallback(() => {
    stop.current?.();
    stop.current = undefined;
    setPhase("ended");
  }, []);

  const again = useCallback(() => {
    turn.current += 1;
    setPhase("ready");
  }, []);

  return { phase, problem, example, lines, partial, quiet, tape, begin, finish, again };
}
