import json

import numpy as np
import pytest
import soundfile

from ringtrue import check
from ringtrue.paths import ROOT, WEB_RULES
from ringtrue.rules import rules, unbroken
from ringtrue.speech import RATE, load
from ringtrue.texts import REASONS, STATES
from ringtrue.tricks import TRICKS
from ringtrue.verdict import CALM, CAUTION, HANG_UP

SAMPLES = ROOT / "web" / "public" / "calls"


@pytest.fixture
def transcript(tmp_path):
    lines = "Dzwonię z działu bezpieczeństwa banku.", "", "Kto mówi?", "Proszę podać kod BLIK z aplikacji."
    file = tmp_path / "call.txt"
    file.write_text("\n".join(lines), encoding="utf-8")
    return file


def test_page_has_the_current_rules_and_texts():
    assert json.loads(WEB_RULES.read_text(encoding="utf-8")) == rules()


def test_a_single_letter_never_ends_a_line_on_the_page():
    assert unbroken("W strachu i z bliska") == "W\xa0strachu i\xa0z\xa0bliska"


def test_every_state_and_trick_has_its_words():
    assert list(STATES) == [CALM, CAUTION, HANG_UP]
    assert list(REASONS) == list(TRICKS)


def test_transcript_is_read_line_by_line(transcript, capsys):
    check.main([str(transcript)])
    printed = capsys.readouterr().out.splitlines()
    assert printed[:3] == [
        "  Dzwonię z działu bezpieczeństwa banku.  [podaje się za kogoś]",
        "  Kto mówi?",
        "! Proszę podać kod BLIK z aplikacji.  [chce kodu lub hasła]",
    ]
    assert printed[4].startswith("Brzmi fałszywie.")
    assert [line.split(":")[0] for line in printed[5:]] == ["- podaje się za kogoś", "- chce kodu lub hasła"]


def test_result_can_be_read_by_another_program(transcript, capsys):
    check.main([str(transcript), "--json"])
    result = json.loads(capsys.readouterr().out)
    assert result["state"] == HANG_UP
    assert result["tricks"] == ["impersonation", "secret"]
    assert [line["state"] for line in result["lines"]] == [CALM, CALM, HANG_UP]


@pytest.mark.parametrize(("name", "state"), [("bank", HANG_UP), ("courier", CALM)])
def test_recording_is_heard_and_judged(name, state):
    lines = list(check.check(SAMPLES / f"{name}.mp3"))
    times = [line.at for line in lines]
    assert len(lines) > 4 and times == sorted(times)
    assert check.worst(lines) == state


def test_speech_model_of_the_page_is_enough(tmp_path, monkeypatch):
    monkeypatch.setattr(check, "SPEECH_MODEL", tmp_path / "missing")
    monkeypatch.setattr(check, "BUILD", tmp_path)
    assert {part.name for part in check.speech_model().iterdir()} >= {"am", "conf", "graph", "ivector"}


def test_both_sides_of_a_stereo_recording_are_heard(tmp_path):
    sides = np.stack([np.full(RATE, 0.5), np.zeros(RATE)], axis=1)
    soundfile.write(tmp_path / "stereo.wav", sides, RATE)
    assert load(tmp_path / "stereo.wav") == pytest.approx(np.full(RATE, 0.25), abs=0.001)


def test_the_worst_moment_counts_and_silence_is_not_called_calm():
    lines = [check.Line(None, "a", ["fear"], CAUTION), check.Line(None, "b", [], CALM)]
    assert check.closing(lines).startswith(STATES[CAUTION]["ending"])
    assert check.closing([]) == check.UNHEARD


def test_wrong_files_are_refused(tmp_path, capsys):
    broken = tmp_path / "broken.mp3"
    broken.write_bytes(b"this is not a recording")
    for file, problem in ((tmp_path / "missing.wav", "there is no file"), (broken, "is not a WAV")):
        with pytest.raises(SystemExit):
            check.main([str(file)])
        assert problem in capsys.readouterr().err
