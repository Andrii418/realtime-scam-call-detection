import { useEffect, useRef } from "react";
import { draw, loudest, spanFor, type Pin, type Tape } from "./ridge";
import type { State } from "./verdict";

interface Props {
  tape: Tape;
  pins: Pin[];
  state: State;
  span?: number;
  live: boolean;
}

const INK = "#0d1a16";
const EASE = 0.09;

export function Panorama({ tape, pins, state, span, live }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef({ span: 0, loud: 0 });

  useEffect(() => {
    const element = canvas.current!;
    const paper = element.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches || !live;
    let frame = 0;
    const render = () => {
      const { clientWidth: width, clientHeight: height } = element;
      const dense = window.devicePixelRatio || 1;
      if (element.width !== Math.round(width * dense) || element.height !== Math.round(height * dense)) {
        element.width = Math.round(width * dense);
        element.height = Math.round(height * dense);
      }
      const wanted = { span: span ?? spanFor(tape.levels.length * tape.step), loud: loudest(tape.levels) };
      const now = shown.current;
      now.span = still || !now.span ? wanted.span : now.span + (wanted.span - now.span) * EASE;
      now.loud = still || !now.loud ? wanted.loud : now.loud + (wanted.loud - now.loud) * EASE;
      paper.setTransform(dense, 0, 0, dense, 0, 0);
      draw(paper, { tape, pins, width, height, ink: INK, text: state === "hang_up" ? "#fff" : INK, ...now });
      if (live) frame = requestAnimationFrame(render);
    };
    render();
    const watch = new ResizeObserver(() => {
      if (!live) render();
    });
    watch.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [tape, pins, state, span, live]);

  return <canvas ref={canvas} className="panorama" aria-hidden="true" />;
}
