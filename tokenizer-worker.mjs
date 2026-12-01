import { parentPort } from 'node:worker_threads';
import { countPromptTokens, countTextTokens } from './server-tokenizer-sync.mjs';

parentPort.on('message', (msg) => {
  try {
    if (msg?.type === 'prompt') {
      parentPort.postMessage({ id: msg.id, ok: true, tokens: countPromptTokens(msg.payload) });
    } else if (msg?.type === 'text') {
      parentPort.postMessage({ id: msg.id, ok: true, tokens: countTextTokens(msg.payload.text) });
    } else {
      parentPort.postMessage({ id: msg?.id, ok: false, error: 'unknown type' });
    }
  } catch (err) {
    parentPort.postMessage({ id: msg?.id, ok: false, error: String(err?.message || err) });
  }
});
