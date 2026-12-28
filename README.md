<div align="center">

<img src="web/public/icon.svg" width="72" alt="">

# Ringtrue

**Listens to a phone call and warns, while it is still going on, that the caller may be a scammer.**

[![tests](https://github.com/Andrii418/realtime-scam-call-detection/actions/workflows/tests.yml/badge.svg)](https://github.com/Andrii418/realtime-scam-call-detection/actions/workflows/tests.yml)
![Python 3.13](https://img.shields.io/badge/python-3.13-3776AB?logo=python&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-EE4C2C?logo=pytorch&logoColor=white)
![ONNX Runtime](https://img.shields.io/badge/ONNX_Runtime-005CED?logo=onnx&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)

### [Open the website](https://ringtrue-weld.vercel.app)

</div>

![The start page, a warning, an alarm and the summary after a call](docs/ringtrue.png)

Put the phone on loudspeaker next to a laptop, a tablet or a second phone and open the page there. Ringtrue writes the
conversation down and shows one of three states, large enough to read from across the room: *Spokojnie* (calm), *Uważaj*
(be careful), *Rozłącz się* (hang up). It works in Polish.

The voice draws a mountain horizon as the call goes on, and the colour of the sky is the state. When a call becomes
suspicious, the sentences that gave the caller away are highlighted and named on the horizon like peaks on a panorama.
After the call, a summary shows which techniques were used, in which sentences, and what to do next.

![The same call on a phone: the start page, a warning, an alarm and what to do next](docs/phone.png)

A suspicious call can be reported with one button. Reports from the last 30 days become a panorama of their own on the
start page: every peak is someone scammers pretend to be, and its height is the number of reports.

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

## Privacy

Speech recognition and the language model run in the browser, so the sound and the text of a call never leave the device
and are not stored. The page is served with a content security policy that lets it connect only to its own address.

A report is sent only after pressing the button and holds two things: who the caller pretended to be and the names of
the techniques. The server refuses anything else. The database keeps these two and the day. To limit how many reports
one person can send, the server remembers a salted hash of the sender's address for an hour, in memory only.

## How it is built

| Part | What it does |
| --- | --- |
| [`ringtrue`](ringtrue) | Python and PyTorch: prepares the data, trains the model, exports it and checks recordings |
| [`server`](server) | FastAPI and PostgreSQL: collects and counts reports |
| [`web`](web) | React and TypeScript, with Vosk and ONNX Runtime compiled to WebAssembly: the page |

The rules and the names and explanations of the techniques are kept in Python and written to a file for the page, so both
judge a call in the same way.

The models are downloaded when someone starts the first call, with visible progress, and stay in the browser, so later
visits start at once.

## Checking a recording

A recording or a transcript of a call can be checked in the terminal. Both models are in the repository, so Python 3.13
is enough:

```
pip install -e ".[check]"
python -m ringtrue.check web/public/calls/bank.mp3
```

It prints the conversation with the techniques it noticed, the verdict and an explanation. `?` means *Uważaj* and `!`
means *Rozłącz się*:

```
0:10 ? niestety tak ktoś właśnie bierze kredyt na pani nazwisko na dwadzieścia tysięcy złotych  [straszy]
0:17 ? ale ja nie brałam żadnego kredytu
0:21 ? dlatego dzwonię mamy tylko kilka minut żeby to zatrzymać  [podaje się za kogoś, pogania]
0:27 ? to co ja mam teraz zrobić
0:30 ! proszę się nie rozłączać i nikomu nie mówić o tej rozmowie  [odcina od pomocy]
```

With `--json` the result can be read by another program.

## Running the page

The page needs Node 22:

```
cd web
npm install
npm run dev
```

Open http://localhost:5180. The microphone works only on `localhost` or over HTTPS.

Reports need Python 3.13 and a PostgreSQL database. Without the server everything else on the page works as usual. The
server creates its table by itself and reads the address of the database from `DATABASE_URL`, for example
`postgresql://user:password@localhost:5432/ringtrue`:

```
pip install -e ".[server]"
uvicorn server.main:app
```

## Publishing

The server is described in [`render.yaml`](render.yaml) and starts on Render as a Blueprint, which asks for
`DATABASE_URL`. The page is a Vercel project with `web` as its root directory. [`web/vercel.json`](web/vercel.json) sets
the security headers and forwards `/api` to the server.

## Training

Needs Python 3.13 and these files in `models/`:

- `speech/vosk-model-small-pl-0.22` from [alphacephei.com](https://alphacephei.com/vosk/models)
- `language/mmlw-retrieval-e5-small` with `config.json`, `tokenizer.json` and `model.safetensors` from
  [huggingface.co](https://huggingface.co/sdadas/mmlw-retrieval-e5-small)
- `voices/pl_PL-gosia-medium.onnx` and `voices/pl_PL-darkman-medium.onnx`, each with its `.onnx.json`, from
  [piper-voices](https://huggingface.co/rhasspy/piper-voices)

```
pip install -e ".[training]"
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
| `ringtrue.export` | converts the network for the browser and writes the rules |
| `ringtrue.rules` | writes only the rules and texts for the page |
| `ringtrue.calls samples` | records the sample calls |
| `ringtrue.exam samples` | replays whole calls sentence by sentence and shows what was noticed |

## Tests

```
pip install -e ".[server,check,dev]"
pytest
cd web
npm test
```

The test that uses a real database runs when `TEST_DATABASE_URL` is set. Every push runs all tests, also with a real
database, checks the code style and builds the page.

## Limits

Ringtrue supports the person on the phone and does not replace caution. It does not know who is speaking, speech
recognition makes mistakes, and an unusual scam can go unnoticed. Reports come from the people who use the page and
nobody verifies them.

## Licenses

The models and typefaces that Ringtrue builds on, and the changes made to the models, are listed in
[`licenses`](licenses/README.md).
