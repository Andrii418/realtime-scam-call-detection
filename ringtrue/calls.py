import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import soundfile

from ringtrue.paths import BUILD, CALLS, ROOT, SPEECH_MODEL
from ringtrue.speech import RATE, load, over_the_phone, say

VOICES_OF = {"caller": "darkman", "owner": "gosia"}
SWAPPED = {"caller": "gosia", "owner": "darkman"}
CHUNK = 4096


def load_calls(name: str) -> list[dict]:
    return json.loads((CALLS / f"{name}.json").read_text(encoding="utf-8"))


def record(call: dict, folder: str, voices: dict[str, str], seed: int) -> np.ndarray:
    source = np.random.default_rng(seed)
    spoken = {}
    for role, voice in voices.items():
        places = [place for place, (speaker, _) in enumerate(call["lines"]) if speaker == role]
        files = say([call["lines"][place][1] for place in places], voice, BUILD / "calls" / folder / role)
        spoken |= dict(zip(places, map(load, files), strict=True))
    parts = [np.zeros(RATE // 2, np.float32)]
    for place, (role, _) in enumerate(call["lines"]):
        noise, echo = (0.03, 0.15) if role == "caller" else (0.01, 0.0)
        parts += [over_the_phone(spoken[place], noise, echo, source) if role == "caller" else spoken[place] * 0.8]
        parts += [np.zeros(int(RATE * source.uniform(0.6, 0.9)), np.float32)]
    return np.concatenate(parts)


def sentences(sound: np.ndarray, model) -> list[str]:
    import vosk

    recogniser = vosk.KaldiRecognizer(model, RATE)
    data, texts = (np.clip(sound, -1, 1) * 32767).astype(np.int16), []
    for start in range(0, len(data), CHUNK):
        if recogniser.AcceptWaveform(data[start : start + CHUNK].tobytes()):
            texts.append(json.loads(recogniser.Result())["text"])
    texts.append(json.loads(recogniser.FinalResult())["text"])
    return [text for text in texts if text]


def voice_and_hear(name: str, calls: list[tuple[int, dict]]) -> dict[str, list[str]]:
    import vosk

    vosk.SetLogLevel(-1)
    model, heard = vosk.Model(str(SPEECH_MODEL)), {}
    for number, call in calls:
        key = call.get("id") or call["name"]
        voices = SWAPPED if name != "samples" and number % 2 else VOICES_OF
        sound = record(call, f"{name}-{number}", voices, number)
        soundfile.write(BUILD / "calls" / f"{name}-{number}.wav", sound, RATE)
        if name == "samples":
            target = ROOT / "web" / "public" / "calls" / f"{key}.mp3"
            target.parent.mkdir(parents=True, exist_ok=True)
            soundfile.write(target, sound, RATE, format="MP3")
        heard[key] = sentences(sound, model)
    return heard


def outline(sound: np.ndarray, points: int = 64) -> list[int]:
    loudness = [float(np.sqrt(np.mean(part**2))) for part in np.array_split(sound, points)]
    return [round(100 * value / max(loudness)) for value in loudness]


def list_samples(calls: list[dict]) -> None:
    listed = []
    for call in calls:
        sound, rate = soundfile.read(ROOT / "web" / "public" / "calls" / f"{call['id']}.mp3")
        about = {"seconds": round(len(sound) / rate, 1), "outline": outline(sound)}
        listed.append({"id": call["id"], "name": call["name"], **about})
    shown = ",\n".join(f"  {json.dumps(call, ensure_ascii=False)}" for call in listed)
    (ROOT / "web" / "src" / "calls.json").write_text(f"[\n{shown}\n]\n", encoding="utf-8")


def main() -> None:
    options = argparse.ArgumentParser()
    options.add_argument("calls", choices=("samples", "long", "exam"))
    options.add_argument("--workers", type=int, default=4)
    chosen = options.parse_args()
    calls = load_calls(chosen.calls)
    numbered = list(enumerate(calls))
    with ProcessPoolExecutor(chosen.workers) as pool:
        parts = [numbered[start :: chosen.workers] for start in range(chosen.workers)]
        jobs = [pool.submit(voice_and_hear, chosen.calls, part) for part in parts]
        heard = {name: texts for job in jobs for name, texts in job.result().items()}
    target = BUILD / "calls" / f"{chosen.calls}.json"
    target.write_text(json.dumps(heard, ensure_ascii=False, indent=2), encoding="utf-8")
    if chosen.calls == "samples":
        list_samples(calls)
    print(f"{len(heard)} calls recorded and heard")


if __name__ == "__main__":
    main()
