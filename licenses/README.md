# Models and typefaces used in this project

| File | Made from | License |
| --- | --- | --- |
| `web/public/models/tricks.onnx`, `web/public/models/vocabulary.json` | [mmlw-retrieval-e5-small](https://huggingface.co/sdadas/mmlw-retrieval-e5-small) by Sławomir Dadas, based on [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small) | [Apache 2.0](Apache-2.0.txt) |
| `web/public/models/speech/polish.tar.gz` (built locally) | [vosk-model-small-pl-0.22](https://alphacephei.com/vosk/models) by Alpha Cephei | [Apache 2.0](Apache-2.0.txt) |
| `web/public/calls/*.mp3` | spoken by the voices *gosia* and *darkman* from [piper-voices](https://huggingface.co/rhasspy/piper-voices) | MIT, voice recordings CC0 |
| Lettering of the page | [Sofia Sans Condensed](https://github.com/lettersoup/Sofia-Sans) by Lettersoup and [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) by the Braille Institute, installed as npm packages | SIL Open Font License 1.1 |

Changes made to the language model: the vocabulary was reduced to pieces needed for Polish, the network was trained
further to recognise manipulation in phone calls, a new output layer was added and the weights were stored as 8-bit
numbers. The speech model is only repacked.
