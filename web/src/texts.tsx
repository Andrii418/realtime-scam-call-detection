import type { ReactNode } from "react";
import rules from "./rules.json";
import type { Step } from "./summary";
import type { State } from "./verdict";

type StateTexts = (typeof rules.states)["calm"];

const LISTENING = { word: "Słucham", advice: "Za chwilę pojawią się tu słowa z rozmowy." };
const SILENCE = { word: "Nie słyszę", advice: "Włącz głośnik i przysuń telefon bliżej." };
const UNHEARD = {
  ending: "Nic nie słychać.",
  closing:
    "Nie padło żadne wyraźne zdanie, więc nie wiadomo, co to była za rozmowa. Włącz głośnik, przysuń telefon bliżej i spróbuj jeszcze raz.",
};

export function duringCall(state: State, heard: boolean, quiet: boolean): Pick<StateTexts, "word" | "advice"> {
  if (state === "calm" && quiet) return SILENCE;
  return heard ? rules.states[state] : LISTENING;
}

export function afterCall(state: State, heard: boolean): Pick<StateTexts, "ending" | "closing"> {
  return heard ? rules.states[state] : UNHEARD;
}

export const REASONS = Object.fromEntries(rules.tricks.map(({ id, reason }) => [id, reason]));

export const STEPS: Record<Step, ReactNode> = {
  call_back: "Nie oddzwaniaj na ten numer. Odczekaj pół minuty i ręcznie wybierz numer banku z karty albo numer bliskiej osoby.",
  tell_the_bank: (
    <>
      Jeśli padł kod lub hasło albo poszedł przelew, od razu powiedz o tym bankowi. Kartę zastrzeżesz przez całą dobę pod
      numerem <a href="tel:+48828828828">828 828 828</a>.
    </>
  ),
  clean_the_device: "Jeśli coś się zainstalowało, odłącz urządzenie od internetu i nie loguj się z niego do banku.",
  block_pesel: "Jeśli padł PESEL, zastrzeż go za darmo w aplikacji mObywatel albo w urzędzie gminy.",
  report: (
    <>
      Zgłoś rozmowę na policji. Próbę oszustwa przyjmie też CERT Polska:{" "}
      <a href="https://cert.pl" target="_blank" rel="noreferrer">
        cert.pl
      </a>
      .
    </>
  ),
};
