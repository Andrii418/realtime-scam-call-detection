import { useCallback, useEffect, useRef, useState } from "react";
import calls from "./calls.json";
import { Listener, type Heard } from "./listener";
import { firstVisit, loadTools } from "./models";
import type { Tape } from "./ridge";
import type { Ears } from "./speech";

export type Phase = "ready" | "loading" | "asking" | "listening" | "ended";
export type Example = (typeof calls)[number];

export interface Line extends Heard {
  from: number;
  to: number;
}

const QUIET = 0.004;
const PATIENCE = 8;
const LAST_LOOK = 2600;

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
  const [phase, setPhase] = useState<Phase>("ready");
  const [problem, setProblem] = useState("");
  const [example, setExample] = useState<Example>();
  const [lines, setLines] = useState<Line[]>([]);
  const [partial, setPartial] = useState("");
  const [quiet, setQuiet] = useState(false);
  const [tape, setTape] = useState<Tape>({ levels: [], step: 0.1 });
  const turn = useRef(0);
  const stop = useRef<() => void>(undefined);

  useEffect(() => {
    if (!firstVisit) loadTools().catch(() => undefined);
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
    setPhase("loading");
    const context = new AudioContext();
    void context.resume();
    const giveUp = (reason: string) => {
      void context.close();
      if (!current()) return;
      setProblem(reason);
      setPhase("ready");
    };
    const tools = await loadTools().catch(() => undefined);
    if (!tools || !current()) return giveUp("Nie udało się pobrać rozpoznawania mowy. Sprawdź połączenie i spróbuj jeszcze raz.");
    const { score, speech } = tools;
    setPhase(chosen ? "listening" : "asking");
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
        ? await speech.playCall(context, `/calls/${chosen.id}.mp3`, ears, over)
        : await speech.listenToMicrophone(context, ears);
      if (!current()) return end();
      stop.current = end;
      setPhase("listening");
    } catch (error) {
      giveUp(explain(error));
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
