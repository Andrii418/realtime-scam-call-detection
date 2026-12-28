import type { CSSProperties } from "react";
import { peaksFor, type Reports } from "./reports";
import { silhouette, summit } from "./ridge";

export function Range({ reports }: { reports: Reports }) {
  const peaks = peaksFor(reports);
  return (
    <ol className="range" style={{ "--peaks": peaks.length } as CSSProperties}>
      {peaks.map(({ id, name, reports: count, height }, place) => (
        <li key={id} style={{ "--height": height } as CSSProperties}>
          <p>
            <b>{count.toLocaleString("pl")}</b> {name}
          </p>
          <div aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d={silhouette(summit(place + 1), 100, 100)} />
            </svg>
          </div>
        </li>
      ))}
    </ol>
  );
}
