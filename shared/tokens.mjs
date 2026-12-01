/**
 * 上下文预算。
 *
 * 事实来源：DeepSeek 官方文档给出的经验值——1 个中文字符 ≈ 0.6 token，
 * 1 个英文字符 ≈ 0.3 token。这里刻意取得更保守（0.62 / 0.32），
 * 再叠加服务端安全系数，保证「1,000,000 上限绝不突破」。
 *
 * 客户端与服务端共用这一份实现，避免两边算法漂移。
 */

export const CONTEXT_LIMIT = 1_000_000;

/** 服务端在估算值上再乘的安全系数（估算器本身已偏保守）。 */
export const SAFETY_MARGIN = 1.05;

const CJK_RE =
  /[\u2E80-\u2FFF\u3000-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF\uAC00-\uD7AF]/u;

export function estimateText(text) {
  const s = String(text ?? '');
  if (!s) return 0;
  let cjk = 0;
  let other = 0;
  for (const ch of s) {
    if (CJK_RE.test(ch)) cjk += 1;
    else other += 1;
  }
  return Math.ceil(cjk * 0.62 + other * 0.32);
}

/** 单条消息：内容 + role + 对话模板开销。 */
export function estimateMessage(message) {
  return 4 + estimateText(message?.content) + estimateText(message?.role);
}

export function estimateMessages(messages) {
  let total = 3;
  for (const m of messages || []) total += estimateMessage(m);
  return total;
}

/**
 * 计算一次请求的预算。
 * @param {{systemPrompt?:string, messages?:Array, maxTokens?:number, calibration?:number}} input
 */
export function checkBudget({ systemPrompt = '', messages = [], maxTokens = 4096, calibration = 1 }) {
  const raw = estimateMessages([{ role: 'system', content: systemPrompt }, ...messages]);
  const cal = Math.min(1.6, Math.max(1, Number(calibration) || 1));
  const calibrated = Math.ceil(raw * cal);
  const reserved = Math.max(1, Math.ceil(Number(maxTokens) || 0));
  const required = Math.ceil(calibrated * SAFETY_MARGIN) + reserved + 2048;
  return {
    limit: CONTEXT_LIMIT,
    estimate: raw,
    calibrated,
    reserved,
    required,
    remaining: Math.max(0, CONTEXT_LIMIT - calibrated - reserved),
    ok: required <= CONTEXT_LIMIT,
  };
}


/**
 * 官方 tokenizer 数出来的精确 prompt token 预算。
 * promptTokens 包含 system、全部历史消息、chat 模板和生成提示符。
 * 额外 2048 是给上游模板/未来字段的硬预留；输出预留单独算。
 */
export function checkExactBudget({ promptTokens = 0, maxTokens = 4096 } = {}) {
  const prompt = Math.max(0, Math.ceil(Number(promptTokens) || 0));
  const reserved = Math.max(1, Math.ceil(Number(maxTokens) || 0));
  const required = prompt + reserved + 2048;
  return {
    limit: CONTEXT_LIMIT,
    estimate: prompt,
    prompt,
    reserved,
    required,
    remaining: Math.max(0, CONTEXT_LIMIT - prompt - reserved),
    ok: required <= CONTEXT_LIMIT,
  };
}

export function formatTokens(n) {
  const v = Math.max(0, Math.round(Number(n) || 0));
  return v.toLocaleString('en-US');
}

export function formatWan(n) {
  const v = Math.max(0, Number(n) || 0);
  if (v < 10000) return formatTokens(v);
  return `${(v / 10000).toFixed(v >= 995000 ? 0 : 1)} 万`;
}
