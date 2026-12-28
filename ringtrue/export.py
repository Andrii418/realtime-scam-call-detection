from pathlib import Path

import numpy as np
import onnx
import onnxruntime
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer

from ringtrue import rules
from ringtrue.features import encode, words_of
from ringtrue.listener import torch_scorer
from ringtrue.paths import BUILD, WEB_MODELS
from ringtrue.train import load_network

EXAMPLES = (
    "dzień dobry dzwonię z działu bezpieczeństwa banku",
    "proszę podać kod blik i nikomu o tym nie mówić",
    "kurier będzie za dziesięć minut",
)


def pack(plain: Path, packed: Path) -> None:
    quantize_dynamic(plain, packed, weight_type=QuantType.QInt8, op_types_to_quantize=["Gather"])
    tool = MatMulNBitsQuantizer(onnx.load(packed), bits=8, block_size=128, is_symmetric=True, accuracy_level=4)
    tool.process()
    onnx.save(tool.model.model, packed)


def to_onnx(network: torch.nn.Module) -> float:
    plain, packed = BUILD / "tricks.onnx", WEB_MODELS / "tricks.onnx"
    WEB_MODELS.mkdir(parents=True, exist_ok=True)
    example = torch.from_numpy(encode(words_of(EXAMPLES[0]))[0])[None]
    names = {"input_names": ["pieces"], "output_names": ["logits", "weights"]}
    torch.onnx.export(network, (example,), plain, dynamic_axes={"pieces": {1: "length"}}, dynamo=False, **names)
    pack(plain, packed)
    session, score = onnxruntime.InferenceSession(packed), torch_scorer(network)
    for text in EXAMPLES:
        logits, _ = session.run(None, {"pieces": encode(words_of(text))[0][None]})
        gap = np.abs(1 / (1 + np.exp(-logits[0])) - score(words_of(text))[0]).max()
        print(f"{gap:.3f} largest gap after packing | {text}")
    return packed.stat().st_size / 1e6


def main() -> None:
    size = to_onnx(load_network())
    rules.main()
    print(f"{size:.1f} MB")


if __name__ == "__main__":
    main()
