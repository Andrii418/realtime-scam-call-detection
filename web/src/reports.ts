import rules from "./rules.json";

export interface Count {
  id: string;
  reports: number;
}

export interface Reports {
  days: number;
  reports: number;
  callers: Count[];
  tricks: Count[];
}

export interface Peak extends Count {
  name: string;
  height: number;
}

const NOUNS = { one: "zgłoszenie", few: "zgłoszenia", many: "zgłoszeń", other: "zgłoszenia" } as Record<string, string>;
const PLURAL = new Intl.PluralRules("pl");
const TOO_MANY = 429;
const OBVIOUS = "impersonation";

export class Refusal extends Error {}

export function counted(reports: number): string {
  return `${reports.toLocaleString("pl")} ${NOUNS[PLURAL.select(reports)]}`;
}

export function peaksFor({ callers }: Reports): Peak[] {
  const counts = new Map(callers.map(({ id, reports }) => [id, reports]));
  const known = rules.callers.filter(({ id }) => counts.has(id));
  const most = Math.max(...known.map(({ id }) => counts.get(id)!));
  return known.map(({ id, name }) => ({ id, name, reports: counts.get(id)!, height: counts.get(id)! / most }));
}

export function commonest({ tricks }: Reports): string[] {
  const telling = new Set(rules.tricks.map(({ id }) => id).filter((id) => id !== OBVIOUS));
  return tricks.map(({ id }) => id).filter((id) => telling.has(id)).slice(0, 3);
}

export async function fetchReports(): Promise<Reports> {
  const answer = await fetch("/api/reports/summary");
  if (!answer.ok) throw new Error(answer.statusText);
  return answer.json() as Promise<Reports>;
}

export async function sendReport(caller: string, tricks: string[]): Promise<Reports> {
  const answer = await fetch("/api/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ caller, tricks }),
  });
  if (answer.status === TOO_MANY) throw new Refusal("Za dużo zgłoszeń naraz. Spróbuj ponownie za godzinę.");
  if (!answer.ok) throw new Refusal("Serwer zgłoszeń nie odpowiada. Spróbuj jeszcze raz za chwilę.");
  return answer.json() as Promise<Reports>;
}
