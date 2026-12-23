/** Runs the sentence-embedding model off the main thread. Nothing it is given leaves the device. */
import { Tokenizer } from '@huggingface/tokenizers';
import { createSentenceScorer } from '@teleprompter/shared';
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import modelUrl from './model/model.onnx?url';
import tokenizerUrl from './model/tokenizer.json?url';

export type WorkerRequest = { sentences: string[] } | { windows: string[] };
export type WorkerReply =
  { type: 'ready' } | { type: 'scores'; scores: number[] } | { type: 'failed' };

const MAX_TOKENS = 512;

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: wasmUrl };

async function download(url: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

async function loadModel() {
  const [model, tokenizerJson] = await Promise.all([
    download(modelUrl).then((r) => r.arrayBuffer()),
    download(tokenizerUrl).then((r) => r.json()),
  ]);
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
  const tokenizer = new Tokenizer(tokenizerJson, {});

  /** Unit-length embedding: the output for the first token. */
  return async (text: string): Promise<Float32Array> => {
    const ids = tokenizer.encode(text).ids.slice(0, MAX_TOKENS);
    const input = (value: (id: number) => number) =>
      new ort.Tensor(
        'int64',
        BigInt64Array.from(ids, (id) => BigInt(value(id))),
        [1, ids.length],
      );
    const { last_hidden_state } = await session.run({
      input_ids: input((id) => id),
      attention_mask: input(() => 1),
      token_type_ids: input(() => 0),
    });
    const vector = (last_hidden_state!.data as Float32Array).slice(0, last_hidden_state!.dims[2]);
    const length = Math.hypot(...vector);
    return vector.map((x) => x / length);
  };
}

const embedder = loadModel();
let score: ReturnType<typeof createSentenceScorer>;

async function embedAll(texts: string[]): Promise<Float32Array[]> {
  const embed = await embedder;
  const vectors: Float32Array[] = [];
  for (const text of texts) vectors.push(await embed(text));
  return vectors;
}

const reply = (message: WorkerReply) => self.postMessage(message);

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if ('sentences' in data) {
      score = createSentenceScorer(await embedAll(data.sentences));
      reply({ type: 'ready' });
    } else {
      reply({ type: 'scores', scores: score(await embedAll(data.windows)) });
    }
  } catch {
    reply({ type: 'failed' });
  }
};
