import { useEffect, useMemo, useState } from "react";
import { Live } from "./Live";
import { Report } from "./Report";
import { fetchReports, type Reports } from "./reports";
import { spanFor } from "./ridge";
import { pinsFor, worst } from "./summary";
import { Sky } from "./Sky";
import { Start } from "./Start";
import { duringCall } from "./texts";
import { useCall } from "./useCall";
import type { State } from "./verdict";

const COLOURS: Record<State, string> = { calm: "#c5d5cd", caution: "#f3b90f", hang_up: "#c2181b" };

export function App() {
  const { phase, problem, example, lines, partial, quiet, tape, begin, finish, again } = useCall();
  const [reports, setReports] = useState<Reports>();
  const live = phase === "listening";
  const over = phase === "ended";
  const highest = worst(lines);
  const state = live ? (lines.at(-1)?.state ?? "calm") : over ? highest : "calm";
  const { word } = duringCall(state, lines.length > 0, quiet);
  const pins = useMemo(() => pinsFor(lines), [lines]);
  const span = example ? example.seconds + 1 : spanFor(tape.levels.length * tape.step);
  const from = Math.min(1, (pins.at(-1)?.from ?? 0) / span);

  useEffect(() => {
    fetchReports().then(setReports, () => undefined);
  }, []);

  useEffect(() => {
    document.title = live ? `${word} · Ringtrue` : "Ringtrue";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLOURS[state]);
  }, [live, state, word]);

  useEffect(() => {
    scrollTo(0, 0);
  }, [phase]);

  return (
    <div className="page" data-state={state} data-phase={phase}>
      <Sky state={state} from={from} />
      {live ? (
        <Live
          {...{ state, lines, partial, quiet, tape, pins, example }}
          raised={highest !== "calm"}
          onFinish={finish}
        />
      ) : over ? (
        <Report {...{ state, lines, tape, pins, example, reports }} onReports={setReports} onAgain={again} />
      ) : (
        <Start {...{ phase, problem, reports }} onListen={() => begin()} onExample={begin} />
      )}
    </div>
  );
}
