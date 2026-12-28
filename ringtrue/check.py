import argparse
import json
import tarfile
from collections.abc import Iterable, Iterator
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
import soundfile
import vosk

from ringtrue.listener import Listener, packed_scorer
from ringtrue.paths import BUILD, SPEECH_MODEL, WEB_MODELS
from ringtrue.speech import RATE, load
from ringtrue.texts import REASONS, STATES
from ringtrue.tricks import NAMES
from ringtrue.verdict import CALM, CAUTION, HANG_UP

CHUNK = 4096
MARKS = {CALM: " ", CAUTION: "?", HANG_UP: "!"}
UNHEARD = "Nie padło żadne wyraźne zdanie, więc nie wiadomo, co to była za rozmowa."


@dataclass
class Line:
    at: float | None
    text: str
    tricks: list[str]
    state: str


def speech_model() -> Path:
    if SPEECH_MODEL.exists():
        return SPEECH_MODEL
    unpacked = BUILD / "model"
    if not (unpacked / "README").exists():
        with tarfile.open(WEB_MODELS / "speech" / "polish.tar.gz") as archive:
            archive.extractall(BUILD, filter="data")
    return unpacked


def written(file: Path) -> Iterator[tuple[None, str]]:
    for line in file.read_text(encoding="utf-8").splitlines():
        if line.strip():
            yield None, line.strip()


def spoken(file: Path) -> Iterator[tuple[float, str]]:
    vosk.SetLogLevel(-1)
    recogniser = vosk.KaldiRecognizer(vosk.Model(str(speech_model())), RATE)
    recogniser.SetWords(True)

    def sentence(result: str) -> Iterator[tuple[float, str]]:
        found = json.loads(result)
        if found["text"]:
            yield found["result"][0]["start"], found["text"]

    data = (np.clip(load(file), -1, 1) * 32767).astype(np.int16)
    for start in range(0, len(data), CHUNK):
        if recogniser.AcceptWaveform(data[start : start + CHUNK].tobytes()):
            yield from sentence(recogniser.Result())
    yield from sentence(recogniser.FinalResult())


def judged(said: Iterable[tuple[float | None, str]]) -> Iterator[Line]:
    listener = Listener(packed_scorer())
    for at, text in said:
        heard = listener.hear(text)
        yield Line(at, text, list(heard.tricks), heard.state)


def check(file: Path) -> Iterator[Line]:
    return judged(written(file) if file.suffix == ".txt" else spoken(file))


def worst(lines: list[Line]) -> str:
    return max((line.state for line in lines), key=list(MARKS).index, default=CALM)


def tricks_of(lines: list[Line]) -> list[str]:
    return list(dict.fromkeys(trick for line in lines for trick in line.tricks))


def shown(line: Line) -> str:
    time = "" if line.at is None else f"{int(line.at // 60)}:{int(line.at % 60):02} "
    tricks = f"  [{', '.join(NAMES[trick] for trick in line.tricks)}]" if line.tricks else ""
    return f"{time}{MARKS[line.state]} {line.text}{tricks}"


def closing(lines: list[Line]) -> str:
    if not lines:
        return UNHEARD
    state = worst(lines)
    reasons = [] if state == CALM else [f"- {NAMES[trick]}: {REASONS[trick]}" for trick in tricks_of(lines)]
    return "\n".join([f"{STATES[state]['ending']} {STATES[state]['closing']}", *reasons])


def main(arguments: list[str] | None = None) -> None:
    options = argparse.ArgumentParser(description="Checks a recording or a transcript of a call")
    options.add_argument("file", type=Path, help="WAV, MP3, OGG or FLAC, or TXT with one sentence in a line")
    options.add_argument("--json", action="store_true", help="print the result as JSON")
    chosen = options.parse_args(arguments)
    if not chosen.file.is_file():
        options.error(f"there is no file {chosen.file}")
    lines = []
    try:
        for line in check(chosen.file):
            lines.append(line)
            if not chosen.json:
                print(shown(line), flush=True)
    except soundfile.LibsndfileError:
        options.error(f"{chosen.file} is not a WAV, MP3, OGG or FLAC recording")
    if chosen.json:
        result = {"state": worst(lines), "tricks": tricks_of(lines), "lines": [asdict(line) for line in lines]}
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(f"\n{closing(lines)}")


if __name__ == "__main__":
    main()
