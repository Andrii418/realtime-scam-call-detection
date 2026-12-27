import json
import random
import re
from dataclasses import dataclass
from pathlib import Path

from ringtrue.paths import PHRASES
from ringtrue.tricks import TRICKS

DIGITS = ("zero", "jeden", "dwa", "trzy", "cztery", "pięć", "sześć", "siedem", "osiem", "dziewięć")


@dataclass(frozen=True)
class Phrase:
    key: str
    template: str
    tricks: frozenset[str]
    kind: str


def read_sections(path: Path) -> list[tuple[str, str]]:
    section, lines = "", []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("["):
            section = line.strip("[] ")
        elif line.strip():
            lines.append((section, line.strip()))
    return lines


def tricks_in(names: str) -> frozenset[str]:
    tricks = frozenset(names.split())
    if not tricks <= set(TRICKS):
        raise ValueError(f"unknown trick in {names}")
    return tricks


def load_phrases() -> list[Phrase]:
    phrases = []
    for kind in ("tricks", "ordinary", "replies"):
        for number, (section, template) in enumerate(read_sections(PHRASES / f"{kind}.txt")):
            tricks = tricks_in(section) if kind == "tricks" else frozenset()
            phrases.append(Phrase(f"{kind}-{number}", template, tricks, kind))
    return phrases


def load_lessons() -> list[list[Phrase]]:
    lessons = []
    for call in (PHRASES / "lessons.txt").read_text(encoding="utf-8").strip().split("\n\n"):
        title, *lines = call.splitlines()
        lesson = []
        for number, line in enumerate(lines):
            marked, text = line.split(" | ", 1)
            lesson.append(Phrase(f"{title[2:]}-{number}", text, tricks_in(marked.strip("-")), "lessons"))
        lessons.append(lesson)
    return lessons


def load_synonyms() -> dict[tuple[str, ...], list[tuple[str, ...]]]:
    others = {}
    for line in (PHRASES / "synonyms.txt").read_text(encoding="utf-8").splitlines():
        group = [tuple(option.split()) for option in line.split("|") if option.strip()]
        for option in group:
            others.setdefault(option, []).extend(other for other in group if other != option)
    return others


def load_slots() -> dict[str, list[str]]:
    return json.loads((PHRASES / "slots.json").read_text(encoding="utf-8"))


def every_word() -> set[str]:
    texts = [path.read_text(encoding="utf-8") for path in PHRASES.iterdir()]
    return {word.lower() for text in texts for word in re.findall(r"[^\W\d_]+", text)}


def expand(template: str, slots: dict[str, list[str]], chance: random.Random) -> str:
    def choose(found: re.Match) -> str:
        return chance.choice(found.group(1).split("|"))

    def fill(found: re.Match) -> str:
        if found.group(1) == "cyfry":
            return " ".join(chance.choice(DIGITS) for _ in range(chance.randint(4, 6)))
        return chance.choice(slots[found.group(1)])

    text = re.sub(r"\{(\w+)\}", fill, re.sub(r"\(([^()]*)\)", choose, template))
    return re.sub(r"\s+([,.?!])", r"\1", re.sub(r"\s+", " ", text)).strip()
