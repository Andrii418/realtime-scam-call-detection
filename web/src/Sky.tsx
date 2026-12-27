import { useState, type CSSProperties } from "react";
import type { State } from "./verdict";

interface Flood {
  id: number;
  state: State;
  from: number;
}

export function Sky({ state, from }: { state: State; from: number }) {
  const [floods, setFloods] = useState<Flood[]>([{ id: 0, state, from }]);
  const top = floods[floods.length - 1];
  if (top.state !== state) setFloods([top, { id: top.id + 1, state, from }]);

  return (
    <div className="sky" aria-hidden="true">
      {floods.map((flood) => (
        <i key={flood.id} className={`flood ${flood.state}`} style={{ "--from": `${flood.from * 100}%` } as CSSProperties} />
      ))}
    </div>
  );
}
