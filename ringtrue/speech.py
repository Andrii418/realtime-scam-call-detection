import argparse
import json
import os
import random
import re
import shutil
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import soundfile
from scipy.signal import butter, resample_poly, sosfilt

from ringtrue.paths import BUILD, HEARD, SPEECH_MODEL, VOICES
from ringtrue.phrases import expand, load_lessons, load_phrases, load_slots

RATE = 16000
SPEAKERS = ("gosia", "darkman")
ATTEMPTS = 3
SPOKEN = {"SMS": "esemes", "BLIK": "blik", "PIN": "pin", "PESEL": "pesel", "ZUS": "zus", "AnyDesk": "eni desk"}
SPOKEN |= {"TeamViewer": "tim wjuwer", "QuickSupport": "kwik saport", "mBank": "em bank", "QuickBooks": "kwik buks"}


def spoken(text: str) -> str:
    for written, said in SPOKEN.items():
        text = re.sub(rf"{written}(?:-(?=\w))?", said, text)
    return text


def say(lines: list[str], speaker: str, folder: Path, pace: float = 1.0) -> list[Path]:
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    script = folder / "lines.txt"
    script.write_text("\n".join(spoken(line) for line in lines), encoding="utf-8")
    voice = VOICES / f"pl_PL-{speaker}-medium.onnx"
    command = [sys.executable, "-m", "piper", "-m", str(voice), "-i", str(script), "-d", str(folder)]
    quiet = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}
    for _ in range(ATTEMPTS):
        done = subprocess.run([*command, "--length-scale", str(pace)], env=os.environ | {"PYTHONUTF8": "1"}, **quiet)
        if done.returncode == 0:
            break
    else:
        raise RuntimeError(f"the voice stopped with code {done.returncode}")
    files = sorted(folder.glob("*.wav"), key=lambda file: int(re.sub(r"\D", "", file.stem)))
    if len(files) != len(lines):
        raise RuntimeError(f"expected {len(lines)} recordings, got {len(files)}")
    return files


def load(file: Path) -> np.ndarray:
    sound, rate = soundfile.read(file, dtype="float32")
    sound = sound.mean(axis=1) if sound.ndim > 1 else sound
    return resample_poly(sound, RATE, rate).astype(np.float32) if rate != RATE else sound


def over_the_phone(sound: np.ndarray, noise: float, echo: float, source: np.random.Generator) -> np.ndarray:
    heard = sosfilt(butter(4, (300, 3400), "bandpass", fs=RATE, output="sos"), sound)
    if echo > 0:
        tail = source.standard_normal(int(RATE * 0.25)) * np.exp(-np.arange(int(RATE * 0.25)) / (RATE * 0.05))
        room = np.convolve(heard, tail / np.sqrt((tail**2).sum()))[: len(heard)]
        heard = heard + echo * room
    level = np.sqrt((heard**2).mean()) + 1e-6
    heard = heard + source.standard_normal(len(heard)) * level * noise
    return (heard / (np.abs(heard).max() + 1e-6) * 0.7).astype(np.float32)


def hear(sound: np.ndarray, model) -> str:
    import vosk

    recogniser = vosk.KaldiRecognizer(model, RATE)
    padded = np.concatenate([np.zeros(RATE // 5, np.float32), sound, np.zeros(RATE // 2, np.float32)])
    recogniser.AcceptWaveform((padded * 32767).astype(np.int16).tobytes())
    return json.loads(recogniser.FinalResult())["text"]


def transcribe(files: list[Path], seed: int) -> list[str]:
    import vosk

    vosk.SetLogLevel(-1)
    model = vosk.Model(str(SPEECH_MODEL))
    chance, source = random.Random(seed), np.random.default_rng(seed)
    texts = []
    for file in files:
        sound = load(file)
        if chance.random() < 0.7:
            sound = over_the_phone(sound, chance.uniform(0.0, 0.12), chance.choice((0, 0.2, 0.5)), source)
        texts.append(hear(sound, model))
    return texts


def share(rows: list, parts: int) -> list[list]:
    return [rows[start::parts] for start in range(parts)]


def main() -> None:
    options = argparse.ArgumentParser()
    options.add_argument("--variants", type=int, default=3)
    options.add_argument("--workers", type=int, default=5)
    chosen = options.parse_args()
    chance, slots = random.Random(7), load_slots()
    known = HEARD.read_text(encoding="utf-8").splitlines() if HEARD.exists() else []
    done = {json.loads(line)["template"] for line in known}
    said = load_phrases() + [line for lesson in load_lessons() for line in lesson]
    phrases = [phrase for phrase in said if phrase.template not in done] * chosen.variants
    if not phrases:
        print("every phrase has already been heard")
        return
    rows = [(phrase, expand(phrase.template, slots, chance)) for phrase in phrases]
    rows = list({text: (phrase, text) for phrase, text in rows}.values())
    chance.shuffle(rows)
    batches = share(rows, 4)
    jobs = [(batch, SPEAKERS[number % 2], (0.9, 1.0, 1.1, 0.95)[number]) for number, batch in enumerate(batches)]
    with ProcessPoolExecutor(len(jobs)) as pool:
        waiting = [
            pool.submit(say, [text for _, text in batch], speaker, BUILD / "speech" / str(number), pace)
            for number, (batch, speaker, pace) in enumerate(jobs)
        ]
        recordings = [job.result() for job in waiting]
    pairs = [pair for batch, files in zip(batches, recordings, strict=True) for pair in zip(batch, files, strict=True)]
    groups = share(pairs, chosen.workers)
    with ProcessPoolExecutor(chosen.workers) as pool:
        waiting = [pool.submit(transcribe, [file for _, file in group], seed) for seed, group in enumerate(groups)]
        with HEARD.open("a", encoding="utf-8", newline="\n") as output:
            for group, job in zip(groups, waiting, strict=True):
                for ((phrase, text), _), heard in zip(group, job.result(), strict=True):
                    row = {"template": phrase.template, "said": text, "heard": heard}
                    output.write(json.dumps(row, ensure_ascii=False) + "\n")
    print(f"{len(pairs)} sentences heard")


if __name__ == "__main__":
    main()
