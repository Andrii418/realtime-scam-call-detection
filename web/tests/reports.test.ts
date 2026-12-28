import { describe, expect, it } from "vitest";
import { commonest, counted, peaksFor, type Reports } from "../src/reports";
import { summit } from "../src/ridge";
import hosting from "../vercel.json";

const reports: Reports = {
  days: 30,
  reports: 7,
  callers: [
    { id: "police", reports: 4 },
    { id: "bank", reports: 2 },
    { id: "someone-new", reports: 1 },
  ],
  tricks: ["impersonation", "something-new", "fear", "secret", "urgency", "transfer"].map((id) => ({ id, reports: 1 })),
};

describe("reports from other people", () => {
  it("keeps every caller in the same place and measures against the highest", () => {
    const peaks = peaksFor(reports);
    expect(peaks.map(({ id }) => id)).toEqual(["bank", "police"]);
    expect(peaks.map(({ height }) => height)).toEqual([0.5, 1]);
  });

  it("copes without any reports", () => {
    expect(peaksFor({ ...reports, callers: [] })).toEqual([]);
    expect(commonest({ ...reports, tricks: [] })).toEqual([]);
  });

  it("names what callers do beyond pretending to be someone", () => {
    expect(commonest(reports)).toEqual(["fear", "secret", "urgency"]);
  });

  it.each([
    [1, "1 zgłoszenie"],
    [3, "3 zgłoszenia"],
    [12, "12 zgłoszeń"],
    [22, "22 zgłoszenia"],
    [100, "100 zgłoszeń"],
  ])("counts %i in proper Polish", (count, text) => {
    expect(counted(count)).toBe(text);
  });

  it("draws one summit in the middle of every mountain", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const heights = summit(seed);
      expect(heights.indexOf(Math.max(...heights))).toBe((heights.length - 1) / 2);
      expect([heights.at(0), Math.max(...heights), heights.at(-1)]).toEqual([0, 1, 0]);
    }
  });
});

describe("privacy", () => {
  it("lets the page connect only to its own address", () => {
    const policies = hosting.headers
      .flatMap(({ headers }) => headers)
      .filter(({ key }) => key === "Content-Security-Policy")
      .map(({ value }) => value.split("; ").find((rule) => rule.startsWith("connect-src")));
    expect(policies).toEqual(["connect-src 'self'", "connect-src 'self' data:"]);
  });
});
