import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const worker = new Worker(fileURLToPath(new URL('./tokenizer-worker.mjs', import.meta.url)));
let seq = 0;
const pending = new Map();
let workerError = null;

worker.on('message', (msg) => {
  const p = pending.get(msg?.id);
  if (!p) return;
  pending.delete(msg.id);
  if (msg.ok) p.resolve(msg.tokens);
  else p.reject(new Error(msg.error || 'tokenizer error'));
});
worker.on('error', (err) => {
  workerError = err;
  for (const p of pending.values()) p.reject(err);
  pending.clear();
});
worker.on('exit', (code) => {
  if (code !== 0) console.error('[she-life] tokenizer worker exited', code);
});

function request(type, payload) {
  if (workerError) return Promise.reject(workerError);
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, type, payload });
  });
}

export const tokenizerReady = true;
export const countPromptTokens = (payload) => request('prompt', payload);
export const countTextTokens = (text) => request('text', { text });
