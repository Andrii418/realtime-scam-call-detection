import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { Range } from "./Range";
import { Refusal, sendReport, type Reports } from "./reports";
import rules from "./rules.json";
import { named } from "./summary";

interface Props {
  tricks: string[];
  example: boolean;
  reports?: Reports;
  onReports: (reports: Reports) => void;
}

const SLOW = 4000;

export function Share({ tricks, example, reports, onReports }: Props) {
  const [caller, setCaller] = useState("");
  const [step, setStep] = useState<"choosing" | "sending" | "sent">("choosing");
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState("");
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (step === "sent") title.current?.focus();
  }, [step]);

  useEffect(() => {
    if (step !== "sending") return;
    const timer = setTimeout(() => setSlow(true), SLOW);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [step]);

  const choose = (id: string) => {
    setCaller(id);
    setProblem("");
  };

  const send = async (event: SubmitEvent) => {
    event.preventDefault();
    if (step !== "choosing") return;
    if (!caller) {
      setProblem("Najpierw wybierz, za kogo podawał się rozmówca.");
      return;
    }
    setProblem("");
    if (example) {
      setStep("sent");
      return;
    }
    setStep("sending");
    try {
      onReports(await sendReport(caller, tricks));
      setStep("sent");
    } catch (error) {
      setProblem(error instanceof Refusal ? error.message : "Nie udało się wysłać. Sprawdź połączenie i spróbuj jeszcze raz.");
      setStep("choosing");
    }
  };

  if (step === "sent") {
    const known = reports && reports.reports > 0 ? reports : undefined;
    return (
      <section className="share sent" id="zgloszenie">
        <h2 ref={title} tabIndex={-1}>
          {example ? "To był przykład" : "Zgłoszone"}
        </h2>
        <p>
          {example ? "Dlatego nic nie zostało wysłane." : "Dziękuję."}
          {known && ` Tak wyglądają zgłoszenia z ostatnich ${known.days} dni.`}
        </p>
        {known && <Range reports={known} />}
      </section>
    );
  }

  return (
    <section className="share" id="zgloszenie">
      <div>
        <h2>Zgłoś tę rozmowę</h2>
        <p>Zgłoszenia pokazują innym, za kogo podają się teraz oszuści. To nie to samo co zgłoszenie na policji.</p>
      </div>
      <form onSubmit={send}>
        <fieldset disabled={step === "sending"}>
          <legend>Za kogo podawał się rozmówca?</legend>
          {rules.callers.map(({ id, name }) => (
            <label key={id}>
              <input type="radio" name="caller" value={id} checked={caller === id} onChange={() => choose(id)} />
              {name}
            </label>
          ))}
        </fieldset>
        <p>
          {example
            ? "To przykład, więc nic nie zostanie wysłane."
            : `Wysyłam tylko tę odpowiedź i nazwy sztuczek: ${named(tricks)}. Dźwięk i tekst rozmowy zostają u Ciebie.`}
        </p>
        <button aria-disabled={step === "sending"}>{step === "sending" ? "Wysyłam" : "Zgłoś"}</button>
        {problem ? (
          <p role="alert">{problem}</p>
        ) : (
          <p role="status">{slow && "Serwer się budzi. To może potrwać około minuty."}</p>
        )}
      </form>
    </section>
  );
}
