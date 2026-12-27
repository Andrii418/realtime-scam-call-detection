import type { Pin } from "./ridge";
import rules from "./rules.json";
import type { State } from "./verdict";

export interface Spoken {
  text: string;
  tricks: string[];
  state: State;
  from: number;
  to: number;
}

export interface Found {
  trick: string;
  quotes: { text: string; from: number }[];
}

export type Step = "call_back" | "tell_the_bank" | "clean_the_device" | "block_pesel" | "report";

const ORDER: State[] = ["calm", "caution", "hang_up"];
const LIST = new Intl.ListFormat("pl", { type: "conjunction" });

export const NAMES = new Map(rules.tricks.map(({ id, name }) => [id, name]));

export function named(tricks: string[]): string {
  return LIST.format(tricks.map((trick) => NAMES.get(trick)!));
}

export function worst(lines: Spoken[]): State {
  return ORDER[Math.max(0, ...lines.map(({ state }) => ORDER.indexOf(state)))];
}

export function pinsFor(lines: Spoken[]): Pin[] {
  if (worst(lines) === "calm") return [];
  return lines
    .filter(({ tricks }) => tricks.length)
    .map(({ tricks, from, to }) => ({ from, to, label: named(tricks) }));
}

export function summary(lines: Spoken[]): Found[] {
  const found = new Map<string, Found>();
  for (const { text, tricks, from } of lines) {
    for (const trick of tricks) {
      if (!found.has(trick)) found.set(trick, { trick, quotes: [] });
      found.get(trick)!.quotes.push({ text, from });
    }
  }
  return [...found.values()];
}

export function stepsFor(state: State, tricks: string[]): Step[] {
  if (state === "calm") return [];
  const steps: Step[] = ["call_back"];
  if (tricks.includes("secret") || tricks.includes("transfer")) steps.push("tell_the_bank");
  if (tricks.includes("install")) steps.push("clean_the_device");
  if (state === "hang_up") steps.push("block_pesel", "report");
  return steps;
}

export function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
