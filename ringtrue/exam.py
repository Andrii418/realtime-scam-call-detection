import argparse
import json

from ringtrue.calls import load_calls
from ringtrue.listener import Listener, Score, packed_scorer
from ringtrue.paths import BUILD
from ringtrue.verdict import CALM, CAUTION, HANG_UP

MARKS = {"calm": " ", "caution": "?", "hang_up": "!"}


def lines_of(name: str, spoken: bool) -> list[tuple[dict, list[str]]]:
    calls = load_calls(name)
    if not spoken:
        return [(call, [line for _, line in call["lines"]]) for call in calls]
    heard = json.loads((BUILD / "calls" / f"{name}.json").read_text(encoding="utf-8"))
    return [(call, heard[call.get("id") or call["name"]]) for call in calls]


def replay(lines: list[str], score: Score, show: bool) -> str:
    listener = Listener(score)
    for line in lines:
        heard = listener.hear(line)
        if show:
            print(f"  {MARKS[heard.state]} {line}  {sorted(heard.tricks) if heard.tricks else ''}")
    return listener.state


def report(calls: list[tuple], score: Score, show: bool) -> None:
    states = {True: [], False: []}
    for call, lines in calls:
        if show:
            print(f"\n{call['name']} ({'scam' if call['scam'] else 'ordinary'})")
        state = replay(lines, score, show)
        states[call["scam"]].append(state)
        print(f"{state:8} {call['name']}")
    for scam, name in ((True, "scams"), (False, "ordinary calls")):
        print(f"{name}: " + ", ".join(f"{states[scam].count(state)} {state}" for state in (CALM, CAUTION, HANG_UP)))


def main() -> None:
    options = argparse.ArgumentParser()
    options.add_argument("calls", choices=("samples", "long", "exam"))
    options.add_argument("--spoken", action="store_true")
    options.add_argument("--quiet", action="store_true")
    chosen = options.parse_args()
    report(lines_of(chosen.calls, chosen.spoken), packed_scorer(), not chosen.quiet)


if __name__ == "__main__":
    main()
