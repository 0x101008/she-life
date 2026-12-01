import http from 'node:http';
import path from 'node:path';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { checkExactBudget, CONTEXT_LIMIT } from './shared/tokens.mjs';
import { FIXED_TEMPERATURE } from './shared/params.mjs';
import { countPromptTokens, countTextTokens, tokenizerReady } from './server-tokenizer.mjs';
import { initSlang, lookupSlang, slangStatus } from './server-slang.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const SHARED_DIR = path.join(ROOT, 'shared');

const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY = 32 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

const startedAt = Date.now();

class HttpError extends Error {
  constructor(status, code, message, detail) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function sendError(res, err) {
  const status = err?.status || 500;
  sendJson(res, status, {
    error: {
      code: err?.code || 'internal_error',
      message: err?.message || '服务器出了点小差错',
      detail: err?.detail,
    },
  });
}

function readBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, 'body_too_large', '请求体太大了'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      let buf = Buffer.concat(chunks);
      if (String(req.headers['content-encoding'] || '').toLowerCase() === 'gzip') {
        try {
          buf = gunzipSync(buf, { maxOutputLength: limit });
        } catch (err) {
          reject(new HttpError(err?.code === 'ERR_BUFFER_TOO_LARGE' ? 413 : 400, 'bad_body', '请求体解压失败或太大'));
          return;
        }
      }
      resolve(buf.toString('utf8'));
    });
    req.on('error', reject);
  });
}

function normalizeBaseUrl(input) {
  let raw = String(input || '').trim();
  if (!raw) throw new HttpError(400, 'bad_base_url', '缺少 API Base URL');
  if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, 'bad_base_url', 'API Base URL 格式不对');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HttpError(400, 'bad_base_url', '只支持 http / https');
  }
  const clean = url.toString().replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(clean)) return clean;
  return clean + '/chat/completions';
}

function isDeepSeekHost(baseUrl) {
  try {
    return /(^|\.)deepseek\.com$/i.test(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}

// 上游白名单：本服务在公网无认证，任何访客都能让后端去 fetch 任意 URL（SSRF 面）。
// 因此只允许显式配置的 OpenAI 兼容地址，默认放行 DeepSeek / OpenAI 官方域名；
// 需要接自建/第三方端点时用环境变量扩展（systemd unit 的 Environment=）：
//   SHE_LIFE_ALLOWED_HOSTS="api.deepseek.com,api.openai.com,api.example.com:443"
const ALLOWED_UPSTREAM_HOSTS = new Set(
  String(process.env.SHE_LIFE_ALLOWED_HOSTS || 'api.deepseek.com,api.openai.com')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);

function isPrivateHost(host) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h === '::1') return true;
  if (/^127\./.test(h)) return true;
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  return false;
}

function assertUpstreamAllowed(endpoint) {
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    throw new HttpError(400, 'bad_base_url', 'API Base URL 格式不对');
  }
  const host = url.hostname.toLowerCase();
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  // 官方/显式白名单直接放行；测试用 mock 通过 SHE_LIFE_ALLOWED_HOSTS 注入。
  if (ALLOWED_UPSTREAM_HOSTS.has(host) || ALLOWED_UPSTREAM_HOSTS.has(`${host}:${port}`)) return;
  // 自定义地址：公网 HTTP / HTTPS 都放行，方便接其他 OpenAI 兼容服务；
  // 私网/本机地址必须显式加入 SHE_LIFE_ALLOWED_HOSTS，避免服务端被当作 SSRF 跳板。
  if (isPrivateHost(host)) {
    throw new HttpError(403, 'base_url_private', '这个地址指向本机/内网。需要管理员把它加入允许列表后才能使用。');
  }
}

function modelsEndpoint(endpoint) {
  return endpoint.replace(/\/chat\/completions$/i, '/models');
}

function sanitizeMessages(input) {
  if (!Array.isArray(input)) throw new HttpError(400, 'bad_messages', 'messages 必须是数组');
  if (input.length > 5000) throw new HttpError(400, 'too_many_messages', '消息条数过多');
  return input.map((m) => {
    if (!m || typeof m !== 'object') throw new HttpError(400, 'bad_messages', '消息格式不对');
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const content = typeof m.content === 'string' ? m.content : '';
    if (!content.trim()) throw new HttpError(400, 'empty_message', '有一条空消息');
    return { role, content };
  });
}

