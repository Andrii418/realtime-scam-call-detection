import { describe, expect, it } from "vitest";
import { hills, loudest, ridge, rowsFor, silhouette, spanFor } from "../src/ridge";
import { clock, pinsFor, stepsFor, summary, worst, type Spoken } from "../src/summary";
import { afterCall, duringCall, REASONS } from "../src/texts";
import rules from "../src/rules.json";

const said = (text: string, tricks: string[], state: Spoken["state"], from: number): Spoken => ({ text, tricks, state, from, to: from + 2 });

const scam = [
  said("dzwonię z banku", ["impersonation"], "calm", 1),
  said("ktoś bierze kredyt", ["fear"], "caution", 5),
  said("co mam zrobić", [], "caution", 9),
  said("proszę o kod", ["secret", "fear"], "hang_up", 12),
];

describe("words on the screen", () => {
  it("never calls a conversation calm before hearing any of it", () => {
    expect(duringCall("calm", false, false).word).toBe("Słucham");
    expect(duringCall("calm", false, true).word).toBe("Nie słyszę");
    expect(duringCall("calm", true, true).word).toBe("Nie słyszę");
    expect(duringCall("calm", true, false).word).toBe("Spokojnie");
    expect(afterCall("calm", false).ending).toBe("Nic nie słychać.");
    expect(afterCall("calm", true).ending).toBe("Brzmi zwyczajnie.");
  });

  it("keeps the warning when the line goes silent", () => {
    expect(duringCall("caution", true, true).word).toBe("Uważaj");
    expect(duringCall("hang_up", true, true).word).toBe("Rozłącz się");
  });
});

describe("panorama", () => {
  it("shows a whole minute at first and zooms out before the call reaches the edge", () => {
    expect(spanFor(0)).toBe(60);
    expect(spanFor(58)).toBeGreaterThan(60);
    for (const seconds of [10, 57, 59, 130, 900, 6000]) expect(spanFor(seconds)).toBeGreaterThan(seconds);
  });

  it("keeps the loudest moment of every column and leaves the future empty", () => {
    const tape = { levels: [0.1, 0.4, 0, 0, 0.2, 0.2], step: 1 };
    const heights = ridge(tape, 12, 6, loudest(tape.levels));
    expect(heights).toHaveLength(3);
    expect(heights[0]).toBe(1);
    expect(heights[1]).toBe(0);
    expect(heights[2]).toBeLessThan(1);
  });

  it("does not turn room noise into mountains", () => {
    const tape = { levels: [0.0004, 0.0006], step: 1 };
    expect(Math.max(...ridge(tape, 2, 2, loudest(tape.levels)))).toBeLessThan(0.2);
  });

  it("draws the far hills at least as wide as the ridge in front of them", () => {
    const far = hills([0, 0, 1, 0, 0], 1);
    expect(far[2]).toBe(1);
    expect(far[1]).toBeGreaterThan(0);
  });

  it("never lets two labels in one row overlap", () => {
    const labels = [
      { left: 0, right: 100 },
      { left: 50, right: 150 },
      { left: 90, right: 200 },
      { left: 95, right: 210 },
      { left: 160, right: 260 },
    ];
    expect(rowsFor(labels, 3)).toEqual([0, 1, 2, -1, 0]);
  });

  it("closes the outline of a sample call at the ground", () => {
    expect(silhouette([0, 1], 100, 50)).toBe("M0 50L0.0 50.0L100.0 0.0L100 50Z");
  });
});

describe("summary of a call", () => {
  it("remembers the worst moment even if the call calmed down", () => {
    expect(worst([])).toBe("calm");
    expect(worst([said("a", [], "caution", 0), said("b", [], "calm", 3)])).toBe("caution");
  });

  it("points at suspicious sentences only when the call as a whole is suspicious", () => {
    expect(pinsFor(scam.slice(0, 1))).toEqual([]);
    expect(pinsFor(scam)).toHaveLength(3);
  });

  it("collects every trick once, with all its sentences", () => {
    const found = summary(scam);
    expect(found.map(({ trick }) => trick)).toEqual(["impersonation", "fear", "secret"]);
    expect(found[1].quotes.map(({ from }) => from)).toEqual([5, 12]);
  });

  it("advises what fits the call", () => {
    expect(stepsFor("calm", ["secret"])).toEqual([]);
    expect(stepsFor("caution", ["install"])).toEqual(["call_back", "clean_the_device"]);
    expect(stepsFor("hang_up", ["transfer"])).toEqual(["call_back", "tell_the_bank", "block_pesel", "report"]);
  });

  it("explains every trick", () => {
    expect(Object.keys(REASONS).sort()).toEqual(rules.tricks.map(({ id }) => id).sort());
  });

  it("writes time like a phone does", () => {
    expect([0, 9.9, 61, 754].map(clock)).toEqual(["0:00", "0:09", "1:01", "12:34"]);
  });
});
