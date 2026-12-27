import json
import re
from functools import lru_cache

import numpy as np

from ringtrue.paths import VOCABULARY

START, PADDING, END, UNKNOWN, MASK = range(5)
LONGEST_PIECE = 16


def words_of(text: str) -> list[str]:
    return re.findall(r"[^\W\d_]+", re.sub(r"[-'’]", "", text.lower()))


@lru_cache(maxsize=1)
def load_vocabulary() -> dict[str, tuple[int, float]]:
    stored = json.loads(VOCABULARY.read_text(encoding="utf-8"))
    pairs = zip(stored["pieces"], stored["scores"], strict=True)
    return {piece: (place, score) for place, (piece, score) in enumerate(pairs) if place > MASK}


@lru_cache(maxsize=300_000)
def split(word: str) -> tuple[int, ...]:
    vocabulary, text = load_vocabulary(), f"▁{word}"
    best = [(0.0, 0, UNKNOWN)] + [(-1e9, 0, UNKNOWN)] * len(text)
    for end in range(1, len(text) + 1):
        for start in range(max(0, end - LONGEST_PIECE), end):
            place, score = vocabulary.get(text[start:end], (UNKNOWN, -50.0 * (end - start)))
            if best[start][0] + score > best[end][0]:
                best[end] = (best[start][0] + score, start, place)
    pieces, end = [], len(text)
    while end:
        _, start, place = best[end]
        pieces.append(place)
        end = start
    return tuple(reversed(pieces))


def encode(words: list[str]) -> tuple[np.ndarray, np.ndarray]:
    pieces, owners = [START], [-1]
    for number, word in enumerate(words):
        found = split(word)
        pieces += found
        owners += [number] * len(found)
    return np.array([*pieces, END], dtype=np.int64), np.array([*owners, -1], dtype=np.int64)