function parseProvider(input) {
  const p = input && typeof input === 'object' ? input : {};
  const baseUrl = String(p.baseUrl || 'https://api.deepseek.com');
  const endpoint = normalizeBaseUrl(baseUrl);
  assertUpstreamAllowed(endpoint);
  const model = String(p.model || 'deepseek-chat').trim() || 'deepseek-chat';
  const temperature = FIXED_TEMPERATURE;
  const maxTokens = Math.min(32768, Math.max(1, Math.round(Number(p.maxTokens ?? 4096))));
  const apiKey = String(p.apiKey || '').trim();
  return { endpoint, baseUrl, model, temperature, maxTokens, apiKey, key: apiKey };
}

async function fetchUpstream(provider, payload, signal) {
  const body = {
    model: provider.model,
    messages: payload.messages,
    max_tokens: payload.maxTokens,
    stream: payload.stream,
  };
  // Reasoner 系列不接受 temperature。
  if (!/reasoner/i.test(provider.model)) body.temperature = provider.temperature;
  if (payload.stream) body.stream_options = { include_usage: true };

  const doFetch = (b) =>
    fetch(provider.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: b.stream ? 'text/event-stream' : 'application/json',
        Authorization: `Bearer ${provider.key}`,
      },
      body: JSON.stringify(b),
      signal,
      redirect: 'error',
    });

  let upstream = await doFetch(body);
  if (!upstream.ok && payload.stream) {
    // 少数 OpenAI 兼容服务不认 stream_options，去掉后重试一次。
    const text = await upstream.text().catch(() => '');
    if (/stream_options|include_usage/i.test(text)) {
      delete body.stream_options;
      upstream = await doFetch(body);
    } else {
      throw upstreamError(upstream.status, text);
    }
  }
  if (!upstream.ok) {
    const text = await upstream.text().catch(() => '');
    throw upstreamError(upstream.status, text);
  }
  return upstream;
}

function upstreamError(status, raw) {
  let message = '';
  let detail;
  try {
    const parsed = JSON.parse(raw);
    message = parsed?.error?.message || parsed?.message || '';
    detail = parsed?.error || parsed;
  } catch {
    message = String(raw || '').slice(0, 600);
  }
  const code =
    status === 401 || status === 403
      ? 'upstream_auth'
      : status === 429
        ? 'upstream_rate_limit'
        : 'upstream_error';
  return new HttpError(status >= 400 && status < 600 ? status : 502, code, message || `上游返回 ${status}`, detail);
}

