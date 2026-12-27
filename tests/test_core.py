import json
from pathlib import Path

import numpy as np
import pytest

from ringtrue.features import END, START, UNKNOWN, encode, split, words_of
from ringtrue.listener import AT_ONCE, CARRIED, REMEMBERED, Listener
from ringtrue.phrases import Phrase, expand, load_lessons, load_phrases, load_slots
from ringtrue.samples import UNSURE, Mixer, stack
from ringtrue.tricks import TRICKS
from ringtrue.verdict import WEIGHTS, judge

SHARED = json.loads((Path(__file__).parent / "shared.json").read_text(encoding="utf-8"))


def test_words_ignore_case_and_punctuation():
    assert words_of("Kod z SMS-a, proszę!") == ["kod", "z", "smsa", "proszę"]


def test_encoding_remembers_which_word_a_piece_belongs_to():
    pieces, owners = encode(words_of("proszę podyktować kodzik"))
    assert pieces[0] == START and pieces[-1] == END
    assert owners[0] == owners[-1] == -1
    assert list(np.unique(owners[1:-1])) == [0, 1, 2]
    assert (np.diff(owners[1:-1]) >= 0).all()


def test_unknown_letters_do_not_break_splitting():
    assert UNKNOWN in split("дом")
    assert UNKNOWN not in split("źdźbło")


@pytest.mark.parametrize(("chances", "state"), SHARED["verdicts"])
def test_verdict(chances, state):
    assert judge(chances) == state


@pytest.mark.parametrize("trick", TRICKS)
def test_one_trick_alone_never_says_hang_up(trick):
    assert judge({trick: 1.0}) != "hang_up"


def test_every_trick_has_a_weight_and_phrases():
    phrases = load_phrases()
    assert set(WEIGHTS) == set(TRICKS)
    for trick in TRICKS:
        assert sum(trick in phrase.tricks for phrase in phrases) >= 20


def test_phrases_expand_without_leftovers():
    import random

    chance, slots = random.Random(1), load_slots()
    for phrase in load_phrases():
        text = expand(phrase.template, slots, chance)
        assert not set("(){}|") & set(text), phrase.template


def test_samples_mark_only_words_of_a_trick():
    mixer = Mixer(load_phrases(), 1)
    samples = [mixer.sample() for _ in range(50)]
    pieces, marks = stack(samples)
    assert pieces.shape == marks.shape[:2]
    for row, sample in enumerate(samples):
        length = len(encode(sample.words)[0])
        assert (marks[row, 0] == 0).all() and (marks[row, length - 1 :] == 0).all()
        assert (marks[row].max(0) == sample.marks.max(0)).all()


def test_labelled_calls_are_clean():
    lessons = load_lessons()
    lines = [line.template for lesson in lessons for line in lesson]
    assert all(len(lesson) >= 4 for lesson in lessons)
    assert not set("(){}|") & set("".join(lines))
    assert any(not any(line.tricks for line in lesson) for lesson in lessons)


def test_words_carried_from_the_line_before_are_not_judged():
    asked = Phrase("a", "proszę podyktować kod z wiadomości", frozenset({"secret"}), "lessons")
    answered = Phrase("b", "zaraz poszukam okularów", frozenset(), "lessons")
    mixer = Mixer([], 1, lessons=[[asked, answered]], from_lessons=1.0)
    secret, seen = TRICKS.index("secret"), set()
    for sample in (mixer.sample() for _ in range(200)):
        values = set(sample.marks[:, secret])
        assert (np.delete(sample.marks, secret, axis=1) == 0).all()
        seen |= values
        if UNSURE in values:
            assert 1 not in values
    assert seen == {0, 1, UNSURE}


def scorer(found: dict[str, str]):
    def score(words: list[str]):
        chances, weights = np.zeros(len(TRICKS)), np.zeros((len(words), len(TRICKS)))
        for word, trick in found.items():
            if word in words:
                chances[TRICKS.index(trick)] = 0.99
                weights[words.index(word), TRICKS.index(trick)] = 1.0
        return chances, weights

    return score


def test_listener_adds_up_tricks_from_the_call():
    listener = Listener(scorer({"bank": "impersonation", "przelew": "transfer", "blik": "secret"}))
    assert listener.hear("dzwonię bank").state == "calm"
    assert listener.hear("ładna pogoda").state == "calm"
    assert listener.hear("proszę o przelew").state == "caution"
    last = listener.hear("teraz blik")
    assert last.state == "hang_up"
    assert list(last.tricks) == ["secret"]


def test_listener_forgets_what_was_said_long_ago():
    listener = Listener(scorer({"blik": "secret"}))
    assert listener.hear("proszę o blik").state == "caution"
    states = [listener.hear("ładna pogoda").state for _ in range(REMEMBERED)]
    assert states[0] == "caution" and states[-1] == "calm"


def test_listener_keeps_the_alarm_until_the_end_of_the_call():
    listener = Listener(scorer({"bank": "impersonation", "blik": "secret"}))
    assert listener.hear("tu bank proszę o blik").state == "hang_up"
    assert {listener.hear("ładna pogoda").state for _ in range(REMEMBERED * 2)} == {"hang_up"}


def test_listener_counts_a_doubtful_trick_but_does_not_show_it():
    chances = np.zeros(len(TRICKS))
    chances[TRICKS.index("secret")], chances[TRICKS.index("transfer")] = 0.95, 0.45
    heard = Listener(lambda words: (chances, np.full((len(words), len(TRICKS)), 1 / len(words)))).hear("no nie wiem")
    assert list(heard.tricks) == ["secret"]
    assert heard.state == "hang_up"


def test_listener_does_not_repeat_a_trick_from_the_previous_sentence():
    listener = Listener(scorer({"blik": "secret"}))
    listener.hear("proszę o blik")
    assert not listener.hear("dobrze już podaję").tricks


def test_listener_reads_a_very_long_sentence_in_parts():
    lengths, score = [], scorer({"blik": "secret"})

    def watched(words: list[str]):
        lengths.append(len(words))
        return score(words)

    listener = Listener(watched)
    assert list(listener.hear("no " * 300 + "blik " + "no " * 80).tricks) == ["secret"]
    assert max(lengths) <= AT_ONCE + CARRIED


def test_browser_tests_expect_the_same_pieces():
    expected = json.loads((Path(__file__).parents[1] / "web" / "tests" / "features.json").read_text(encoding="utf-8"))
    for text, words in zip(SHARED["features"], expected, strict=True):
        assert [{"word": word, "pieces": list(split(word))} for word in words_of(text)] == words
