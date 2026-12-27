import { createModel, type KaldiRecognizer, type Model } from "vosk-browser";

export interface Ears {
  partial: (text: string) => void;
  sentence: (text: string, from: number, to: number) => void;
  sound: (loudness: number, seconds: number) => void;
}

let loading: Promise<Model> | undefined;

export function loadSpeech(): Promise<Model> {
  loading ??= createModel("/models/speech/polish.tar.gz", -1);
  return loading;
}

async function attach(context: AudioContext, source: AudioNode, ears: Ears): Promise<KaldiRecognizer> {
  const model = await loadSpeech();
  const recogniser = new model.KaldiRecognizer(context.sampleRate);
  recogniser.setWords(true);
  recogniser.on("partialresult", (message) => {
    if (message.event === "partialresult") ears.partial(message.result.partial);
  });
  recogniser.on("result", (message) => {
    if (message.event !== "result" || !message.result.text) return;
    const { text, result: words } = message.result;
    ears.sentence(text, words[0].start, words[words.length - 1].end);
  });
  await context.audioWorklet.addModule("/pcm.js");
  const tap = new AudioWorkletNode(context, "tap", { channelCount: 1, channelCountMode: "explicit" });
  tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    ears.sound(Math.sqrt(data.reduce((sum, sample) => sum + sample * sample, 0) / data.length), data.length / context.sampleRate);
    recogniser.acceptWaveformFloat(data, context.sampleRate);
  };
  source.connect(tap).connect(context.destination);
  return recogniser;
}

function release(context: AudioContext, recogniser: KaldiRecognizer): void {
  recogniser.retrieveFinalResult();
  void context.close();
  setTimeout(() => recogniser.remove(), 1500);
}

export async function listenToMicrophone(ears: Ears): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true },
  });
  const context = new AudioContext();
  const recogniser = await attach(context, context.createMediaStreamSource(stream), ears);
  return () => {
    stream.getTracks().forEach((track) => track.stop());
    release(context, recogniser);
  };
}

export async function playCall(url: string, ears: Ears, ended: () => void): Promise<() => void> {
  const context = new AudioContext();
  const file = await (await fetch(url)).arrayBuffer();
  const source = context.createBufferSource();
  source.buffer = await context.decodeAudioData(file);
  const recogniser = await attach(context, source, ears);
  source.connect(context.destination);
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    release(context, recogniser);
    ended();
  };
  source.onended = () => setTimeout(finish, 400);
  source.start();
  return () => {
    source.onended = null;
    source.stop();
    finish();
  };
}
