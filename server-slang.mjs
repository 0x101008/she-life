/**
 * 网络热梗知识库 + 实时检索。
 *
 * 聊天本身仍然不暴露 tool call：服务端在请求上游前查库，命中就把一小段解释
 * 拼进 system prompt。库里没有、且用户明显在问梗时，才去梗百科/Bing 查。
 *
 * 隐私：只把提取出来的“梗词”（<= 24 字）发给外部站点，不发送整段对话。
 */
import {
  SEED_SLANG,
  SLANG_UPDATED_AT,
  matchSlang,
  extractQueryTerm,
  isSlangQuery,
  isCommonEnglishAcronym,
  buildSlangContext,
} from './shared/slang.mjs';

const UA = 'Mozilla/5.0 (compatible; she-life/1.0; +https://github.com/0x101008/she-life)';
const GENG8 = 'https://www.geng8.com';
const FEED_URL = `${GENG8}/feed.xml`;
const CACHE_MS = 10 * 60_000;
const MAX_TEXT = 2 * 1024 * 1024;

let feedEntries = [];
let feedAt = 0;
let feedError = '';
let feedTimer = null;
let lastSearch = null;

const cache = new Map();

function decodeHtml(s) {
  return String(s || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function stripHtml(html) {
  return decodeHtml(
    String(html || '')
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|section|article|tr|blockquote)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function cap(s, n) {
  const text = String(s || '').replace(/\s+/g, ' ').trim();
  return text.length > n ? `${text.slice(0, n - 1)}…` : text;
}

async function fetchText(url, timeout = 9_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6',
      },
      signal: controller.signal,
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.length > MAX_TEXT) throw new Error('response too large');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

/** 梗百科词条页：搜索命中时 canonical 会直接指向 /word/xxx.html。 */
async function searchGeng8(term) {
  const searchUrl = `${GENG8}/search/?q=${encodeURIComponent(term)}`;
  const html = await fetchText(searchUrl);
  const canonical = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)?.[1] || '';
  let wordUrl = canonical.includes('/word/') ? canonical : '';
  if (!wordUrl) {
    const link = html.match(/href=["'](\/word\/[^"']+\.html)["']/i)?.[1];
    if (link) wordUrl = new URL(link, GENG8).toString();
  }
  if (!wordUrl) return null;

  const page = await fetchText(wordUrl);
  const text = stripHtml(page);
  const title = stripHtml(page.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  const meta = decodeHtml(page.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i)?.[1] || '');
  const heading = text.match(/01\s*词语释义\s*([\s\S]*?)(?:02\s*词源出处|$)/)?.[1] || '';
  const usage = text.match(/03\s*用法示例\s*([\s\S]*?)(?:04\s*词条信息|$)/)?.[1] || '';
  const updated = text.match(/最近更新\s*(\d{4}-\d{2}-\d{2})/)?.[1] || SLANG_UPDATED_AT;
  const cleanTerm = (title.split(/[·|]/)[0] || title)
    .replace(/是什么意思.*$/, '')
    .replace(/\s+/g, '')
    .trim();
  const meaning = cap(heading || meta || '', 420);
  if (!meaning) return null;
  return {
    term: cleanTerm || term,
    meaning,
    usage: cap(usage, 180),
    source: wordUrl,
    updatedAt: updated,
  };
}

/** Bing 只做兜底；如果摘要里没有原词，宁可不返回，避免拿字典释义糊弄。 */
async function searchBing(term) {
  const url = `https://cn.bing.com/search?q=${encodeURIComponent(`"${term}" 梗`)}&count=8&setlang=zh-Hans`;
  const html = await fetchText(url);
  const items = [];
  for (const m of html.matchAll(/<li class=["']b_algo["'][\s\S]*?<\/li>/gi)) {
    const block = m[0];
    const title = stripHtml(block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || '');
    const snippet = stripHtml(block.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '');
    if (!snippet) continue;
    if (!/[\u4e00-\u9fff]/.test(snippet)) continue; // 不要英文站点/词典摘要
    if (!title.includes(term) && !snippet.includes(term)) continue;
    items.push({ title, snippet });
    if (items.length >= 3) break;
  }
  if (!items.length) return null;
  return {
    term,
    meaning: cap(items.map((x) => x.snippet).join('；'), 420),
    usage: '',
    source: url,
    updatedAt: new Date().toISOString().slice(0, 10),
  };
}

function cacheGet(key) {
  const item = cache.get(key);
  if (!item) return undefined;
  if (Date.now() - item.at > CACHE_MS) {
    cache.delete(key);
    return undefined;
  }
  return item.value;
}

function cacheSet(key, value) {
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
}

async function searchLive(term) {
  const key = `q:${term}`;
  const cached = cacheGet(key);
  if (cached !== undefined) return cached;
  let hit = null;
  try {
    hit = await searchGeng8(term);
  } catch (err) {
    console.warn('[slang] geng8 failed:', err?.message || err);
  }
  if (!hit) {
    try {
      hit = await searchBing(term);
    } catch (err) {
      console.warn('[slang] bing failed:', err?.message || err);
    }
  }
  if (hit) hit.kind = 'web';
  cacheSet(key, hit);
  lastSearch = { term, at: Date.now(), ok: Boolean(hit) };
  return hit;
}

function parseRss(xml) {
  const out = [];
  for (const m of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const item = m[1];
    const pick = (tag) => {
      const c = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'))?.[1] || '';
      return stripHtml(c.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'));
    };
    const term = pick('title');
    const meaning = pick('description');
    if (!term || !meaning) continue;
    out.push({
      term,
      meaning: cap(meaning, 260),
      source: pick('link'),
      updatedAt: pick('pubDate') || SLANG_UPDATED_AT,
      category: pick('category'),
      kind: 'feed',
    });
  }
  return out;
}

export async function refreshFeed() {
  try {
    const xml = await fetchText(FEED_URL, 10_000);
    const entries = parseRss(xml);
    if (entries.length) {
      feedEntries = entries.slice(0, 120);
      feedAt = Date.now();
      feedError = '';
    }
  } catch (err) {
    feedError = String(err?.message || err);
    console.warn('[slang] feed failed:', feedError);
  }
}

function matchFeed(text) {
  const t = String(text || '').replace(/\s+/g, '').toLowerCase();
  if (!t) return [];
  return feedEntries
    .filter((e) => {
      const term = String(e.term || '').replace(/\s+/g, '').toLowerCase();
      return term.length >= 2 && t.includes(term);
    })
    .slice(0, 3);
}

function latestFeed() {
  return feedEntries.slice(0, 3);
}

function noHit() {
  return { context: '', hits: [], search: 'none' };
}

/**
 * @param {string} text 用户这一条输入（不发送整段对话）
 * @returns {Promise<{context:string,hits:Array,search:'kb'|'feed'|'web'|'none'}>}
 */
export async function lookupSlang(text) {
  const raw = String(text || '').trim();
  if (!raw) return noHit();
  // 英语缩写不是中文梗，绝不去 Bing 抓英文站点摘要。
  if (isCommonEnglishAcronym(raw)) return noHit();

  const seed = matchSlang(raw);
  if (seed.length) {
    return { context: buildSlangContext(seed, 'kb'), hits: seed, search: 'kb' };
  }

  const feed = matchFeed(raw);
  if (feed.length) {
    return { context: buildSlangContext(feed, 'feed'), hits: feed, search: 'feed' };
  }

  if (!isSlangQuery(raw)) return noHit();

  const term = extractQueryTerm(raw).slice(0, 24);
  if (!term || term.length < 2) {
    // “最近有什么梗/热词”这类问题直接用 RSS 最新几条回答，不必联网。
    const latest = latestFeed();
    if (latest.length && /最近|近期|新梗|热词|流行语/.test(raw)) {
      return { context: buildSlangContext(latest, 'feed'), hits: latest, search: 'feed' };
    }
    return noHit();
  }

  const hit = await searchLive(term);
  if (!hit) return noHit();
  return { context: buildSlangContext([hit], 'web'), hits: [hit], search: 'web' };
}

export function slangStatus() {
  return {
    seed: SEED_SLANG.length,
    feed: feedEntries.length,
    feedAt: feedAt || null,
    feedError,
    cache: cache.size,
    lastSearch,
    updatedAt: SLANG_UPDATED_AT,
  };
}

export function initSlang() {
  void refreshFeed();
  if (feedTimer) clearInterval(feedTimer);
  feedTimer = setInterval(() => void refreshFeed(), 30 * 60_000);
  feedTimer.unref?.();
}
