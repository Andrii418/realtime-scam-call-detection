import { useSyncExternalStore } from "react";
import type { Score } from "./listener";

interface Tools {
  score: Score;
  speech: typeof import("./speech");
}

export type Report = (bytes: number) => void;

const MARK = "ringtrue:models";
const MILLION = 1e6;

const received = { network: 0, speech: 0 };
const watchers = new Set<() => void>();
let tools: Promise<Tools> | undefined;

function counter(part: keyof typeof received): Report {
  return (bytes) => {
    received[part] = bytes;
    watchers.forEach((tell) => tell());
  };
}

function remembered(): boolean {
  try {
    return localStorage.getItem(MARK) === MODELS.version;
  } catch {
    return false;
  }
}

function remember(): void {
  try {
    localStorage.setItem(MARK, MODELS.version);
  } catch {
    return;
  }
}

async function open(): Promise<Tools> {
  const [detector, speech] = await Promise.all([import("./detector"), import("./speech")]);
  const [score] = await Promise.all([detector.fetchDetector(counter("network")), speech.loadSpeech(counter("speech"))]);
  remember();
  return { score, speech };
}

export function loadTools(): Promise<Tools> {
  tools ??= open().catch((error: unknown) => {
    tools = undefined;
    counter("network")(0);
    counter("speech")(0);
    throw error;
  });
  return tools;
}

export const firstVisit = !remembered();

export function useMegabytes(): number {
  return useSyncExternalStore(
    (tell) => {
      watchers.add(tell);
      return () => watchers.delete(tell);
    },
    () => Math.floor((received.network + received.speech) / MILLION),
  );
}
