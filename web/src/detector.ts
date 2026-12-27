import * as ort from "onnxruntime-web/wasm";
import { Splitter, type Vocabulary } from "./features";
import type { Reading, Score } from "./listener";
import rules from "./rules.json";

ort.env.wasm.numThreads = 1;

export async function loadDetector(model: string | Uint8Array, vocabulary: Vocabulary): Promise<Score> {
  const session = await ort.InferenceSession.create(model as string);
  const splitter = new Splitter(vocabulary);
  const count = rules.tricks.length;
  return async (words): Promise<Reading> => {
    const { pieces, owners } = splitter.encode(words);
    const input = new ort.Tensor("int64", BigInt64Array.from(pieces, BigInt), [1, pieces.length]);
    const results = await session.run({ pieces: input });
    const logits = results.logits.data as Float32Array;
    const weights = results.weights.data as Float32Array;
    return {
      chances: Array.from(logits, (logit) => 1 / (1 + Math.exp(-logit))),
      shares: (from) =>
        rules.tricks.map((_, trick) =>
          owners.reduce((share, owner, place) => (owner >= from ? share + weights[place * count + trick] : share), 0),
        ),
    };
  };
}

export async function fetchDetector(): Promise<Score> {
  const vocabulary = fetch("/models/vocabulary.json").then((answer) => answer.json() as Promise<Vocabulary>);
  return loadDetector("/models/tricks.onnx", await vocabulary);
}
