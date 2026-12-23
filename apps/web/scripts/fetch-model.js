/**
 * Downloads the sentence-embedding model (bge-small-en-v1.5, 8-bit, MIT licence) that the web app
 * bundles, unless it is already here. Pinned to one revision and checked against its hash.
 */
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const SOURCE =
  'https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/ea104dacec62c0de699686887e3f920caeb4f3e3/';
const TARGET = new URL('../src/meaning/model/', import.meta.url);
const FILES = [
  {
    from: 'onnx/model_quantized.onnx',
    to: 'model.onnx',
    sha256: '6c9c6101a956d62dfb5e7190c538226c0c5bb9cb27b651234b6df063ee7dbfe4',
  },
  {
    from: 'tokenizer.json',
    to: 'tokenizer.json',
    sha256: 'd241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66',
  },
];

const hash = (data) => createHash('sha256').update(data).digest('hex');

await mkdir(TARGET, { recursive: true });
for (const { from, to, sha256 } of FILES) {
  const target = new URL(to, TARGET);
  const existing = await readFile(target).catch(() => null);
  if (existing && hash(existing) === sha256) continue;
  console.log(`Downloading ${to}…`);
  const res = await fetch(SOURCE + from);
  if (!res.ok) throw new Error(`${from}: HTTP ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (hash(data) !== sha256) throw new Error(`${from}: unexpected contents`);
  await writeFile(target, data);
}
