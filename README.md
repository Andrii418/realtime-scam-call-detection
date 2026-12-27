# Ringtrue

**Listens to a phone call and warns, while it is still going on, that the caller may be a scammer.**

![The start page, a warning, an alarm and the summary after a call](docs/ringtrue.png)

Put the phone on loudspeaker next to a laptop and open the page. Ringtrue writes the conversation down and shows one of
three states, large enough to read from across the room: *Spokojnie* (calm), *Uważaj* (be careful), *Rozłącz się* (hang
up). It works in Polish.

The voice draws a mountain horizon as the call goes on, and the colour of the sky is the state. When a call becomes
suspicious, the sentences that gave the caller away are highlighted and named on the horizon like peaks on a panorama.
After the call, a summary shows which techniques were used, in which sentences, and what to do next.

Everything runs in the browser. The sound and the text of the call never leave the computer and are not stored.

## How it works

1. **Speech to text.** A small Polish [Vosk](https://alphacephei.com/vosk/) model, compiled to WebAssembly, turns the
   microphone signal into sentences.
2. **Spotting manipulation.** A Polish language model, fine-tuned in PyTorch and exported to ONNX, looks for eight
   techniques: posing as a bank, the police or a relative, scaring, rushing, isolating from help, asking for codes,
   asking for money, asking to install a program, promising easy profit.
3. **Judging the call.** One technique alone means little, because a real bank also introduces itself. Every technique
   heard in the last dozen sentences adds to the score, a doubtful one much less than a sure one, and *Rozłącz się* needs
   at least two of them together and then stays until the end. The rules are short and can be read in
   [`ringtrue/verdict.py`](ringtrue/verdict.py).

The starting point is [mmlw-retrieval-e5-small](https://huggingface.co/sdadas/mmlw-retrieval-e5-small), which already
knows Polish. Its vocabulary is cut down to the pieces needed for words the speech model can write, which makes the file
small enough for a web page. The network then learns from single sentences and from whole conversations, scams and
ordinary ones, written and labelled line by line for this project in [`data/phrases`](data/phrases). They are spoken by
synthetic voices, passed through a telephone line effect and written down again by the speech model, so training includes
the mistakes that speech recognition really makes. Training runs several times. Each run leaves out a different part of
the conversations and is checked on it, and in the end all runs are averaged into one network, which copes better with
wording it has not seen. Calls kept apart from training are in [`data/calls`](data/calls).

## Running

The page needs Node 22, Python and the speech model. Unpack
[vosk-model-small-pl-0.22](https://alphacephei.com/vosk/models) into `models/speech/` and start the page:

```
python -m ringtrue.pack
cd web
npm install
npm run dev
```

Open http://localhost:5180. The microphone works only on `localhost` or over HTTPS.

## Training

Needs Python 3.13 and these files in `models/`:

- `speech/vosk-model-small-pl-0.22` from [alphacephei.com](https://alphacephei.com/vosk/models)
- `language/mmlw-retrieval-e5-small` with `config.json`, `tokenizer.json` and `model.safetensors` from
  [huggingface.co](https://huggingface.co/sdadas/mmlw-retrieval-e5-small)
- `voices/pl_PL-gosia-medium.onnx` and `voices/pl_PL-darkman-medium.onnx`, each with its `.onnx.json`, from
  [piper-voices](https://huggingface.co/rhasspy/piper-voices)

```
pip install -e .[dev]
python -m ringtrue.vocabulary
python -m ringtrue.speech
python -m ringtrue.train
python -m ringtrue.export
```

| Command | What it does |
| --- | --- |
| `ringtrue.pack` | packs the speech model for the browser |
| `ringtrue.vocabulary` | cuts the language model's vocabulary down to Polish |
| `ringtrue.speech` | speaks the sentences and writes down what the recogniser hears |
| `ringtrue.train` | fine-tunes the language model, on a graphics card if there is one |
| `ringtrue.export` | converts the network and the rules for the browser |
| `ringtrue.calls samples` | records the sample calls |
| `ringtrue.exam samples` | replays whole calls sentence by sentence and shows what was noticed |

Tests: `pytest` and, in `web`, `npm test`.

## Limits

Ringtrue supports the person on the phone and does not replace caution. It does not know who is speaking, speech
recognition makes mistakes, and an unusual scam can go unnoticed.

## Licenses

The models and typefaces that Ringtrue builds on, and the changes made to the models, are listed in
[`licenses`](licenses/README.md).
