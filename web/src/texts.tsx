import type { ReactNode } from "react";
import type { Step } from "./summary";
import type { State } from "./verdict";

interface StateTexts {
  word: string;
  advice: string;
  ending: string;
  closing: string;
}

export const STATES: Record<State, StateTexts> = {
  calm: {
    word: "Spokojnie",
    advice: "Na razie nic podejrzanego.",
    ending: "Brzmi zwyczajnie.",
    closing:
      "Nic w tej rozmowie nie przypominało oszustwa. Pewności to nie daje, dlatego kodów, haseł i numeru karty i tak nie podawaj przez telefon.",
  },
  caution: {
    word: "Uważaj",
    advice: "Niczego nie podawaj, nie instaluj i nie przelewaj.",
    ending: "Brzmi podejrzanie.",
    closing: "Padły zdania, jakich używają oszuści. Zanim cokolwiek zrobisz, sprawdź, kto naprawdę dzwonił.",
  },
  hang_up: {
    word: "Rozłącz się",
    advice: "Tak rozmawiają oszuści. Odłóż słuchawkę i niczego nie rób.",
    ending: "Brzmi fałszywie.",
    closing: "Tak rozmawiają oszuści. Nie rób nic z tego, o co prosił rozmówca.",
  },
};

const LISTENING = { word: "Słucham", advice: "Za chwilę pojawią się tu słowa z rozmowy." };
const SILENCE = { word: "Nie słyszę", advice: "Włącz głośnik i przysuń telefon bliżej." };
const UNHEARD = {
  ending: "Nic nie słychać.",
  closing:
    "Nie padło żadne wyraźne zdanie, więc nie wiadomo, co to była za rozmowa. Włącz głośnik, przysuń telefon bliżej i spróbuj jeszcze raz.",
};

export function duringCall(state: State, heard: boolean, quiet: boolean): Pick<StateTexts, "word" | "advice"> {
  if (state === "calm" && quiet) return SILENCE;
  return heard ? STATES[state] : LISTENING;
}

export function afterCall(state: State, heard: boolean): Pick<StateTexts, "ending" | "closing"> {
  return heard ? STATES[state] : UNHEARD;
}

export const REASONS: Record<string, string> = {
  impersonation: "Nazwa banku, policji albo głos „wnuczka” ma uśpić czujność. Przedstawić może się każdy, a numer na ekranie da się podrobić.",
  fear: "Zła wiadomość na początku odbiera spokój. W strachu trudniej zadać proste pytanie.",
  urgency: "Pośpiech ma sprawić, że nie zdążysz nikogo zapytać. Prawdziwy bank i prawdziwa policja poczekają.",
  isolation: "Zakaz rozmowy z bliskimi chroni tylko oszusta. Jedno pytanie do rodziny zwykle kończy całą sprawę.",
  secret: "Kod działa jak podpis. Bank nie prosi przez telefon o kody ani hasła.",
  transfer: "Bank nie prosi o przelew na „bezpieczne konto”, a policja nie zbiera kaucji przez telefon.",
  install: "Taki program pokazuje rozmówcy ekran i pozwala klikać za właściciela.",
  profit: "Pewny i szybki zysk nie istnieje. Pierwsza mała wypłata ma zachęcić do dużej wpłaty.",
};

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
