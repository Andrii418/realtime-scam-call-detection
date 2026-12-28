export interface Tape {
  levels: number[];
  step: number;
}

export interface Pin {
  from: number;
  to: number;
  label: string;
}

export interface Scene {
  tape: Tape;
  span: number;
  loud: number;
  pins: Pin[];
  width: number;
  height: number;
  ink: string;
  text: string;
}

export interface Extent {
  left: number;
  right: number;
}

const SPANS = [60, 90, 135, 200, 300, 450, 700, 1000, 1500, 2300, 3500, 5200];
const QUIETEST = 0.012;
const PITCH = 5;
const ROW = 25;
const FONT = '600 17px "Atkinson Hyperlegible Next Variable", sans-serif';

export function spanFor(seconds: number): number {
  return SPANS.find((span) => span >= seconds + 3) ?? seconds + 3;
}

export function loudest(levels: number[]): number {
  return levels.reduce((most, level) => Math.max(most, level), QUIETEST);
}

export function ridge({ levels, step }: Tape, span: number, columns: number, loud: number): number[] {
  const heights: number[] = [];
  levels.forEach((level, place) => {
    const column = Math.min(columns - 1, Math.floor(((place * step) / span) * columns));
    heights[column] = Math.max(heights[column] ?? 0, Math.min(1, level / loud) ** 0.8);
  });
  return Array.from(heights, (height) => height ?? 0);
}

export function hills(heights: number[], reach: number): number[] {
  const around = (values: number[], place: number) => values.slice(Math.max(0, place - reach), place + reach + 1);
  const wide = heights.map((_, place) => Math.max(...around(heights, place)));
  const last = heights.length - 1;
  return wide.map((_, place) => {
    const near = around(wide, place);
    const slope = Math.min(1, place / reach, (last - place) / reach);
    return (slope * near.reduce((sum, height) => sum + height, 0)) / near.length;
  });
}

export function rowsFor(labels: Extent[], rows: number): number[] {
  const placed: (Extent & { row: number })[] = [];
  return labels.map(({ left, right }) => {
    for (let row = 0; row < rows; row += 1) {
      const free = placed.every((other) => other.row !== row || other.right < left || other.left > right);
      if (!free) continue;
      placed.push({ left, right, row });
      return row;
    }
    return -1;
  });
}

export function summit(seed: number, points = 41): number[] {
  const middle = (points - 1) / 2;
  return Array.from({ length: points }, (_, place) => {
    const near = 1 - Math.abs(place - middle) / middle;
    const wave = Math.sin(seed * 91.7 + place * 47.3) * 43758.5;
    return near ** 1.3 * (1 - 0.3 * (wave - Math.floor(wave)) * (1 - near ** 8));
  });
}

export function silhouette(heights: number[], width: number, height: number): string {
  const pitch = width / Math.max(1, heights.length - 1);
  const points = heights.map((value, place) => `L${(place * pitch).toFixed(1)} ${(height * (1 - value)).toFixed(1)}`);
  return `M0 ${height}${points.join("")}L${width} ${height}Z`;
}

function mountains(paper: CanvasRenderingContext2D, heights: number[], pitch: number, ground: number, tall: number): void {
  paper.beginPath();
  paper.moveTo(0, ground);
  heights.forEach((height, place) => paper.lineTo((place + 0.5) * pitch, ground - height * tall));
  paper.lineTo((heights.length + 0.5) * pitch, ground);
  paper.closePath();
  paper.fill();
}

export function draw(paper: CanvasRenderingContext2D, scene: Scene): void {
  const { tape, span, loud, pins, width, height, ink, text } = scene;
  const rows = width < 700 || height < 120 ? 0 : 3;
  const tall = height - rows * ROW - 18;
  const columns = Math.max(8, Math.round(Math.min(width / PITCH, span / tape.step / 1.5)));
  const pitch = width / columns;
  const heights = ridge(tape, span, columns, loud);

  paper.clearRect(0, 0, width, height);
  paper.fillStyle = ink;
  paper.globalAlpha = 0.26;
  mountains(paper, hills(heights, Math.max(1, Math.round(34 / pitch))), pitch, height, tall * 0.94);
  paper.globalAlpha = 1;
  mountains(paper, heights, pitch, height, tall * 0.86);

  paper.font = FONT;
  paper.textBaseline = "middle";
  const summits = pins.map((pin) => {
    const first = Math.floor((pin.from / span) * columns);
    const slope = heights.slice(first, Math.max(first + 1, Math.ceil((pin.to / span) * columns)));
    const peak = slope.reduce((best, value, place) => (value > slope[best] ? place : best), 0);
    const x = Math.min(width - 2, (first + peak + 0.5) * pitch);
    const wide = paper.measureText(pin.label).width + 12;
    const flipped = x + wide > width;
    return { label: pin.label, x, y: height - (slope[peak] ?? 0) * tall * 0.86, flipped, left: flipped ? x - wide : x, right: flipped ? x : x + wide };
  });
  const places = rowsFor(summits, rows);

  paper.strokeStyle = text;
  paper.fillStyle = text;
  paper.lineWidth = 2;
  summits.forEach(({ x, y }, place) => {
    const row = places[place];
    paper.beginPath();
    paper.moveTo(x, y - 5);
    paper.lineTo(x, row < 0 || !rows ? y - 22 : row * ROW + 4);
    paper.stroke();
  });
  summits.forEach(({ label, x, flipped, left, right }, place) => {
    const row = places[place];
    if (row < 0) return;
    const middle = row * ROW + 13;
    paper.clearRect(flipped ? left : x + 2, middle - 11, right - left - 2, 22);
    paper.textAlign = flipped ? "right" : "left";
    paper.fillText(label, flipped ? x - 8 : x + 8, middle);
  });
}
