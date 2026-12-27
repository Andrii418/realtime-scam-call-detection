import rules from "./rules.json";

export type State = "calm" | "caution" | "hang_up";

export type Chances = Record<string, number>;

export function judge(chances: Chances): State {
  const score = rules.tricks.reduce((sum, trick) => sum + trick.weight * (chances[trick.id] ?? 0) ** 2, 0);
  if (score >= rules.verdict.hangUp) return "hang_up";
  return score >= rules.verdict.caution ? "caution" : "calm";
}
