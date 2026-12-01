import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tokenizer } from './vendor/tokenizers-wasm/node.js';
import { renderDeepSeekPrompt } from './shared/deepseek-prompt.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const TOKENIZER_DIR = path.join(ROOT, 'vendor', 'deepseek');

let tokenizer;
try {
  tokenizer = Tokenizer.from_json(fs.readFileSync(path.join(TOKENIZER_DIR, 'tokenizer.json'), 'utf8'));
} catch (err) {
  console.error('[she-life] tokenizer load failed:', err?.message || err);
  tokenizer = null;
}

export function countTextTokens(text) {
  if (!tokenizer) throw new Error('tokenizer unavailable');
  return tokenizer.encode(String(text ?? ''), { addSpecialTokens: false }).length;
}

export function countPromptTokens({ systemPrompt = '', messages = [], addGenerationPrompt = true } = {}) {
  return countTextTokens(renderDeepSeekPrompt({ systemPrompt, messages, addGenerationPrompt }));
}

export const tokenizerReady = Boolean(tokenizer);
