import json
import random
from collections import defaultdict
from dataclasses import dataclass

import numpy as np

from ringtrue.features import PADDING, encode, words_of
from ringtrue.listener import CARRIED
from ringtrue.paths import HEARD
from ringtrue.phrases import Phrase, expand, load_slots, load_synonyms
from ringtrue.tricks import TRICKS

LONGEST = 50
UNSURE = -1.0
KEPT = {"nie", "nikomu", "nigdy", "nikt", "żadnego", "żadnych", "nic", "bez"}
FILLERS = ("no", "więc", "proszę pani", "proszę pana", "tak", "dobrze", "po prostu", "yyy")


@dataclass
class Sample:
    words: list[str]
    marks: np.ndarray


def load_heard() -> dict[str, list[str]]:
    heard = defaultdict(list)
    if HEARD.exists():
        for line in HEARD.read_text(encoding="utf-8").splitlines():
            row = json.loads(line)
            if len(words_of(row["heard"])) >= 0.6 * len(words_of(row["said"])):
                heard[row["template"]].append(row["heard"])
    return dict(heard)


class Mixer:
    def __init__(
        self,
        phrases: list[Phrase],
        seed: int,
        heard: dict[str, list[str]] | None = None,
        lessons: list[list[Phrase]] | None = None,
        from_lessons: float = 0.5,
    ):
        self.chance = random.Random(seed)
        self.lessons = lessons or []
        self.from_lessons = from_lessons if lessons else 0.0
        self.slots = load_slots()
        self.synonyms = load_synonyms()
        self.heard = heard or {}
        self.plain = [phrase for phrase in phrases if not phrase.tricks]
        self.by_trick = {trick: [phrase for phrase in phrases if trick in phrase.tricks] for trick in TRICKS}

    def reword(self, words: list[str]) -> list[str]:
        reworded, place = [], 0
        while place < len(words):
            for size in (3, 2, 1):
                others = self.synonyms.get(tuple(words[place : place + size]))
                if others and self.chance.random() < 0.35:
                    reworded += self.chance.choice(others)
                    place += size
                    break
            else:
                reworded.append(words[place])
                place += 1
        return reworded

    def say(self, phrase: Phrase) -> list[str]:
        recorded = self.heard.get(phrase.template)
        if recorded and self.chance.random() < 0.4:
            return self.reword(words_of(self.chance.choice(recorded)))
        words = self.reword(words_of(expand(phrase.template, self.slots, self.chance)))
        words = [word for word in words if word in KEPT or self.chance.random() > 0.04]
        words = [word[:-1] if len(word) > 4 and self.chance.random() < 0.03 else word for word in words]
        if self.chance.random() < 0.15:
            place = self.chance.randint(0, len(words))
            words[place:place] = self.chance.choice(FILLERS).split()
        return words

    def sample(self) -> Sample:
        return self.part_of_a_call() if self.chance.random() < self.from_lessons else self.mixed_phrases()

    def part_of_a_call(self) -> Sample:
        lesson = self.chance.choice(self.lessons)
        first = self.chance.randrange(len(lesson))
        words, marks = [], []
        if first and self.chance.random() < 0.5:
            words = self.say(lesson[first - 1])[-CARRIED:]
            marks = [[UNSURE * (trick in lesson[first - 1].tricks) for trick in TRICKS]] * len(words)
        for line in lesson[first : first + self.chance.choice((1, 1, 1, 2, 2, 3))]:
            said = self.say(line)
            words = words + said
            marks = marks + [[float(trick in line.tricks) for trick in TRICKS]] * len(said)
        return Sample(words[:LONGEST], np.array(marks[:LONGEST], dtype=np.float32)) if words else self.sample()

    def mixed_phrases(self) -> Sample:
        picked = []
        if self.chance.random() < 0.6:
            for _ in range(self.chance.choice((1, 1, 1, 2, 2, 3))):
                picked.append(self.chance.choice(self.by_trick[self.chance.choice(TRICKS)]))
        for _ in range(self.chance.choice((0, 0, 1, 1, 2)) if picked else self.chance.choice((1, 1, 2, 2, 3, 4))):
            picked.append(self.chance.choice(self.plain))
        self.chance.shuffle(picked)
        words, marks = [], []
        for phrase in picked:
            said = self.say(phrase)
            words += said
            marks += [[trick in phrase.tricks for trick in TRICKS]] * len(said)
        if not words:
            return self.sample()
        return Sample(words[:LONGEST], np.array(marks[:LONGEST], dtype=np.float32))


def stack(samples: list[Sample]) -> tuple[np.ndarray, np.ndarray]:
    encoded = [encode(sample.words) for sample in samples]
    longest = max(len(pieces) for pieces, _ in encoded)
    pieces = np.full((len(samples), longest), PADDING, dtype=np.int64)
    marks = np.zeros((len(samples), longest, len(TRICKS)), dtype=np.float32)
    for row, (sample, (found, owners)) in enumerate(zip(samples, encoded, strict=True)):
        pieces[row, : len(found)] = found
        marks[row, 1 : len(found) - 1] = sample.marks[owners[1:-1]]
    return pieces, marks
