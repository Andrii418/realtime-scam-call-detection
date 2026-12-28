import io
import tarfile

import deflate

from ringtrue.paths import SPEECH_MODEL, WEB_MODELS

PARTS = ("am", "conf", "graph", "ivector", "README")
STRONGEST = 12


def plain(entry: tarfile.TarInfo) -> tarfile.TarInfo:
    entry.mtime = entry.uid = entry.gid = 0
    entry.uname = entry.gname = ""
    return entry


def main() -> None:
    target = WEB_MODELS / "speech" / "polish.tar.gz"
    target.parent.mkdir(parents=True, exist_ok=True)
    unpacked = io.BytesIO()
    with tarfile.open(fileobj=unpacked, mode="w") as archive:
        for part in PARTS:
            archive.add(SPEECH_MODEL / part, f"model/{part}", filter=plain)
    target.write_bytes(deflate.gzip_compress(unpacked.getvalue(), STRONGEST))
    print(f"{target.stat().st_size / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
