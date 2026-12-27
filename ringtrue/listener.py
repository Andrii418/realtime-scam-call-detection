from collections.abc import Callable, Iterable
from dataclasses import dataclass, field

import numpy as np

from ringtrue.features import encode, words_of
from ringtrue.paths import WEB_MODELS
from ringtrue.tricks import TRICKS
from ringtrue.verdict import CALM, HANG_UP, judge

CARRIED = 10
REMEMBERED = 12
AT_ONCE = 40
MARKED_FROM = 0.5

Score = Callable[[list[str]], tuple[np.ndarray, np.ndarray]]


@dataclass
class Heard:
    text: str
    tricks: dict[str, float]
    state: str


def strongest(readings: Iterable[dict[str, float]]) -> dict[str, float]:
    best = {}
    for reading in readings:
        for trick, chance in reading.items():
            best[trick] = max(chance, best.get(trick, 0.0))
    return best


@dataclass
class Listener:
    score: Score
    tail: list[str] = field(default_factory=list)
    recent: list[dict[str, float]] = field(default_factory=list)
    state: str = CALM

    def find(self, words: list[str], carried: int) -> dict[str, float]:
        chances, weights = self.score(words)
        return {
            trick: float(chances[number])
            for number, trick in enumerate(TRICKS)
            if weights[carried:, number].sum() >= 0.5
        }

    def read(self, words: list[str]) -> dict[str, float]:
        readings = [self.find(words, 0)]
        if self.tail:
            readings.append(self.find(self.tail + words, len(self.tail)))
        self.tail = (self.tail + words)[-CARRIED:]
        return strongest(readings)

    def hear(self, text: str) -> Heard:
        words = words_of(text)
        if not words:
            return Heard(text, {}, self.state)
        found = strongest(self.read(words[start : start + AT_ONCE]) for start in range(0, len(words), AT_ONCE))
        self.recent = [*self.recent, found][-REMEMBERED:]
        if self.state != HANG_UP:
            self.state = judge(strongest(self.recent))
        return Heard(text, {trick: chance for trick, chance in found.items() if chance >= MARKED_FROM}, self.state)


def scorer(run: Callable[[np.ndarray], tuple[np.ndarray, np.ndarray]]) -> Score:
    def score(words: list[str]) -> tuple[np.ndarray, np.ndarray]:
        pieces, owners = encode(words)
        logits, weights = run(pieces[None])
        shares = np.zeros((len(words), len(TRICKS)))
        np.add.at(shares, owners[1:-1], weights[0, 1:-1])
        return 1 / (1 + np.exp(-logits[0])), shares

    return score


def torch_scorer(network) -> Score:
    import torch

    device = next(network.parameters()).device

    def run(pieces: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        with torch.inference_mode():
            logits, weights = network(torch.from_numpy(pieces).to(device))
        return logits.float().cpu().numpy(), weights.float().cpu().numpy()

    return scorer(run)


def packed_scorer() -> Score:
    import onnxruntime

    session = onnxruntime.InferenceSession(WEB_MODELS / "tricks.onnx")
    return scorer(lambda pieces: session.run(None, {"pieces": pieces}))
