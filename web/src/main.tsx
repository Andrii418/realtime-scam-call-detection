import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./style.css";

const LETTERS = "Ząż";
const fonts = Promise.all([
  document.fonts.load('800 1em "Sofia Sans Condensed Variable"', LETTERS),
  document.fonts.load('400 1em "Atkinson Hyperlegible Next Variable"', LETTERS),
]);
const patience = new Promise((resolve) => setTimeout(resolve, 1200));

void Promise.race([fonts.catch(() => undefined), patience]).then(() =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
