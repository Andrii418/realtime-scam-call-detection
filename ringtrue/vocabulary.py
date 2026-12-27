import json
import struct
from collections.abc import Iterator

from tokenizers import Tokenizer

from ringtrue.paths import LANGUAGE_MODEL, SPEECH_MODEL, VOCABULARY, VOCABULARY_ROWS
from ringtrue.phrases import every_word

SYMBOL_TABLE = struct.pack("<i", 2125658996)
SPECIAL = ("<s>", "<pad>", "</s>", "<unk>", "<mask>")
LETTERS = "aąbcćdeęfghijklłmnńoóprsśtuwyzźżqvx"


def speech_words() -> Iterator[str]:
    data = (SPEECH_MODEL / "graph" / "Gr.fst").read_bytes()

    def text(place: int) -> tuple[str, int]:
        start = place + 4
        end = start + struct.unpack_from("<i", data, place)[0]
        return data[start:end].decode("utf-8"), end

    _, place = text(data.index(SYMBOL_TABLE) + 4)
    count = struct.unpack_from("<qq", data, place)[1]
    place += 16
    for _ in range(count):
        word, place = text(place)
        place += 8
        if word.isalpha() and word == word.lower():
            yield word


def trim() -> tuple[dict[str, list], list[int]]:
    file = LANGUAGE_MODEL / "tokenizer.json"
    everything = json.loads(file.read_text(encoding="utf-8"))["model"]["vocab"]
    tokenizer = Tokenizer.from_file(str(file))
    tokenizer.no_padding()
    tokenizer.no_truncation()
    words = sorted({*speech_words(), *every_word(), *LETTERS})
    used = {row for split in tokenizer.encode_batch(words, add_special_tokens=False) for row in split.ids}
    rows = {piece: row for row, (piece, _) in enumerate(everything)}
    special = [rows[piece] for piece in SPECIAL]
    letters = {rows[letter] for letter in ("▁", *LETTERS) if letter in rows}
    kept = special + sorted((used | letters) - set(special))
    pieces = [everything[row][0] for row in kept]
    return {"pieces": pieces, "scores": [round(everything[row][1], 5) for row in kept]}, kept


def main() -> None:
    vocabulary, rows = trim()
    for file, content in ((VOCABULARY, vocabulary), (VOCABULARY_ROWS, rows)):
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(vocabulary['pieces'])} pieces kept")


if __name__ == "__main__":
    main()
