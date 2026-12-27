export interface Vocabulary {
  pieces: string[];
  scores: number[];
}

const START = 0;
const END = 2;
const UNKNOWN = 3;
const MASK = 4;
const LONGEST_PIECE = 16;

export function wordsOf(text: string): string[] {
  return text.toLowerCase().replace(/[-'’]/g, "").match(/\p{L}+/gu) ?? [];
}

export class Splitter {
  private readonly known = new Map<string, [place: number, score: number]>();
  private readonly seen = new Map<string, number[]>();

  constructor({ pieces, scores }: Vocabulary) {
    pieces.forEach((piece, place) => {
      if (place > MASK) this.known.set(piece, [place, scores[place]]);
    });
  }

  split(word: string): number[] {
    const earlier = this.seen.get(word);
    if (earlier) return earlier;
    const text = `▁${word}`;
    const best = [{ score: 0, start: 0, place: UNKNOWN }];
    for (let end = 1; end <= text.length; end++) {
      best[end] = { score: -1e9, start: 0, place: UNKNOWN };
      for (let start = Math.max(0, end - LONGEST_PIECE); start < end; start++) {
        const [place, score] = this.known.get(text.slice(start, end)) ?? [UNKNOWN, -50 * (end - start)];
        const total = best[start].score + score;
        if (total > best[end].score) best[end] = { score: total, start, place };
      }
    }
    const pieces: number[] = [];
    for (let end = text.length; end > 0; end = best[end].start) pieces.unshift(best[end].place);
    this.seen.set(word, pieces);
    return pieces;
  }

  encode(words: string[]): { pieces: number[]; owners: number[] } {
    const pieces = [START];
    const owners = [-1];
    words.forEach((word, number) => {
      for (const piece of this.split(word)) {
        pieces.push(piece);
        owners.push(number);
      }
    });
    return { pieces: [...pieces, END], owners: [...owners, -1] };
  }
}
