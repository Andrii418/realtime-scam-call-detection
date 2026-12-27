import json
from pathlib import Path

import pytest

from ringtrue.listener import Listener, packed_scorer

SHARED = json.loads((Path(__file__).parent / "shared.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def score():
    return packed_scorer()


@pytest.mark.parametrize(("text", "tricks"), SHARED["sentences"])
def test_packed_model_hears_the_tricks(score, text, tricks):
    assert sorted(Listener(score).hear(text).tricks) == sorted(tricks)


def test_harmless_sentences_in_a_row_stay_calm(score):
    listener = Listener(score)
    assert {listener.hear(text).state for text in SHARED["harmless"]} == {"calm"}
