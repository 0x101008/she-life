// 一条回复最多带一个小表情。
// 早期是“每句话末尾都加”，密度太高；现在只落在最后一句，整条回复最多一个。
// 用户消息、引用卡片和错误气泡不处理；已有表情不重复加。
const EMOJIS = ['🐳', '🐋', '🍚', '🫧', '🌊', '🐟', '✨', '🫶', '😌', '😤', '🥺', '😳'];

function hashString(s) {
  let h = 0;
  for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

function hasEmoji(text) {
  return /\p{Extended_Pictographic}/u.test(String(text));
}

export function decorateEmoji(text, seed = '') {
  const src = String(text ?? '').trim();
  if (!src) return src;
  const segments = src.split('||').map((s) => s.trim()).filter(Boolean);
  if (!segments.length) return '';
  const joined = segments.join('||');
  if (hasEmoji(joined)) return joined;

  const last = segments[segments.length - 1];
  const pick = EMOJIS[hashString(`${seed}|${segments.length}|${last}`) % EMOJIS.length];
  segments[segments.length - 1] = /[。！？!?…]\s*$/.test(last)
    ? last.replace(/([。！？!?…])\s*$/, `$1 ${pick}`)
    : `${last} ${pick}`;
  return segments.join('||');
}
