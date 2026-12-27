import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import shared from "../../tests/shared.json";
import vocabulary from "../public/models/vocabulary.json";
import { loadDetector } from "../src/detector";
import { Listener, type Score } from "../src/listener";

describe("packed model", () => {
  let score: Score;

  beforeAll(async () => {
    score = await loadDetector(await readFile("public/models/tricks.onnx"), vocabulary);
  }, 30_000);

  it.each(shared.sentences as [string, string[]][])("hears the tricks in: %s", async (text, tricks) => {
    const heard = await new Listener(score).hear(text);
    expect(heard.tricks.toSorted()).toEqual(tricks.toSorted());
  });

  it("stays calm when harmless sentences follow one another", async () => {
    const listener = new Listener(score);
    for (const text of shared.harmless) expect((await listener.hear(text)).state).toBe("calm");
  });
});