async function handleModels(req, res) {
  const raw = await readBody(req);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'bad_json', '请求不是合法 JSON');
  }

  const provider = parseProvider(body.provider);
  if (!provider.key) {
    throw new HttpError(
      401,
      'missing_key',
      '还没有 API Key。填一个才能向服务商要模型列表。',
    );
  }

  const endpoint = modelsEndpoint(provider.endpoint);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const upstream = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${provider.key}`,
      },
      signal: controller.signal,
      redirect: 'error',
    });
    const text = await upstream.text().catch(() => '');
    if (!upstream.ok) throw upstreamError(upstream.status, text);

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new HttpError(502, 'bad_models_response', '服务商返回的模型列表不是合法 JSON');
    }
    const list = Array.isArray(parsed?.data)
      ? parsed.data
      : Array.isArray(parsed?.models)
        ? parsed.models
        : [];
    const models = [...new Set(
      list
        .map((m) => (typeof m === 'string' ? m : m?.id))
        .filter((id) => typeof id === 'string' && id.trim())
        .map((id) => id.trim()),
    )].sort((a, b) => a.localeCompare(b));
    if (!models.length) {
      throw new HttpError(502, 'no_models', '服务商没有返回任何模型');
    }
    return sendJson(res, 200, { models });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new HttpError(504, 'models_timeout', '获取模型列表超时，检查一下 Base URL 和网络');
    }
    if (err instanceof HttpError) throw err;
    throw new HttpError(
      502,
      'models_unreachable',
      '连不上服务商，检查一下 Base URL 和网络。',
      String(err?.message || err),
    );
  } finally {
    clearTimeout(timer);
  }
}

async function handleCount(req, res) {
  const raw = await readBody(req);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'bad_json', '请求不是合法 JSON');
  }
  const systemPrompt = String(body.systemPrompt || '');
  if (systemPrompt.length > 4_000_000) {
    throw new HttpError(413, 'context_limit', '上下文到顶了。她装不下这么多记忆了。', {
      limit: CONTEXT_LIMIT,
      estimate: CONTEXT_LIMIT + 1,
      prompt: CONTEXT_LIMIT + 1,
      reserved: 1,
      required: CONTEXT_LIMIT + 1,
    });
  }
  const messages = sanitizeMessages(body.messages || []);
  const tokenizer = tokenizerReady ? 'deepseek-v4' : 'unavailable';
  let prompt = 0;
  let system = 0;
  let messageTokens = 0;
  if (tokenizerReady) {
    prompt = await countPromptTokens({ systemPrompt, messages });
    system = await countTextTokens(systemPrompt);
    messageTokens = Math.max(0, prompt - system - 1 - 1); // BOS 与生成提示符；模板标签另算在 messages 里
  }
  return sendJson(res, 200, {
    tokenizer,
    tokens: prompt,
    promptTokens: prompt,
    systemTokens: system,
    messageTokens,
  });
}

async function handleSlang(req, res) {
  const raw = await readBody(req, 2 * 1024 * 1024);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'bad_json', '请求不是合法 JSON');
  }
  const text = String(body.text || '').slice(0, 500);
  if (!text.trim()) {
    return sendJson(res, 200, { context: '', hits: [], search: 'none' });
  }
  const result = await lookupSlang(text);
  return sendJson(res, 200, {
    ...result,
    updatedAt: slangStatus().updatedAt,
  });
}

async function handleChat(req, res) {
  const raw = await readBody(req);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'bad_json', '请求不是合法 JSON');
  }

  const provider = parseProvider(body.provider);
  if (!provider.key) {
    throw new HttpError(
      401,
      'missing_key',
      '还没有 API Key。点右上角「设置 → 连接」填一个。每个访问者都要用自己的 Key，服务器不保存 Key。',
    );
  }

  const messages = sanitizeMessages(body.messages);
  const systemPrompt = String(body.systemPrompt || '');
  if (!systemPrompt.trim()) throw new HttpError(400, 'missing_persona', '缺少人设提示词');
  // 不在预算检查前静默截断：超长人设必须被 1M 上限明确拒绝，而不是悄悄改小。
  if (systemPrompt.length > 4_000_000) {
    throw new HttpError(413, 'context_limit', '上下文到顶了。她装不下这么多记忆了。', {
      limit: CONTEXT_LIMIT,
      estimate: Math.ceil(systemPrompt.length * 0.32),
      reserved: provider.maxTokens,
      required: CONTEXT_LIMIT + 1,
    });
  }

  const stream = body.stream !== false;
  // 官方 tokenizer 精确计数：包含 system、全部历史、chat 模板和生成提示符。
  // 不再用中文字符数 × 经验系数去猜。
  let exactPrompt = 0;
  try {
    exactPrompt = await countPromptTokens({ systemPrompt, messages });
  } catch (err) {
    console.error('[she-life] tokenizer count failed:', err?.message || err);
    throw new HttpError(500, 'tokenizer_error', '服务端 tokenizer 没加载成功，暂时不能精确计数');
  }
  const budget = checkExactBudget({ promptTokens: exactPrompt, maxTokens: provider.maxTokens });

  if (!budget.ok) {
    throw new HttpError(
      413,
      'context_limit',
      '上下文到顶了。她装不下这么多记忆了。',
      {
        limit: CONTEXT_LIMIT,
        estimate: exactPrompt,
        prompt: exactPrompt,
        reserved: budget.reserved,
        required: budget.required,
      },
    );
  }

  const controller = new AbortController();
  const onClose = () => controller.abort();
  req.on('close', onClose);
  const timer = setTimeout(() => controller.abort(), 240_000);

  let upstream;
  try {
    upstream = await fetchUpstream(
      provider,
      {
        messages: [{ role: 'system', content: systemPrompt }, ...messages],
        maxTokens: provider.maxTokens,
        stream,
      },
      controller.signal,
    );
  } catch (err) {
    clearTimeout(timer);
    req.off('close', onClose);
    if (err?.name === 'AbortError') throw new HttpError(504, 'upstream_timeout', '上游太久没回话');
    throw err;
  }

  res.on('close', () => clearTimeout(timer));

  if (!stream) {
    const text = await upstream.text();
    clearTimeout(timer);
    req.off('close', onClose);
    try {
      const data = JSON.parse(text);
      sendJson(res, 200, data);
    } catch {
      throw new HttpError(502, 'upstream_bad_response', text.slice(0, 300));
    }
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
  });
  res.flushHeaders?.();

  try {
    for await (const chunk of upstream.body) {
      if (res.writableEnded) break;
      if (!res.write(chunk)) {
        await new Promise((resolve) => res.once('drain', resolve));
      }
    }
  } catch (err) {
    if (err?.name !== 'AbortError') {
      const note = `\n\ndata: ${JSON.stringify({
        error: { code: 'stream_broken', message: String(err?.message || err) },
      })}\n\n`;
      try {
        res.write(note);
      } catch {}
    }
  } finally {
    clearTimeout(timer);
    req.off('close', onClose);
    if (!res.writableEnded) res.end();
  }

  // 只记录元数据，不落聊天内容。
  console.log(
    `[chat] ${new Date().toISOString()} model=${provider.model} msgs=${messages.length} prompt=${budget.prompt} required=${budget.required} max=${provider.maxTokens}`,
  );
}

async function serveStatic(req, res, pathname) {
  let baseDir;
  let rel;
  if (pathname.startsWith('/shared/')) {
    baseDir = SHARED_DIR;
    rel = pathname.slice('/shared/'.length);
  } else {
    baseDir = PUBLIC_DIR;
    rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  }
  let decoded;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    throw new HttpError(400, 'bad_path', '路径不对');
  }
  if (decoded.includes('\0')) throw new HttpError(400, 'bad_path', '路径不对');
  const filePath = path.resolve(baseDir, decoded);
  const relative = path.relative(baseDir, filePath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new HttpError(403, 'forbidden', '不允许访问');
  }

  let info;
  try {
    info = await stat(filePath);
  } catch {
    throw new HttpError(404, 'not_found', '页面不存在');
  }
  if (!info.isFile()) throw new HttpError(404, 'not_found', '页面不存在');

  const ext = path.extname(filePath).toLowerCase();
  const isImage = /^.(png|jpe?g|webp|gif|svg|ico)$/i.test(ext);
  const isCode = /^.(js|mjs|css)$/i.test(ext);
  const isFont = /^.(woff2?|ttf|otf)$/i.test(ext);
  const cacheControl = path.basename(filePath) === 'sw.js'
    ? 'no-cache'
    : isImage || isFont
      ? 'public, max-age=604800'
      : isCode
        ? 'public, max-age=600'
        : 'no-cache';
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });
  createReadStream(filePath).pipe(res);
}


const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  'Content-Security-Policy': "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:; form-action 'self'",
};

function applySecurityHeaders(req, res) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
  // 浏览器只在 HTTPS 下理会 HSTS；HTTP 请求会忽略它，所以这里无需判断协议。
  res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;

  applySecurityHeaders(req, res);
  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        uptime: Math.round((Date.now() - startedAt) / 1000),
        limit: CONTEXT_LIMIT,
      });
    }

    if (req.method === 'GET' && pathname === '/api/config') {
      return sendJson(res, 200, {
        limit: CONTEXT_LIMIT,
        defaults: {
          baseUrl: 'https://api.deepseek.com',
          model: 'deepseek-chat',
          temperature: FIXED_TEMPERATURE,
          maxTokens: 4096,
        },
      });
    }

    if (req.method === 'POST' && pathname === '/api/models') {
      return await handleModels(req, res);
    }

    if (req.method === 'POST' && pathname === '/api/count') {
      return await handleCount(req, res);
    }

    if (req.method === 'POST' && pathname === '/api/slang') {
      return await handleSlang(req, res);
    }

    if (req.method === 'GET' && pathname === '/api/slang') {
      return sendJson(res, 200, slangStatus());
    }

    if (req.method === 'POST' && pathname === '/api/chat') {
      return await handleChat(req, res);
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      return await serveStatic(req, res, pathname);
    }

    throw new HttpError(405, 'method_not_allowed', '不支持这个请求方法');
  } catch (err) {
    if (res.headersSent) {
      if (!res.writableEnded) res.end();
      return;
    }
    if (!(err instanceof HttpError)) console.error('[error]', err);
    sendError(res, err);
  }
});

server.requestTimeout = 0;
server.headersTimeout = 30_000;

server.listen(PORT, HOST, () => {
  console.log(`[she-life] listening on http://${HOST}:${PORT}`);
  console.log(`[she-life] context limit = ${CONTEXT_LIMIT}`);
  initSlang();
});
