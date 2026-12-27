import tarfile

from ringtrue.paths import SPEECH_MODEL, WEB_MODELS

PARTS = ("am", "conf", "graph", "ivector", "README")


def main() -> None:
    target = WEB_MODELS / "speech" / "polish.tar.gz"
    target.parent.mkdir(parents=True, exist_ok=True)
    with tarfile.open(target, "w:gz", compresslevel=6) as archive:
        for part in PARTS:
            archive.add(SPEECH_MODEL / part, f"model/{part}")
    print(f"{target.stat().st_size / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
