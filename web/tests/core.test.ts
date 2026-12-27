import { describe, expect, it } from "vitest";
import shared from "../../tests/shared.json";
import vocabulary from "../public/models/vocabulary.json";
import { Splitter, wordsOf } from "../src/features";
import { Listener } from "../src/listener";
import rules from "../src/rules.json";
import { judge, type Chances } from "../src/verdict";
import expected from "./features.json";

describe("features", () => {
  const splitter = new Splitter(vocabulary);

  it.each(shared.features.map((text, place) => [text, expected[place]] as const))("match Python for %s", (text, words) => {
    expect(wordsOf(text)).toEqual(words.map(({ word }) => word));
    for (const { word, pieces } of words) expect(splitter.split(word)).toEqual(pieces);
  });
});

describe("encoding", () => {
  it("remembers which word a piece belongs to", () => {
    const { pieces, owners } = new Splitter(vocabulary).encode(["proszę", "kodzik"]);
    expect(pieces).toHaveLength(owners.length);
    expect([owners[0], owners.at(-1)]).toEqual([-1, -1]);
    expect([...new Set(owners.slice(1, -1))]).toEqual([0, 1]);
  });
});

describe("verdict", () => {
  it.each(shared.verdicts as unknown as [Chances, string][])("%j gives %s", (chances, state) => {
    expect(judge(chances)).toBe(state);
  });
});

describe("listener", () => {
  const place = (id: string) => rules.tricks.findIndex((trick) => trick.id === id);
  const score = (found: Record<string, string>) => async (words: string[]) => {
    const chances = rules.tricks.map(() => 0);
    const where = rules.tricks.map(() => -1);
    for (const [word, trick] of Object.entries(found)) {
      if (!words.includes(word)) continue;
      chances[place(trick)] = 0.99;
      where[place(trick)] = words.indexOf(word);
    }
    return { chances, shares: (from: number) => where.map((at) => (at >= from ? 1 : 0)) };
  };

  it("adds up tricks from the call", async () => {
    const listener = new Listener(score({ bank: "impersonation", przelew: "transfer", blik: "secret" }));
    expect((await listener.hear("dzwonię bank")).state).toBe("calm");
    expect((await listener.hear("proszę o przelew")).state).toBe("caution");
    const last = await listener.hear("teraz blik");
    expect(last.state).toBe("hang_up");
    expect(last.tricks).toEqual(["secret"]);
  });

  it("forgets what was said long ago", async () => {
    const listener = new Listener(score({ blik: "secret" }));
    expect((await listener.hear("proszę o blik")).state).toBe("caution");
    for (let count = 1; count < rules.listener.remembered; count += 1) await listener.hear("ładna pogoda");
    expect((await listener.hear("ładna pogoda")).state).toBe("calm");
  });

  it("keeps the alarm until the end of the call", async () => {
    const listener = new Listener(score({ bank: "impersonation", blik: "secret" }));
    expect((await listener.hear("tu bank proszę o blik")).state).toBe("hang_up");
    for (let count = 0; count < rules.listener.remembered * 2; count += 1) {
      expect((await listener.hear("ładna pogoda")).state).toBe("hang_up");
    }
  });

  it("counts a doubtful trick but does not show it", async () => {
    const chances = rules.tricks.map(({ id }) => ({ secret: 0.95, transfer: 0.45 })[id] ?? 0);
    const heard = await new Listener(async () => ({ chances, shares: () => chances.map(() => 1) })).hear("no nie wiem");
    expect(heard.tricks).toEqual(["secret"]);
    expect(heard.state).toBe("hang_up");
  });

  it("does not repeat a trick from the previous sentence", async () => {
    const listener = new Listener(score({ blik: "secret" }));
    await listener.hear("proszę o blik");
    expect((await listener.hear("dobrze już podaję")).tricks).toEqual([]);
  });

  it("reads a very long sentence in parts", async () => {
    const lengths: number[] = [];
    const inner = score({ blik: "secret" });
    const listener = new Listener((words) => {
      lengths.push(words.length);
      return inner(words);
    });
    const { tricks } = await listener.hear(`${"no ".repeat(300)}blik ${"no ".repeat(80)}`);
    expect(tricks).toEqual(["secret"]);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(rules.listener.atOnce + rules.listener.carried);
  });
});
