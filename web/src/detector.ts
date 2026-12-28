import * as ort from "onnxruntime-web/wasm";
import { Splitter, type Vocabulary } from "./features";
import type { Reading, Score } from "./listener";
import type { Report } from "./models";
import rules from "./rules.json";

const SHELF = "ringtrue";

ort.env.wasm.numThreads = 1;

export async function loadDetector(model: Uint8Array, vocabulary: Vocabulary): Promise<Score> {
  const session = await ort.InferenceSession.create(model);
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

async function bytesOf(answer: Response): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await answer.arrayBuffer());
}

async function download(address: string, report: Report): Promise<Uint8Array<ArrayBuffer>> {
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`${address}: ${answer.status}`);
  let bytes = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(part, flow) {
      bytes += part.length;
      report(bytes);
      flow.enqueue(part);
    },
  });
  return bytesOf(new Response(answer.body!.pipeThrough(counter)));
}

async function openShelf(): Promise<Cache | undefined> {
  try {
    return await caches.open(SHELF);
  } catch {
    return undefined;
  }
}

async function network(report: Report): Promise<Uint8Array<ArrayBuffer>> {
  const address = `/models/tricks.onnx?${MODELS.version}`;
  const shelf = await openShelf();
  const kept = await shelf?.match(address);
  if (kept) return bytesOf(kept);
  const model = await download(address, report);
  for (const outdated of (await shelf?.keys()) ?? []) await shelf?.delete(outdated);
  await shelf?.put(address, new Response(model)).catch(() => undefined);
  return model;
}

export async function fetchDetector(report: Report): Promise<Score> {
  const vocabulary = fetch(`/models/vocabulary.json?${MODELS.version}`).then((answer) => answer.json() as Promise<Vocabulary>);
  const [model, words] = await Promise.all([network(report), vocabulary]);
  return loadDetector(model, words);
}
