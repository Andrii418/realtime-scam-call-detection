import { wordsOf } from "./features";
import rules from "./rules.json";
import { judge, type Chances, type State } from "./verdict";

export interface Reading {
  chances: number[];
  shares: (from: number) => number[];
}

export type Score = (words: string[]) => Promise<Reading>;

export interface Heard {
  text: string;
  tricks: string[];
  state: State;
}

function strongest(readings: Chances[]): Chances {
  const best: Chances = {};
  for (const reading of readings) {
    for (const [trick, chance] of Object.entries(reading)) best[trick] = Math.max(chance, best[trick] ?? 0);
  }
  return best;
}

export class Listener {
  private tail: string[] = [];
  private recent: Chances[] = [];
  private state: State = "calm";

  constructor(private readonly score: Score) {}

  private async find(words: string[], carried: number): Promise<Chances> {
    const { chances, shares } = await this.score(words);
    const share = shares(carried);
    return Object.fromEntries(
      rules.tricks.map((trick, place) => [trick.id, chances[place]] as const).filter((_, place) => share[place] >= 0.5),
    );
  }

  private async read(words: string[]): Promise<Chances> {
    const readings = [await this.find(words, 0)];
    if (this.tail.length) readings.push(await this.find([...this.tail, ...words], this.tail.length));
    this.tail = [...this.tail, ...words].slice(-rules.listener.carried);
    return strongest(readings);
  }

  async hear(text: string): Promise<Heard> {
    const { atOnce, remembered, markedFrom } = rules.listener;
    const words = wordsOf(text);
    if (!words.length) return { text, tricks: [], state: this.state };
    const readings: Chances[] = [];
    for (let start = 0; start < words.length; start += atOnce) {
      readings.push(await this.read(words.slice(start, start + atOnce)));
    }
    const found = strongest(readings);
    this.recent = [...this.recent, found].slice(-remembered);
    if (this.state !== "hang_up") this.state = judge(strongest(this.recent));
    return { text, tricks: Object.keys(found).filter((trick) => found[trick] >= markedFrom), state: this.state };
  }
}
