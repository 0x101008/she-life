/**
 * 纯静态托管（GitHub Pages 等）下的接口兼容层。
 *
 * 本地/自建部署时后端会提供 ./api/*；这里探测一次 /api/health，
 * 一旦发现没有后端，就接管这几条接口，改成浏览器直连服务商：
 *   - ./api/chat   → 直连 {baseUrl}/chat/completions（SSE 原样透传）
 *   - ./api/models → 直连 {baseUrl}/models
 *   - ./api/count  → 用本地的估算器（精确分词是服务端能力，静态站没有）
 *   - ./api/config → 返回与后端一致的默认值
 *   - ./api/slang  → 返回空梗库（不联网，也不影响聊天）
 * Key 只放在浏览器 localStorage 里，不上传、不代填。
 */
import {
  CONTEXT_LIMIT,
  estimateMessages,
  estimateText,
} from './shared/tokens.mjs';

const FIXED_TEMPERATURE = 1.8;

const ENDPOINTS = new Set(['chat', 'count', 'models', 'slang', 'config', 'health']);

function stripOrigin(url) {
  try {
    const parsed = new URL(url, location.href);
    return parsed;
  } catch {
    return null;
  }
}

function endpointName(url) {
  const parsed = stripOrigin(url);
  if (!parsed) return '';
  const m = parsed.pathname.match(/(?:^|\/)api\/([a-z]+)$/);
  return m && ENDPOINTS.has(m[1]) ? m[1] : '';
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function providerOf(body) {
  const p = (body && body.provider) || {};
  return {
    baseUrl: String(p.baseUrl || 'https://api.deepseek.com').replace(/\/+$/, ''),
    apiKey: String(p.apiKey || '').trim(),
    model: String(p.model || 'deepseek-chat'),
    temperature: Number.isFinite(p.temperature) ? p.temperature : FIXED_TEMPERATURE,
    maxTokens: Number(p.maxTokens) || 4096,
  };
}

async function readJsonBody(input, init) {
  if (init && init.body) {
    try {
      return JSON.parse(String(init.body));
    } catch {
      return {};
    }
  }
  if (input instanceof Request) {
    try {
      return await input.clone().json();
    } catch {
      return {};
    }
  }
  return {};
}

function upstreamError(status, message, detail) {
  return json({ error: { code: 'upstream_error', message, detail, status } }, status);
}

async function handleChat(input, init) {
  const body = await readJsonBody(input, init);
  const p = providerOf(body);
  if (!p.apiKey) {
    return upstreamError(401, '还没有 API Key。点右上角「设置」，填上你自己的 Key。');
  }
  const upstream = await fetch(`${p.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${p.apiKey}`,
    },
    body: JSON.stringify({
      model: p.model,
      messages: Array.isArray(body.messages) ? body.messages : [],
      temperature: p.temperature,
      max_tokens: p.maxTokens,
      stream: true,
    }),
    signal: init && init.signal,
  });
  if (!upstream.ok) {
    const payload = await upstream.json().catch(() => null);
    return upstreamError(
      upstream.status,
      (payload && payload.error && payload.error.message) || `服务商返回 ${upstream.status}`,
    );
  }
  return upstream;
}

async function handleModels(input, init) {
  const body = await readJsonBody(input, init);
  const p = providerOf(body);
  if (!p.apiKey) return upstreamError(401, '还没有 API Key，填一个才能要模型列表。');
  const upstream = await fetch(`${p.baseUrl}/models`, {
    headers: { Authorization: `Bearer ${p.apiKey}` },
    signal: init && init.signal,
  });
  const payload = await upstream.json().catch(() => null);
  if (!upstream.ok || !payload) {
    return upstreamError(
      upstream.status,
      (payload && payload.error && payload.error.message) || `服务商返回 ${upstream.status}`,
    );
  }
  const models = (payload.data || []).map((m) => m && m.id).filter(Boolean);
  return json({ models });
}

async function handleCount(input, init) {
  const body = await readJsonBody(input, init);
  const systemPrompt = String(body.systemPrompt || '');
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const tokens = estimateText(systemPrompt) + estimateMessages(messages);
  return json({
    tokenizer: 'estimate',
    tokens,
    promptTokens: tokens,
    systemTokens: estimateText(systemPrompt),
    limit: CONTEXT_LIMIT,
    static: true,
  });
}

function handleConfig() {
  return json({
    limit: CONTEXT_LIMIT,
    static: true,
    defaults: {
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-chat',
      temperature: FIXED_TEMPERATURE,
      maxTokens: 4096,
    },
  });
}

function handleSlang() {
  return json({ context: '', hits: [], static: true });
}

function install() {
  const original = window.fetch.bind(window);

  window.fetch = async function patchedFetch(input, init) {
    const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
    const name = endpointName(url);
    if (!name) return original(input, init);
    if (name === 'chat') return handleChat(input, init);
    if (name === 'models') return handleModels(input, init);
    if (name === 'count') return handleCount(input, init);
    if (name === 'config') return handleConfig(input, init);
    if (name === 'slang') return handleSlang();
    return original(input, init);
  };
}

async function detectBackend() {
  try {
    const res = await fetch('./api/health', { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(data && data.ok);
  } catch {
    return false;
  }
}

if (!(await detectBackend())) {
  install();
  window.__SHE_LIFE_STATIC__ = true;
}
