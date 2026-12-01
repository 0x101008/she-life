/**
 * DeepSeek V4 的文本 prompt 模板（只含本应用用到的 system/user/assistant）。
 * 来源：官方 deepseek_v4_tokenizer.zip 内的 tokenizer_config.json chat_template，
 * 并按 2026-11-22 线上 API 实测补齐了 system / user 消息后的 <｜end▁of▁sentence｜>
 *（官方本地模板只给 assistant 加 EOS，但 API 的 usage.prompt_tokens 会把 system/user
 *  后的 EOS 也算进去；不一致的话会少算 1–2 个 token）。
 * 只用作文本计数；工具调用分支不在这里实现（本站不提供工具）。
 */
export const BOS = '<｜begin▁of▁sentence｜>';
export const EOS = '<｜end▁of▁sentence｜>';
export const USER_TAG = '<｜User｜>';
export const ASSISTANT_TAG = '<｜Assistant｜>';

export function renderDeepSeekPrompt({ systemPrompt = '', messages = [], addGenerationPrompt = true } = {}) {
  const system = String(systemPrompt ?? '');
  let out = BOS + system;
  if (system) out += EOS;
  for (const m of messages || []) {
    if (!m || typeof m.content !== 'string') continue;
    if (m.role === 'user') out += USER_TAG + m.content + EOS;
    else if (m.role === 'assistant') out += ASSISTANT_TAG + m.content + EOS;
    // system 已合并进 systemPrompt；tool 不提供。
  }
  if (addGenerationPrompt) out += ASSISTANT_TAG;
  return out;
}
