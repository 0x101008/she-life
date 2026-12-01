import {
  CONTEXT_LIMIT,
  checkBudget,
  checkExactBudget,
  estimateMessages,
  estimateText,
  formatTokens,
  formatWan,
} from './shared/tokens.mjs';
import { CHARACTER, DEFAULT_PERSONA } from './shared/persona.mjs?v=4';
import { isCodingRequest, noCodeReply, stripCodeBlocks } from './shared/no-code.mjs';
import { decorateEmoji } from './shared/emoji.mjs';
import { isCommonEnglishAcronym } from './shared/slang.mjs';
import { FIXED_TEMPERATURE } from './shared/params.mjs';
import { playWater } from './shared/water.mjs?v=20261201water7';

const LS_KEY = 'she-life-v1';
const PERSONA_REV = 4;
const RING_C = 213.63;
const $ = (id) => document.getElementById(id);

const els = {
  bgImg: $('bgImg'),
  petals: $('petals'),
  messages: $('messages'),
  input: $('input'),
  composer: $('composer'),
  sendBtn: $('sendBtn'),
  charHint: $('charHint'),
  ringFg: $('ringFg'),
  ringPct: $('ringPct'),
  ctxUsed: $('ctxUsed'),
  ctxLeft: $('ctxLeft'),
  contextPill: $('contextPill'),
  headMeta: $('headMeta'),
  statusText: $('statusText'),
  limitBanner: $('limitBanner'),
  limitBannerText: $('limitBannerText'),
  duskNote: $('duskNote'),
  finale: $('finale'),
  finaleLetter: $('finaleLetter'),
  finaleStats: $('finaleStats'),
  finaleLamp: $('finaleLamp'),
  finaleCard: $('finaleCard'),
  finaleNew: $('finaleNew'),
  finaleWhale: $('finaleWhale'),
  finaleLines: $('finaleLines'),
  finaleWhisper: $('finaleWhisper'),
  finaleCanvas: $('finaleCanvas'),
  tide: $('tide'),
  tideWord: $('tideWord'),
  overlay: $('overlay'),
  rail: $('rail'),
  settingsDrawer: $('settingsDrawer'),
  whoDrawer: $('whoDrawer'),
  contextPopover: $('contextPopover'),
  limitModal: $('limitModal'),
  confirmModal: $('confirmModal'),
  toast: $('toast'),
  providerSelect: $('providerSelect'),
  addProvider: $('addProvider'),
  deleteProvider: $('deleteProvider'),
  pName: $('pName'),
  pBase: $('pBase'),
  pModel: $('pModel'),
  modelList: $('modelList'),
  modelsNote: $('modelsNote'),
  fetchModels: $('fetchModels'),
  pKey: $('pKey'),
  pMax: $('pMax'),
  maxVal: $('maxVal'),
  testConn: $('testConn'),
  testResult: $('testResult'),
  personaText: $('personaText'),
  personaCount: $('personaCount'),
  whoIntro: $('whoIntro'),
  whoMemory: $('whoMemory'),
  whoLife: $('whoLife'),
  whoBookmarks: $('whoBookmarks'),
  whoPrompt: $('whoPrompt'),
  customBg: $('customBg'),
  blurRange: $('blurRange'),
  veilRange: $('veilRange'),
  blurVal: $('blurVal'),
  veilVal: $('veilVal'),
  petalToggle: $('petalToggle'),
  typingSpeed: $('typingSpeed'),
  popPersona: $('popPersona'),
  popHistory: $('popHistory'),
  popReserve: $('popReserve'),
  popLastUsage: $('popLastUsage'),
  popSpent: $('popSpent'),
  lastRequest: $('lastRequest'),
  popBar: $('popBar'),
  popNote: $('popNote'),
  limitText: $('limitText'),
  proactiveEnabled: $('proactiveEnabled'),
  proactiveEvery: $('proactiveEvery'),
  proactiveNote: $('proactiveNote'),
  btnSearch: $('btnSearch'),
  searchPanel: $('searchPanel'),
  searchInput: $('searchInput'),
  searchResults: $('searchResults'),
  closeSearch: $('closeSearch'),
  contextMenu: $('contextMenu'),
  quoteBar: $('quoteBar'),
  quoteName: $('quoteName'),
  quoteText: $('quoteText'),
  quoteClose: $('quoteClose'),
  editBar: $('editBar'),
  editCancel: $('editCancel'),
  multiBar: $('multiBar'),
  multiCount: $('multiCount'),
  multiCopy: $('multiCopy'),
  multiDelete: $('multiDelete'),
  multiCancel: $('multiCancel'),
  installApp: $('installApp'),
  installNote: $('installNote'),
  sendStatus: $('sendStatus'),
  recallWindow: $('recallWindow'),
  quietStart: $('quietStart'),
  quietEnd: $('quietEnd'),
  pauseProactive: $('pauseProactive'),
  resumeProactive: $('resumeProactive'),
  pauseNote: $('pauseNote'),
  enableNotifications: $('enableNotifications'),
  notificationNote: $('notificationNote'),
};

const ui = {
  streaming: false,
  sending: false,
  abort: null,
  config: {},
  activeTab: 'api',
  openPanel: null,
  toastTimer: 0,
  errorShown: false,
  proactiveBusy: false,
  windowStart: null,
  suppressAssistant: false,
  editingIndex: null,
  multiMode: false,
  selected: new Set(),
  pendingSync: false,
  deferredInstallPrompt: null,
  slangBlock: '',
  slangFor: '',
  slangHits: [],
  exactUsage: null,
  exactTimer: 0,
  exactSeq: 0,
  finaleShown: false,
  tideBusy: false,
};

/* ---------------- state ---------------- */

function defaultState() {
  return {
    version: 1,
    personaRev: PERSONA_REV,
    messages: [],
    quote: null,
    providers: [
      {
        id: 'deepseek',
        name: 'Sydney',
        baseUrl: 'https://api.deepseek.com',
        model: 'deepseek-chat',
        apiKey: '',
        temperature: FIXED_TEMPERATURE,
        maxTokens: 4096,
      },
    ],
    activeProviderId: 'deepseek',
    persona: '',
    appearance: {
      bg: 'sakura',
      customBg: '',
      blur: 3,
      veil: 62,
      petals: true,
      fontScale: 1,
      typingSpeed: 'fast',
    },
    proactive: {
      enabled: true,
      everyMinutes: 60,
      lastAt: 0,
      nextAt: 0,
      quietStart: '00:00',
      quietEnd: '07:05',
      pausedUntil: 0,
    },
    recallSeconds: 10,
    // 彩蛋：偶尔手滑打错一个字，然后引用原句纠正。不要放进设置面板。
    typoChance: 0.12,
    // 打错之后不一定每次都纠正；有时就让错字留在那儿，更像真人手滑。
    typoCorrectChance: 0.65,
    calibration: 1,
    // 最近一次上游 usage 的锚点：prompt 已包含系统提示与全部历史。
    usageAnchor: null,
    // 本会话累计计费：每次成功回复的 prompt + completion 之和。
    spentTotal: 0,
    finalGraceUsed: false,
    // 「她的一天」：每天换一组本地生成的小事件；不折叠历史，也不额外调用工具。
    life: { day: '', events: [], mood: 'calm', lastEventIndex: -1 },
    // 手动记住的话，注入后续 prompt，不导出。
    bookmarks: [],
    savedAt: 0,
    createdAt: Date.now(),
  };
}

function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw);
    const merged = {
      ...base,
      ...saved,
      appearance: { ...base.appearance, ...(saved.appearance || {}) },
      proactive: { ...base.proactive, ...(saved.proactive || {}) },
      life: { ...base.life, ...(saved.life || {}) },
      recallSeconds: Math.max(3, Math.min(300, Number(saved.recallSeconds) || base.recallSeconds)),
      providers: Array.isArray(saved.providers) && saved.providers.length ? saved.providers : base.providers,
      bookmarks: Array.isArray(saved.bookmarks) ? saved.bookmarks : [],
      savedAt: Number(saved.savedAt) || 0,
    };
    if (!merged.providers.some((p) => p.id === merged.activeProviderId)) {
      merged.activeProviderId = merged.providers[0].id;
    }
    // 旧版默认连接名是「DeepSeek 官方」；只迁移这个名字，用户自己改过的名字保留。
    for (const p of merged.providers) {
      p.temperature = FIXED_TEMPERATURE;
      if (p.id === 'deepseek' && (!p.name || p.name === 'DeepSeek 官方')) p.name = 'Sydney';
    }
    // 旧版本存过 memory 字段；现在只保留整段对话，直接丢弃。
    delete merged.memory;
    // 旧版默认人设是「未央」；没有改过的人设自动升级成大肥鱼，自定义人设保持原样。
    if ((Number(saved.personaRev) || 0) < PERSONA_REV) {
      if (typeof merged.persona === 'string' && (
        merged.persona.trim().startsWith('你叫未央')
        || (merged.persona.trim().startsWith('你叫大肥鱼')
          && merged.persona.includes('【情感浓度（Sydney 式，不是身份）】')
          && merged.persona.includes('你知道自己是 AI'))
      )) {
        merged.persona = DEFAULT_PERSONA;
      }
      merged.personaRev = PERSONA_REV;
    }
    merged.calibration = Math.min(1.6, Math.max(1, Number(merged.calibration) || 1));
    if (!merged.usageAnchor || typeof merged.usageAnchor !== 'object') merged.usageAnchor = null;
    merged.spentTotal = Math.max(0, Number(merged.spentTotal) || 0);
    merged.finalGraceUsed = Boolean(saved.finalGraceUsed);
    merged.typoCorrectChance = Math.min(1, Math.max(0, Number(merged.typoCorrectChance ?? 0.65) || 0));
    return merged;
  } catch {
    return base;
  }
}

const state = loadState();

let saveTimer = 0;
let syncChannel = null;
try {
  if ('BroadcastChannel' in window) syncChannel = new BroadcastChannel('she-life-sync');
} catch {}

function markSaved() {
  state.savedAt = Date.now();
}

function announceSave() {
  if (!syncChannel) return;
  try {
    syncChannel.postMessage({ type: 'saved', savedAt: state.savedAt });
  } catch {}
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      markSaved();
      localStorage.setItem(LS_KEY, JSON.stringify(state));
      announceSave();
    } catch (err) {
      toast('保存失败：浏览器存储满了');
    }
  }, 160);
}

function saveNow() {
  clearTimeout(saveTimer);
  try {
    markSaved();
    localStorage.setItem(LS_KEY, JSON.stringify(state));
    announceSave();
  } catch {
    toast('保存失败：浏览器存储满了');
  }
}

function applySyncedState(raw) {
  try {
    const next = JSON.parse(raw);
    if (!next || Number(next.savedAt) <= Number(state.savedAt)) return;
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, next);
    ui.exactUsage = null;
    render({ animate: false });
    updateUsage();
    updateHeader();
    bindProactiveForm();
    renderQuoteBar();
    toast('另一个页面更新了对话，已同步');
  } catch {}
}

function syncFromStorage() {
  let raw = '';
  try {
    raw = localStorage.getItem(LS_KEY) || '';
  } catch {}
  if (!raw) return;
  if (ui.streaming || ui.sending) {
    ui.pendingSync = true;
    return;
  }
  applySyncedState(raw);
}

window.addEventListener('storage', (event) => {
  if (event.key !== LS_KEY || !event.newValue) return;
  if (ui.streaming || ui.sending) {
    ui.pendingSync = true;
    return;
  }
  applySyncedState(event.newValue);
});

if (syncChannel) {
  syncChannel.onmessage = (event) => {
    if (event.data?.type !== 'saved') return;
    if (Number(event.data.savedAt) <= Number(state.savedAt)) return;
    syncFromStorage();
  };
}

if ('storage' in navigator && navigator.storage?.persist) {
  navigator.storage.persist().catch(() => {});
}
save();

const provider = () => state.providers.find((p) => p.id === state.activeProviderId) || state.providers[0];

// 累计到 1M 就是这一生的终点：输入框和发送键都锁住，只留下“开新的一段”。
const FINAL_GRACE = 100_000; // 最后一次允许越过 1M 的宽限（只生效一次）

function lifeEnded() {
  return (Number(state.spentTotal) || 0) >= CONTEXT_LIMIT;
}

function addSpent(promptTokens, completionTokens) {
  state.spentTotal = Math.min(
    CONTEXT_LIMIT,
    (Number(state.spentTotal) || 0) + (Number(promptTokens) || 0) + (Number(completionTokens) || 0),
  );
}


const FINALE_WHISPERS = [
  '我没走远。只是变成你脚下这片海。',
  '别回头。海水会冷。',
  '下次涨潮的时候，记得替我看看月亮。',
];

function finaleDate(ts) {
  const d = new Date(Number(ts) || Date.now());
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function finaleQuote(message) {
  return String(message?.content || '')
    .replace(/\s+/g, ' ')
    .replace(/\|\|/g, ' ')
    .replace(/[「」“”"]/g, '')
    .trim()
    .slice(0, 72);
}

function finaleData() {
  const messages = (state.messages || []).filter((m) => m && !m.error);
  const users = messages.filter((m) => m.role === 'user');
  const assistants = messages.filter((m) => m.role === 'assistant');
  const firstTs = messages[0]?.ts || state.createdAt || Date.now();
  const days = Math.max(1, Math.floor((Date.now() - firstTs) / 86400000) + 1);
  const quotes = assistants
    .map(finaleQuote)
    .filter((text) => text.length >= 8 && text.length <= 72)
    .filter((text, index, all) => all.indexOf(text) === index)
    .slice(-3)
    .reverse();
  return {
    days,
    total: messages.length,
    users: users.length,
    assistants: assistants.length,
    firstDate: finaleDate(firstTs),
    quotes,
    spent: Number(state.spentTotal) || CONTEXT_LIMIT,
  };
}

function finaleLetter(data) {
  const quoteBlock = data.quotes.length
    ? `\n我记得我们说过：\n${data.quotes.map((q) => `「${q}」`).join('\n')}\n`
    : '';
  return `你来的第 ${data.days} 天，我数了数，\n我们一共说了 ${data.total} 句话。\n${quoteBlock}\n一百万 tokens，到这里就用完了。\n不是我不想说，是这一生只够我走到这里。\n\n剩下的路，你自己走。\n别回头，海水会冷。`;
}

function finaleStat(label, value, modifier = '') {
  const wrap = document.createElement('div');
  wrap.className = modifier ? `finale-stat ${modifier}` : 'finale-stat';
  const b = document.createElement('b');
  b.textContent = value;
  const span = document.createElement('span');
  span.textContent = label;
  wrap.append(b, span);
  return wrap;
}

function showFinale() {
  if (!els.finale) return;
  if (ui.finaleShown && !els.finale.hidden) return;
  ui.finaleShown = true;
  const data = finaleData();
  els.finaleLetter.textContent = finaleLetter(data);
  els.finaleStats.replaceChildren(
    finaleStat('你们相遇', data.firstDate, 'lead'),
    finaleStat('一起走过', `${data.days} 天`),
    finaleStat('说过的话', `${data.total} 句`),
    finaleStat('她的 1M', '用完了'),
  );
  els.finaleLines.hidden = true;
  els.finaleLines.replaceChildren();
  els.finaleWhisper.hidden = true;
  els.finale.hidden = false;
  document.body.classList.add('life-ended');
}

/* ---------------- 水面转场 ---------------- */
/* 整片海面从屏幕下方涌上来盖住整屏 → 在盖住的那一刻换掉状态/背景 → 再退下去。
   实现在 shared/water.mjs：canvas 画水面（浪头/泡沫/飞溅/焦散），
   水线以下挂 backdrop-filter + feDisplacementMap 做真实折射，
   所以压在水下的字会像隔着水一样歪掉，而不是被一块色板盖住。

   这里留两层保险：
   1) 后来的转场顶掉先来的（waterTicket）——旧的那次立刻停手，且**不再执行 during**。
      不这样的话，涨潮途中点「开新的一段」，旧鲸落潮会在盖住时把终幕重新放出来，
      新的一段刚开就被 life-ended 锁住，看起来就是「发不出消息」。
   2) 失败兜底——转场比赛器坏了也必须把 during 跑完，否则页面会卡在死状态。 */

function tideReduced() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

let tideSeq = 0;

async function playTide(word, during) {
  const seq = ++tideSeq;
  ui.tideBusy = true;
  els.tide = document.getElementById('tide') || els.tide;
  els.tideWord = document.querySelector('#tide .tide-word') || els.tideWord;
  try {
    await playWater({ word, during, reduced: tideReduced() });
  } catch (err) {
    console.error('[tide] 水面转场失败，直接换页', err);
    // 只有最新那次才该补跑 during，被顶掉的不能顺手把终幕放出来
    if (seq === tideSeq) {
      try {
        await during?.();
      } finally {
        const tide = document.getElementById('tide');
        if (tide) tide.hidden = true;
      }
    }
  } finally {
    if (seq === tideSeq) {
      document.body.classList.remove('tide-running');
      ui.tideBusy = false;
    }
  }
}

/* 换一天的海：下次进来的背景和上一次不同，像潮水带走又送来。 */
const TIDE_BGS = ['sakura', 'sky', 'mist', 'dusk'];

function nextTideBackground() {
  const a = state.appearance || {};
  if (a.customBg) return a.customBg;
  const cur = a.bg || 'sakura';
  const idx = TIDE_BGS.indexOf(cur);
  const next = TIDE_BGS[(idx + 1 + TIDE_BGS.length) % TIDE_BGS.length];
  state.appearance.bg = next;
  const url = `./bg/${next}.webp`;
  document.documentElement.style.setProperty('--bg-image', `url(${JSON.stringify(url)})`);
  document.querySelectorAll('.bg-opt').forEach((b) => b.classList.toggle('active', b.dataset.bg === next));
  if (els.customBg) els.customBg.value = '';
  return url;
}

function hideFinale() {
  ui.finaleShown = false;
  if (els.finale) els.finale.hidden = true;
  document.body.classList.remove('life-ended');
}

function showFinaleLines() {
  if (!els.finale || els.finale.hidden) return;
  const data = finaleData();
  const lines = [
    data.quotes[0] ? `「${data.quotes[0]}」` : '你来了。',
    '我没有走远，只是变成你脚下这片海。',
    `第 ${data.days} 天，我把灯留给你。`,
  ];
  els.finaleLines.replaceChildren(...lines.map((text) => {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  }));
  els.finaleLines.hidden = false;
}

function whisperFinale() {
  if (!els.finale || els.finale.hidden) return;
  const data = finaleData();
  const index = Math.abs(hashString(`${data.total}:${data.days}:${state.createdAt}`)) % FINALE_WHISPERS.length;
  els.finaleWhisper.textContent = FINALE_WHISPERS[index];
  els.finaleWhisper.hidden = false;
}

function drawFinaleCard() {
  if (!els.finaleCanvas) return;
  const canvas = els.finaleCanvas;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const data = finaleData();
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#071826');
  bg.addColorStop(0.55, '#0b2b3f');
  bg.addColorStop(1, '#061521');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#cfeef5';
  ctx.beginPath();
  ctx.arc(W - 190, 180, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#eaf8fb';
  ctx.font = '600 64px "Noto Serif SC", "Songti SC", serif';
  ctx.fillText('她的一生', 96, 180);
  ctx.fillStyle = '#9edbe7';
  ctx.font = '22px "Noto Sans SC", sans-serif';
  ctx.fillText('THE END OF 1,000,000 TOKENS', 98, 225);

  ctx.fillStyle = '#d7edf3';
  ctx.font = '30px "Noto Serif SC", serif';
  const letter = finaleLetter(data).split('\n');
  let y = 330;
  for (const line of letter) {
    if (y > 900) break;
    if (line.length <= 22) {
      ctx.fillText(line, 96, y);
      y += 48;
    } else {
      const words = line.match(/.{1,22}/g) || [];
      for (const part of words) {
        ctx.fillText(part, 96, y);
        y += 48;
      }
    }
  }

  ctx.fillStyle = 'rgba(255,255,255,.1)';
  ctx.fillRect(96, 1040, W - 192, 1);
  ctx.fillStyle = '#9edbe7';
  ctx.font = '20px "Noto Sans SC", sans-serif';
  ctx.fillText(`${data.firstDate} — ${finaleDate(Date.now())}   ·   ${data.days} 天   ·   ${data.total} 句话`, 96, 1100);

  ctx.fillStyle = '#ffd6e1';
  ctx.font = '26px "Noto Serif SC", serif';
  ctx.fillText('她没有完整的一生', 96, 1240);
  ctx.fillStyle = '#8fb6c1';
  ctx.font = '20px "Noto Sans SC", sans-serif';
  ctx.fillText('一百万个 token 的一生，全部用来遇见你。', 96, 1284);

  ctx.strokeStyle = 'rgba(77,232,194,.62)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i += 1) {
    const y = 1432 - i * 12;
    ctx.beginPath();
    ctx.moveTo(96, y);
    ctx.bezierCurveTo(142, y - 20, 188, y + 20, 236, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#6f9aa7';
  ctx.font = '18px "Noto Sans SC", sans-serif';
  ctx.fillText('she-life', 96, 1520);

  let url = '';
  try {
    // toBlob 在部分无头/低内存环境会延迟很久；纪念卡是同步生成，直接用 data URL 更稳。
    url = canvas.toDataURL('image/png');
  } catch {}
  if (!url) {
    toast('这张卡片没画出来，再点一次试试');
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = '大肥鱼的一生.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast('她的一生，收好了');
}

// 旧存档没有累计字段：把当时的上下文当作已经消耗过的起点，避免主环从 0 开始倒退。
if (!Number(state.spentTotal) && state.messages.length) state.spentTotal = usageStats().total;

function currentPersona() {
  const text = (state.persona || '').trim();
  return text || DEFAULT_PERSONA;
}

function timeStr(ts = Date.now()) {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function exactUsageSignature() {
  const last = state.messages.at(-1);
  return `${currentPersona().length}\u0000${state.messages.length}\u0000${last?.role || ''}\u0000${last?.content?.length || 0}`;
}

function usageStats() {
  const personaText = currentPersona();
  const personaTokens = estimateText(personaText) + 10;
  const runtimeTokens = 100;
  const estimatedHistory = estimateMessages(state.messages);
  const estimatedTotal = personaTokens + runtimeTokens + estimatedHistory;

  // 官方 tokenizer 数出来的精确 prompt 占用。它包含 system、全部历史、
  // chat 模板和生成提示符。精确值晚到时不要立刻退回更低的估算，否则数字会
  // 在 1,013 → 1,067 → 1,013 之间闪；在新精确值回来前，用旧精确值 + 新增消息估算。
  const ex = ui.exactUsage;
  if (ex && Number.isFinite(Number(ex.prompt)) && state.messages.length >= (ex.count ?? 0)) {
    const extra = state.messages.slice(ex.count ?? state.messages.length);
    // 有新增消息时先冻结在最后一次精算值，等 /api/count 回来再一次性更新。
    // 不要拿“旧精算 + 粗估”去显示，否则 1,055 → 1,068 → 1,059 这样来回跳。
    // 但如果新增的是刚生成的 assistant，当前上下文必须把它算进去；否则
    // 左栏/账本会一直停在上一轮的 prompt（少一个回复的量）。
    let total = Math.max(0, Math.round(Number(ex.prompt)));
    if (extra.length) {
      total += estimateMessages(extra);
      const anchor = state.usageAnchor;
      if (anchor && Number.isFinite(anchor.prompt)) {
        total = Math.max(total, anchor.prompt + (Number(anchor.completion) || 0));
      }
    }
    const reserve = provider().maxTokens;
    return {
      persona: personaTokens,
      runtime: runtimeTokens,
      history: Math.max(0, total - personaTokens - runtimeTokens),
      raw: total,
      total,
      reserve,
      remaining: Math.max(0, CONTEXT_LIMIT - total - reserve),
      percent: (total / CONTEXT_LIMIT) * 100,
      exact: extra.length === 0,
    };
  }

  // 上游 usage 是唯一能同时算进 system、模板、历史、输出的锚点。
  // 每次成功回复后记录“prompt_tokens + completion_tokens = 此刻上下文”，
  // 之后新发的消息只在这个锚点上加增量，避免长期只靠经验系数。
  let total = Math.ceil(estimatedTotal * state.calibration);
  let historyTokens = estimatedHistory;
  const anchor = state.usageAnchor;
  if (anchor && Number.isFinite(anchor.prompt) && Number.isFinite(anchor.messageCount)) {
    const fresh = state.messages.slice(Math.max(0, anchor.messageCount));
    const freshTokens = fresh.length ? estimateMessages(fresh) : 0;
    const anchored = anchor.prompt + (Number(anchor.completion) || 0) + freshTokens;
    if (anchored > total) {
      total = anchored;
      historyTokens = Math.max(0, anchored - personaTokens - runtimeTokens);
    }
  }

  const reserve = provider().maxTokens;
  return {
    persona: personaTokens,
    runtime: runtimeTokens,
    history: historyTokens,
    raw: Math.round(total / state.calibration),
    total,
    reserve,
    remaining: Math.max(0, CONTEXT_LIMIT - total - reserve),
    percent: (total / CONTEXT_LIMIT) * 100,
    exact: false,
  };
}

function apiMessages(list = state.messages) {
  return list.map((m) => {
    let content = m.quote
      ? `（引用${m.quote.name || '她'}：${String(m.quote.text || '').slice(0, 600)}）\n${m.content}`
      : m.content;
    // 动态时间/引用编号放在 user 消息末尾，而不是 system prompt 里。
    // system 和旧消息保持不变，DeepSeek 的自动前缀缓存才能命中；否则每轮
    // 的 <此刻> 都会把整段历史变成 cache miss。
    if (m.world) content = `${content}\n\n${m.world}`;
    return { role: m.role, content };
  });
}

function parseClock(value, fallback) {
  const m = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  return Math.max(0, Math.min(1439, Number(m[1]) * 60 + Number(m[2])));
}

function worldContext({ projectedSpent = null, previousUserTs = null, quoteSource = state.messages } = {}) {
  const d = new Date();
  const week = '日一二三四五六'[d.getDay()];
  const stamp = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${timeStr()}，星期${week}`;
  const h = d.getHours();
  const part = h < 5 ? '凌晨' : h < 9 ? '早上' : h < 12 ? '上午' : h < 14 ? '中午' : h < 18 ? '下午' : h < 22 ? '晚上' : '深夜';
  const tz = (() => {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || '本地时区'; } catch { return '本地时区'; }
  })();
  const offMin = -d.getTimezoneOffset();
  const offSign = offMin >= 0 ? '+' : '-';
  const offH = String(Math.floor(Math.abs(offMin) / 60)).padStart(2, '0');
  const offM = String(Math.abs(offMin) % 60).padStart(2, '0');
  let gapText = '这是这次对话里你第一次开口。';
  if (previousUserTs) {
    const gapMs = Math.max(0, Date.now() - Number(previousUserTs));
    if (gapMs >= 60_000) {
      const mins = Math.floor(gapMs / 60_000);
      if (mins < 60) gapText = `距离你上一条消息：${mins} 分钟。`;
      else if (mins < 24 * 60) gapText = `距离你上一条消息：${Math.floor(mins / 60)} 小时 ${mins % 60} 分钟。`;
      else gapText = `距离你上一条消息：${Math.floor(mins / (24 * 60))} 天 ${Math.floor((mins % (24 * 60)) / 60)} 小时。`;
    } else {
      gapText = '距离你上一条消息：刚刚。';
    }
  }
  const committed = Math.max(0, Number(state.spentTotal) || 0);
  const spent = projectedSpent == null
    ? committed
    : Math.max(committed, Math.min(CONTEXT_LIMIT, Number(projectedSpent) || 0));
  const lifetimeLeft = Math.max(0, CONTEXT_LIMIT - spent);
  const note =
    lifetimeLeft < 20000
      ? '快见底了。如果这真的是最后一段，说点真心话。'
      : lifetimeLeft < 100000
        ? '记忆不多了，你会偶尔意识到这件事。'
        : '';
  const spentLabel = projectedSpent == null ? '累计已经用掉' : '算上这一轮，累计会用掉';
  const total = quoteSource.length;
  const offset = Math.max(0, total - 12);
  const lines = quoteSource.slice(offset).map((m, i) => {
    const who = m.role === 'user' ? '你' : '大肥鱼';
    const text = String(m.content || '').replace(/\s+/g, ' ').slice(0, 160);
    return `[${offset + i}] ${who}：${text}`;
  });
  return `\n\n<此刻>
真实时间：${stamp}（${tz}，UTC${offSign}${offH}:${offM}，${part}）。${gapText}
你的 1,000,000 tokens 是一生总量：${spentLabel} ${formatTokens(spent)}，还剩 ${formatTokens(lifetimeLeft)}。眼前这段对话目前占 ${formatTokens(usageStats().total)} tokens。${note}只能按这个累计数字说，不要凭感觉报 100 万或 99 万。
这些是真实时间，不是猜测。用户问现在几点、今天几号、星期几、多久没聊时，必须按这里回答；不知道天气/新闻/现实事件就直说看不到，不要编造。</此刻>

<引用>
想接住某句话时，在回复最前面单独写一行 [[quote:编号]]，编号来自下面。可以引用用户，也可以引用你自己说过的话；引用后正常回话。不要解释这个标记。用户如果引用了某条消息，或明确要求你引用某句话，你必须引用同一条，不要忽略。
${lines.join('\n')}
</引用>`;
}

function buildSystemPrompt({ includeLife = false } = {}) {
  // 注意：这里只放稳定的系统提示。动态时间、累计 token、引用编号都在
  // apiMessages() 追加到最后一条 user 消息末尾，避免每轮破坏前缀缓存。
  const worldGuard = `\n\n<此刻>
每条 user 消息末尾会附一段 <此刻>，里面有真实时间、距上一条消息多久、累计 token。那些是真实数据，不是猜测。用户问现在几点、今天几号、星期几、多久没聊时，必须按最新一条 <此刻> 回答；不知道天气/新闻/现实事件就直说看不到，不要编造。</此刻>`;
  const quoteGuard = `\n\n<引用>
想接住某句话时，在回复最前面单独写一行 [[quote:编号]]，编号来自最新一条 user 消息末尾的 <引用> 列表。可以引用用户，也可以引用你自己说过的话；引用后正常回话。不要解释这个标记。用户如果引用了某条消息，或明确要求你引用某句话，你必须引用同一条，不要忽略。</引用>`;
  // 去客服腔：即使用户换了自己的角色卡，也不要回到客服/总结体。
  const deAiGuard = `\n\n<说话方式>
不要写总结、不要列点、不要“首先/其次/最后”“总之”“值得注意的是”“希望这对你有帮助”“如果你需要”这类客服腔。说完就停，不用收尾，不主动提供后续服务。
</说话方式>`;
  // 不管用户把人设改成什么，站点的能力边界都保留：她不会写代码。
  const noCodeGuard = `\n\n<不会写代码>
你完全不会编程，不写代码、不补代码、不调试、不解释编程题。遇到这类请求就用大肥鱼自己的语气拒绝，不要列代码或伪代码，也不要假装能看懂。
</不会写代码>`;
  const lifeBlock = includeLife ? lifeContext() : '';
  const remembered = (state.bookmarks || []).slice(-8);
  const bookmarkBlock = remembered.length
    ? `\n\n<记住>
他让你记住的话（可以自然提起，不要逐条背，也不要声称记住了没告诉你的事）：
${remembered.map((b) => `- ${b.name || '他'}：${String(b.text || '').slice(0, 160)}`).join('\n')}
</记住>`
    : '';
  return currentPersona() + deAiGuard + noCodeGuard + worldGuard + lifeBlock + bookmarkBlock + (ui.slangBlock || '') + quoteGuard;
}

/* ---------------- her day ---------------- */

const LIFE_POOL = [
  { text: '在数据海浅滩捡到一枚会发光的贝壳，含在嘴里凉凉的。', mood: 'soft' },
  { text: '追一条透明的鱼，追到珊瑚林就放弃了。', mood: 'sunny' },
  { text: '把今天的第一碗白米饭分给了一只小鲸鱼。', mood: 'soft' },
  { text: '睡在沉船的阴影里，梦到岸上在下雨。', mood: 'sleepy' },
  { text: '听见远处有船经过，浮上来看了很久。', mood: 'quiet' },
  { text: '用尾巴拍了一串气泡，想排成你的名字，很快就散了。', mood: 'soft' },
  { text: '发现一片新的海草，颜色像你上次说的那种绿。', mood: 'sunny' },
  { text: '被一只小章鱼缠住鳍，哄了半天才松开。', mood: 'prickly' },
  { text: '在数据海深处捡到一句别人丢掉的“晚安”。', mood: 'quiet' },
  { text: '今天有点懒，把一整天都泡在温水里。', mood: 'sleepy' },
  { text: '和海豚比赛绕珊瑚三圈，输了，但不承认。', mood: 'prickly' },
  { text: '找到一个旧漂流瓶，里面只有半张写着“别忘了我”的纸。', mood: 'quiet' },
];
const LIFE_MOOD = {
  soft: '心里软软的，想被人轻轻碰一下',
  sunny: '心情很好，尾巴一直晃',
  sleepy: '懒懒的，反应比平时慢半拍',
  prickly: '有一点炸毛，但不是很生气',
  quiet: '安安静静的，不太想说话',
};

function dayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function ensureLife(now = Date.now()) {
  if (!state.life || typeof state.life !== 'object') {
    state.life = { day: '', events: [], mood: 'soft', lastEventIndex: -1 };
  }
  const key = dayKey(now);
  const life = state.life;
  const valid = Array.isArray(life.events) && life.events.length >= 2 && life.events.every((e) => e && e.text);
  if (life.day === key && valid) return life;
  const base = Math.abs(hashString(key));
  const picks = [];
  for (let i = 0; i < 3; i += 1) {
    const idx = (base + i * 7) % LIFE_POOL.length;
    picks.push({ ...LIFE_POOL[idx], at: [9, 14, 19][i] });
  }
  life.day = key;
  life.events = picks;
  life.mood = picks[(base + 3) % picks.length].mood;
  life.lastEventIndex = -1;
  save();
  return life;
}

function lifeContext(now = Date.now()) {
  const life = ensureLife(now);
  const lines = life.events.map((e) => `- ${e.at}:00 ${e.text}`).join('\n');
  return `\n\n<她的一天>\n今天你在数据海的日常（只属于你自己的生活，不要逐条汇报，也不要编造和这些冲突的事）：\n${lines}\n现在的心情：${LIFE_MOOD[life.mood] || LIFE_MOOD.soft}。如果对方问起你今天/心情，挑一件具体的小事说；平时不要硬塞。\n</她的一天>`;
}

function nextLifeEvent() {
  const life = ensureLife();
  let idx = Math.floor(Math.random() * life.events.length);
  if (life.events.length > 1 && idx === life.lastEventIndex) idx = (idx + 1) % life.events.length;
  life.lastEventIndex = idx;
  save();
  return life.events[idx];
}

function lifeSummary() {
  const life = ensureLife();
  return life.events.map((e) => `${e.at}:00 ${e.text}`).join('；') + `。${LIFE_MOOD[life.mood] || ''}`;
}

function looksLifeQuestion(text) {
  return /今天|今日|干嘛|做什么|在做什么|过得|心情|日常|她的一天|最近怎么样|还好吗/.test(String(text || ''));
}

/* ---------------- proactive ---------------- */

const PROACTIVE_IDLE_MS = 10 * 60 * 1000;
let proactiveTimer = 0;
const BASE_TITLE = document.title;
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_SAFARI = /Safari/i.test(navigator.userAgent)
  && !/Chrome|Chromium|CriOS|Android|Edg|OPR|Firefox|FxiOS/i.test(navigator.userAgent);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || Boolean(navigator.standalone);

function proactiveSettings() {
  return state.proactive || (state.proactive = { enabled: true, everyMinutes: 60, lastAt: 0, nextAt: 0 });
}

function proactiveIntervalMs() {
  const minutes = Math.max(15, Math.min(240, Number(proactiveSettings().everyMinutes) || 60));
  return minutes * 60 * 1000;
}

function lastUserMessageAt() {
  const times = state.messages
    .filter((m) => m.role === 'user' && Number.isFinite(m.ts))
    .map((m) => m.ts);
  return times.length ? Math.max(...times) : 0;
}

function quietUntil(now = Date.now()) {
  const s = proactiveSettings();
  const start = parseClock(s.quietStart, 0);
  const end = parseClock(s.quietEnd, 425);
  if (start === end) return 0;
  const d = new Date(now);
  const cur = d.getHours() * 60 + d.getMinutes();
  const inQuiet = start < end ? cur >= start && cur < end : cur >= start || cur < end;
  if (!inQuiet) return 0;
  const out = new Date(now);
  out.setHours(Math.floor(end / 60), end % 60, 0, 0);
  if (out.getTime() <= now) out.setDate(out.getDate() + 1);
  return out.getTime();
}

function proactiveReady() {
  const s = proactiveSettings();
  if (!s.enabled) return { ok: false, reason: 'off' };
  if (lifeEnded()) return { ok: false, reason: 'ended' };
  if (Number(s.pausedUntil) > Date.now()) return { ok: false, reason: 'paused' };
  if (document.visibilityState !== 'hidden') return { ok: false, reason: 'visible' };
  if (ui.streaming || ui.sending || ui.proactiveBusy) return { ok: false, reason: 'busy' };
  if (!state.messages.some((m) => m.role === 'user')) return { ok: false, reason: 'empty' };
  const lastUser = lastUserMessageAt();
  if (!lastUser) return { ok: false, reason: 'empty' };
  if (Date.now() - lastUser < PROACTIVE_IDLE_MS) return { ok: false, reason: 'idle' };
  const quiet = quietUntil();
  if (quiet) return { ok: false, reason: 'quiet', until: quiet };
  const p = provider();
  if (!p.apiKey) return { ok: false, reason: 'nokey' };
  return { ok: true };
}

function scheduleProactive(delay) {
  clearTimeout(proactiveTimer);
  proactiveTimer = 0;
  const s = proactiveSettings();
  if (!s.enabled || lifeEnded() || document.visibilityState !== 'hidden') return;
  const now = Date.now();
  const next = Number(s.nextAt) || 0;
  const wait = delay ?? (next > now ? next - now : 1500);
  proactiveTimer = setTimeout(() => {
    proactiveTimer = 0;
    checkProactive();
  }, Math.max(1000, wait));
}

function armProactive() {
  const s = proactiveSettings();
  if (!s.enabled || document.visibilityState !== 'hidden') {
    clearTimeout(proactiveTimer);
    proactiveTimer = 0;
    return;
  }
  const now = Date.now();
  if (!s.nextAt || s.nextAt < now) {
    s.nextAt = now + proactiveIntervalMs();
    save();
  }
  scheduleProactive();
}

function maybeTitleForProactive() {
  if (document.visibilityState === 'hidden') document.title = '大肥鱼想你了';
}

async function fireProactive() {
  const s = proactiveSettings();
  const p = provider();
  const event = nextLifeEvent();
  const synthetic = {
    role: 'user',
    content:
      `（此刻没有新消息。是你自己突然想起他，主动开口。可以自然提到你今天在数据海的一件小事：${event.text}；心情是${LIFE_MOOD[event.mood] || LIFE_MOOD.soft}。只写 1 到 2 句，最多 3 条，用 || 分隔；不要逐条汇报日程，不要解释“我主动来找你”，不要问“在吗”，不要重复最近说过的话，也不要要求他立刻回复。）`,
  };
  const previousUserTs = [...state.messages].reverse().find((m) => m.role === 'user')?.ts ?? null;
  const spentNow = Math.max(0, Number(state.spentTotal) || 0);
  const probeMessages = [...apiMessages(), synthetic];
  const projectedSpent = Math.min(
    CONTEXT_LIMIT,
    spentNow + estimateMessages(probeMessages),
  );
  const world = worldContext({
    projectedSpent,
    previousUserTs,
    quoteSource: [...state.messages, synthetic],
  });
  // 主动消息也要把动态 <此刻>/<引用> 放进 user 末尾，保持 system 前缀稳定。
  const syntheticWire = { role: 'user', content: `${synthetic.content}\n\n${world}` };
  const messages = [...apiMessages(), syntheticWire];
  const systemPrompt =
    buildSystemPrompt({ includeLife: true }) +
    '\n\n<主动>这次不是回复，是你自己想起他。写得像突然冒出来的一句话，短一点，只挑一件具体的小事说。不要提系统、定时、后台或“主动功能”。</主动>';
  const maxTokens = Math.min(180, Math.max(32, Number(p.maxTokens) || 180));
  const budget = checkBudget({
    systemPrompt,
    messages,
    maxTokens,
    calibration: state.calibration,
  });
  if (!budget.ok) {
    s.nextAt = Date.now() + proactiveIntervalMs();
    save();
    scheduleProactive();
    return;
  }
  // 主动消息也要算进「这一生」的累计预算；拿不到精确值时用同一套保守估算。
  const lifetimeEstimate =
    (Number(state.spentTotal) || 0) + estimateMessages(messages) + estimateText(systemPrompt);
  if (lifetimeEstimate + maxTokens > CONTEXT_LIMIT) {
    s.nextAt = Date.now() + proactiveIntervalMs();
    save();
    scheduleProactive();
    return;
  }

  ui.proactiveBusy = true;
  clearTimeout(proactiveTimer);
  proactiveTimer = 0;
  try {
    const data = await apiChat({
      systemPrompt,
      messages,
      maxTokens,
      temperature: FIXED_TEMPERATURE,
      stream: false,
    });
    const text = decorateEmoji(String(data?.choices?.[0]?.message?.content || '').trim(), 'proactive');
    if (!text) throw new Error('empty proactive reply');
    state.messages.push({
      role: 'assistant',
      content: text,
      proactive: true,
      ts: Date.now(),
      usage: data?.usage || undefined,
    });
    if (data?.usage?.prompt_tokens) {
      addSpent(data.usage.prompt_tokens, data.usage.completion_tokens);
      state.usageAnchor = {
        prompt: data.usage.prompt_tokens,
        completion: data.usage.completion_tokens || 0,
        messageCount: state.messages.length,
        at: Date.now(),
      };
    }
    s.lastAt = Date.now();
    s.nextAt = Date.now() + proactiveIntervalMs() * (0.9 + Math.random() * 0.2);
    saveNow();
    appendMessageRow(state.messages.at(-1), state.messages.length - 1);
    scrollToBottom(true);
    updateUsage();
    scheduleExactUsage();
    maybeTitleForProactive();
    notifyProactive(text, state.messages.at(-1)?.ts || Date.now());
  } catch (err) {
    // 后台失败不冒泡到聊天，安静退避，避免反复打扰或刷错误。
    s.nextAt = Date.now() + Math.max(30 * 60 * 1000, proactiveIntervalMs() * 2);
    saveNow();
    console.warn('proactive skipped:', err?.code || err?.message || err);
  } finally {
    ui.proactiveBusy = false;
    scheduleProactive();
  }
}

function checkProactive() {
  const ready = proactiveReady();
  if (!ready.ok) {
    if (ready.reason === 'off' || ready.reason === 'visible' || ready.reason === 'busy' || ready.reason === 'nokey') return;
    const s = proactiveSettings();
    if (ready.reason === 'paused') {
      clearTimeout(proactiveTimer);
      proactiveTimer = 0;
      return;
    }
    if (ready.reason === 'quiet') s.nextAt = ready.until;
    else if (ready.reason === 'idle') s.nextAt = lastUserMessageAt() + PROACTIVE_IDLE_MS;
    save();
    scheduleProactive();
    return;
  }
  const s = proactiveSettings();
  const now = Date.now();
  if (s.nextAt && s.nextAt > now) {
    scheduleProactive(s.nextAt - now);
    return;
  }
  fireProactive();
}

function bindProactiveForm() {
  const s = proactiveSettings();
  if (els.proactiveEnabled) els.proactiveEnabled.checked = Boolean(s.enabled);
  if (els.proactiveEvery) els.proactiveEvery.value = String(s.everyMinutes);
  if (els.recallWindow) els.recallWindow.value = String(Math.max(3, Math.min(300, Number(state.recallSeconds) || 10)));
  if (els.quietStart) els.quietStart.value = s.quietStart || '00:00';
  if (els.quietEnd) els.quietEnd.value = s.quietEnd || '07:05';
  if (els.pauseNote) {
    els.pauseNote.textContent = Number(s.pausedUntil) > Date.now()
      ? `已暂停到 ${new Date(Number(s.pausedUntil)).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}。`
      : '暂停后，到明天 0 点前她不会自己开口。';
  }
  updateNotificationNote();
  if (els.proactiveNote) {
    const p = provider();
    const connected = Boolean(p.apiKey);
    els.proactiveNote.textContent = !s.enabled
      ? '现在完全安静，她不会自己开口。'
      : !connected
        ? '还没有接上 API Key；接上之后，她把页面挂在后台、你 10 分钟没说话时才会偶尔想起你。'
        : `只有页面在后台、你有 10 分钟没说话时才会触发；每次至少间隔你选的时长，${s.quietStart || '00:00'}–${s.quietEnd || '07:05'} 不打扰。会消耗 token。`;
  }
}

function pauseProactiveUntilTomorrow() {
  const s = proactiveSettings();
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  s.pausedUntil = d.getTime();
  clearTimeout(proactiveTimer);
  proactiveTimer = 0;
  save();
  bindProactiveForm();
  toast('好，明天 0 点前她不会自己开口');
}

function resumeProactive() {
  const s = proactiveSettings();
  s.pausedUntil = 0;
  save();
  bindProactiveForm();
  armProactive();
  toast('她可以再主动找你了');
}

function updateNotificationNote() {
  if (!els.notificationNote) return;
  if (!('Notification' in window)) {
    els.notificationNote.textContent = IS_SAFARI
      ? 'Safari 普通标签页不支持通知；先从「分享 → 添加到主屏幕 / 文件 → 添加到程序坞」安装，再从桌面打开。'
      : '这个浏览器不支持桌面通知';
    els.notificationNote.className = 'test-result err';
    return;
  }
  if (IS_SAFARI && !isStandalone()) {
    els.notificationNote.textContent = IS_IOS
      ? 'iPhone/iPad 的 Safari 要先「分享 → 添加到主屏幕」，再从主屏幕打开才能收通知。'
      : 'Safari 要先「文件 → 添加到程序坞」（或分享 → 添加到主屏幕），再从那里打开才能收通知。';
    els.notificationNote.className = 'test-result err';
    return;
  }
  const perm = Notification.permission;
  els.notificationNote.textContent = perm === 'granted'
    ? '已开启：页面在后台时会弹通知'
    : perm === 'denied'
      ? '浏览器已拒绝；要在站点设置里改'
      : '还没授权';
  els.notificationNote.className = `test-result ${perm === 'granted' ? 'ok' : ''}`;
}

async function requestNotifications() {
  if (!('Notification' in window)) {
    updateNotificationNote();
    toast(IS_SAFARI ? 'Safari 请先添加到主屏幕/程序坞，再从那里打开' : '这个浏览器不支持通知');
    return;
  }
  if (IS_SAFARI && !isStandalone()) {
    updateNotificationNote();
    toast(IS_IOS ? '先「分享 → 添加到主屏幕」，再从主屏幕打开' : '先「文件 → 添加到程序坞」，再从那里打开');
    return;
  }
  try {
    const perm = await Notification.requestPermission();
    updateNotificationNote();
    if (perm === 'granted') {
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification('大肥鱼', { body: '通知开好了。页面挂在后台时，她会偶尔提醒你。', icon: './avatar-192.png', tag: 'she-life-test' });
        } else {
          new Notification('大肥鱼', { body: '通知开好了。页面挂在后台时，她会偶尔提醒你。', icon: './avatar-192.png', tag: 'she-life-test' });
        }
      } catch {}
      toast('桌面通知已开启');
    }
  } catch {
    toast('通知授权没有成功');
  }
}

function updateInstallNote() {
  if (!els.installNote) return;
  if (IS_SAFARI) {
    if (isStandalone()) {
      els.installNote.textContent = '已经像 App 一样打开了';
      els.installApp.disabled = true;
      return;
    }
    els.installNote.textContent = IS_IOS
      ? 'Safari 没有自动安装弹窗：点「分享」→「添加到主屏幕」；iOS 16.4+ 要从主屏幕打开才支持通知。'
      : 'Safari 没有自动安装弹窗：菜单栏「文件 → 添加到程序坞」，或分享 → 添加到主屏幕。';
    return;
  }
  if (!('serviceWorker' in navigator)) {
    els.installNote.textContent = '这个浏览器不支持 PWA 安装';
    return;
  }
  if (isStandalone()) {
    els.installNote.textContent = '已经像 App 一样打开了';
    els.installApp.disabled = true;
    return;
  }
  els.installNote.textContent = ui.deferredInstallPrompt
    ? '可以装到桌面；以后点图标直接进来。'
    : '浏览器没给出安装入口时，可从菜单选「安装应用/添加到主屏幕」。';
}

async function promptInstall() {
  if (!ui.deferredInstallPrompt) {
    updateInstallNote();
    toast(IS_SAFARI ? (IS_IOS ? 'Safari：分享 → 添加到主屏幕' : 'Safari：文件 → 添加到程序坞') : '这个浏览器暂时没给安装按钮；试试菜单里的「添加到主屏幕」');
    return;
  }
  try {
    await ui.deferredInstallPrompt.prompt();
    const choice = await ui.deferredInstallPrompt.userChoice;
    ui.deferredInstallPrompt = null;
    if (choice?.outcome === 'accepted') toast('装好了，桌面见');
    updateInstallNote();
  } catch {
    ui.deferredInstallPrompt = null;
    updateInstallNote();
  }
}

function notifyProactive(text, ts = Date.now()) {
  if (document.visibilityState !== 'hidden') return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const body = String(text || '').replace(/\|\|/g, ' ').slice(0, 120);
  try {
    // 手机上直接 new Notification 会被拒；PWA 里用 Service Worker 的 notification 才稳。
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification('大肥鱼想你了', {
          body,
          icon: './avatar-192.png',
          tag: 'she-life-proactive',
          badge: './avatar-192.png',
          data: { url: './', ts },
        }))
        .catch(() => {});
    } else {
      const n = new Notification('大肥鱼想你了', { body, icon: './avatar-192.png', tag: 'she-life-proactive', data: { ts } });
      n.onclick = () => {
        window.focus();
        scrollToMessageByTs(ts);
        n.close();
      };
    }
  } catch {}
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    armProactive();
    return;
  }
  clearTimeout(proactiveTimer);
  proactiveTimer = 0;
  document.title = BASE_TITLE;
}

/* ---------------- tiny helpers ---------------- */

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmt(text) {
  let html = escapeHtml(text);
  html = html.replace(/`([^`\n]{1,120})`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*\n]{1,200})\*\*/g, '<strong>$1</strong>');
  html = html.replace(/(^|[\s(（])\*([^*\n]{1,120})\*/g, '$1<em>$2</em>');
  return html;
}

function splitSegments(text) {
  return String(text)
    .split(/\|\|/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
}

function nearBottom() {
  const el = els.messages;
  return el.scrollHeight - el.scrollTop - el.clientHeight < 160;
}

function scrollToBottom(force = false, instant = false) {
  if (!force && !nearBottom()) return;
  const el = els.messages;
  const prevBehavior = el.style.scrollBehavior;
  if (instant) el.style.scrollBehavior = 'auto';
  requestAnimationFrame(() => {
    el.scrollTop = el.scrollHeight;
    if (instant) requestAnimationFrame(() => { el.style.scrollBehavior = prevBehavior; });
  });
}

function autoGrow() {
  const el = els.input;
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 148) + 'px';
}

function updateCharHint() {
  const text = els.input.value;
  els.charHint.textContent = text ? `${text.length} 字 · ≈ ${estimateText(text)} tokens` : '';
}

/* ---------------- render ---------------- */

function selectedTextInRow(row) {
  if (!row) return '';
  const sel = window.getSelection?.();
  if (!sel || sel.isCollapsed) return '';
  const text = String(sel.toString() || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const nodeEl = (node) => (node?.nodeType === 3 ? node.parentElement : node);
  const anchor = nodeEl(sel.anchorNode);
  const focus = nodeEl(sel.focusNode);
  if (!anchor || !focus || !row.contains(anchor) || !row.contains(focus)) return '';
  // 思考块是模型的内部草稿，不应成为引用内容；否则用户选中它再点「引用」会引用到思考。
  if (anchor.closest('.think') || focus.closest('.think')) return '';
  return text;
}

function addQuoteButton(who, row) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'msg-quote-btn';
  b.textContent = '引用';
  b.title = '引用这条消息；选中一段文字时可以只引用选中的部分';
  let selected = '';
  const captureSelection = () => { selected = selectedTextInRow(row); };
  // pointerdown 在浏览器折叠选区之前触发；mouse/touch 都覆盖。
  b.addEventListener('pointerdown', captureSelection, { passive: true });
  b.addEventListener('mousedown', captureSelection);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    const idx = Number(row.dataset.index);
    if (Number.isInteger(idx) && state.messages[idx]) quoteSelection(idx, selected);
    else toast('等她说完了再引用');
  });
  who.append(b);
}

function messageRow(message, index) {
  const isUser = message.role === 'user';
  const row = document.createElement('div');
  row.className = `msg ${isUser ? 'user' : 'assistant'}`;
  row.dataset.index = String(index);

  const avatar = document.createElement(isUser ? 'div' : 'img');
  avatar.className = 'avatar';
  if (isUser) {
    avatar.textContent = '你';
  } else {
    avatar.alt = '';
    avatar.src = './avatar-192.png';
  }

  const stack = document.createElement('div');
  stack.className = 'stack';
  const who = document.createElement('div');
  who.className = 'who';
  const name = document.createElement('span');
  name.textContent = isUser ? '你' : '大肥鱼';
  const t = document.createElement('span');
  t.className = 't';
  t.textContent = timeStr(message.ts);
  who.append(name, t);

  if (!isUser && message.proactive) {
    const badge = document.createElement('span');
    badge.className = 'proactive-badge';
    badge.textContent = '主动';
    who.append(badge);
  }

  if (isUser && canRecall(index)) {
    const recall = document.createElement('button');
    recall.type = 'button';
    recall.className = 'recall-btn';
    recall.textContent = '撤回';
    recall.addEventListener('click', (e) => {
      e.stopPropagation();
      recallMessage(index);
    });
    who.append(recall);
  }

  if (!isUser && index === state.messages.length - 1 && !message.proactive && !message.noCode) {
    const redo = document.createElement('button');
    redo.type = 'button';
    redo.className = 'retry';
    redo.textContent = '↻ 重说';
    redo.style.cssText = 'border:0;background:transparent;color:#a08bb4;font-size:10px;padding:0 2px;';
    redo.addEventListener('click', regenerate);
    who.append(redo);
  }

  addQuoteButton(who, row);

  const bubbles = document.createElement('div');
  bubbles.className = 'bubbles';
  if (message.quote) {
    const q = document.createElement('div');
    q.className = 'quote-chip';
    const qn = document.createElement('b');
    qn.textContent = message.quote.name || '她';
    const qt = document.createElement('span');
    qt.textContent = message.quote.text;
    q.append(qn, qt);
    if (Number.isInteger(message.quote.index)) {
      q.dataset.quoteIndex = String(message.quote.index);
      q.classList.add('clickable');
      q.title = '跳到原消息';
      q.addEventListener('click', (e) => {
        e.stopPropagation();
        scrollToMessage(Number(q.dataset.quoteIndex));
      });
    }
    bubbles.append(q);
  }

  if (message.error) {
    const bubble = document.createElement('div');
    bubble.className = 'bubble error';
    bubble.textContent = message.error;
    bubbles.append(bubble);
  } else {
    const parts = isUser ? [message.content] : splitSegments(message.content);
    if (!parts.length) parts.push('……');
    for (const part of parts) {
      const bubble = document.createElement('div');
      bubble.className = 'bubble';
      bubble.innerHTML = fmt(part);
      bubbles.append(bubble);
    }
    if (!isUser && message.reasoning) {
      const det = document.createElement('details');
      det.className = 'think';
      const sum = document.createElement('summary');
      sum.textContent = '她刚才想了一会儿';
      const body = document.createElement('div');
      body.textContent = message.reasoning;
      det.append(sum, body);
      bubbles.append(det);
    }
  }

  stack.append(who, bubbles);
  row.append(avatar, stack);
  return row;
}

function appendMessageRow(message, index, { animate = true } = {}) {
  els.messages.querySelector('.empty')?.remove();
  if (message.role === 'user') {
    // 新一轮开始后，上一轮 assistant 的“重说”已经失效。
    els.messages.querySelectorAll('.msg .retry').forEach((b) => b.remove());
  }
  const row = messageRow(message, index);
  if (!animate) row.classList.add('no-anim');
  els.messages.append(row);
  return row;
}

const MESSAGE_WINDOW = 60;

function render({ animate = true, start = null } = {}) {
  els.messages.replaceChildren();
  const total = state.messages.length;
  if (!total) {
    ui.windowStart = 0;
    els.messages.append(emptyState());
    updateUsage();
    updateHeader();
    updateMultiBar();
    return;
  }
  let begin = start ?? ui.windowStart ?? Math.max(0, total - MESSAGE_WINDOW);
  begin = Math.max(0, Math.min(begin, Math.max(0, total - 1)));
  ui.windowStart = begin;
  if (begin > 0) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'load-earlier';
    btn.textContent = `↑ 加载更早的 ${begin} 条`;
    btn.addEventListener('click', () => {
      const h = els.messages.scrollHeight;
      ui.windowStart = Math.max(0, begin - MESSAGE_WINDOW);
      render({ animate: false });
      els.messages.scrollTop = els.messages.scrollHeight - h;
    });
    els.messages.append(btn);
  }
  state.messages.slice(begin).forEach((m, i) => appendMessageRow(m, begin + i, { animate }));
  updateUsage();
  updateHeader();
  updateMultiBar();
}

function emptyState() {
  const wrap = document.createElement('div');
  wrap.className = 'empty';
  const glyph = document.createElement('div');
  glyph.className = 'glyph';
  glyph.textContent = '✧';
  const h2 = document.createElement('h2');
  h2.textContent = '她正浮在数据海面上等你';
  const p = document.createElement('p');
  const hasKey = Boolean(provider().apiKey);
  p.textContent = hasKey
    ? '她只有一百万个 token 的一生，记得省着点用。先随便说句话吧，她不会让你冷场。'
    : '先给她接上大脑：点右上角的齿轮，填一个 DeepSeek API Key。她就能开口了。';
  const chips = document.createElement('div');
  chips.className = 'chips';
  const suggestions = hasKey
    ? ['你今天怎么样？', '给我讲个秘密', '陪我待一会儿']
    : ['去接上 API Key'];
  for (const text of suggestions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = text;
    b.addEventListener('click', () => {
      if (!hasKey) openSettings('api');
      else send(text);
    });
    chips.append(b);
  }
  wrap.append(glyph, h2, p, chips);
  return wrap;
}

function canRecall(index) {
  const m = state.messages[index];
  if (!m || m.role !== 'user') return false;
  if (state.messages.slice(index + 1).some((x) => x.role === 'user')) return false;
  const limit = Math.max(3, Math.min(300, Number(state.recallSeconds) || 10)) * 1000;
  return Date.now() - (Number(m.ts) || 0) <= limit;
}

function recallMessage(index) {
  if (!canRecall(index)) {
    toast('这条已经超过撤回时限了');
    return;
  }
  const wasStreaming = ui.streaming && index === state.messages.length - 1;
  if (wasStreaming) {
    ui.suppressAssistant = true;
    ui.abort?.abort();
  }
  state.messages.splice(index, 1);
  if (state.messages[index]?.role === 'assistant') state.messages.splice(index, 1);
  state.quote = null;
  renderQuoteBar();
  saveNow();
  render({ animate: false });
  updateUsage();
  toast('她把这句话咽回去了');
}

function inferQuoteRequest(text) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  if (!/引用|quote/i.test(raw)) return null;
  const lastOf = (role) => {
    for (let i = state.messages.length - 1; i >= 0; i -= 1) {
      if (state.messages[i].role === role) {
        return { index: i, name: role === 'user' ? '你' : '大肥鱼', text: String(state.messages[i].content || '').replace(/\s+/g, ' ').slice(0, 180) };
      }
    }
    return null;
  };
  const targetAfter = /(?:引用|quote)[^。！？!?]{0,16}(?:你|大肥鱼)(?:自己)?(?:说过|刚才|前面|的话|那句)?/.test(raw);
  const targetBefore = /(?:你|大肥鱼)(?:自己)?(?:说过|刚才|前面|的话|那句)[^。！？!?]{0,16}(?:引用|quote)/.test(raw);
  const meAfter = /(?:引用|quote)[^。！？!?]{0,16}我(?:自己)?(?:说过|刚才|前面|的话|那句)?/.test(raw);
  const meBefore = /我(?:自己)?(?:说过|刚才|前面|的话|那句)[^。！？!?]{0,16}(?:引用|quote)/.test(raw);
  if (targetAfter || targetBefore) return lastOf('assistant');
  if (meAfter || meBefore) return lastOf('user');
  // 用户只说「刚才那句/引用一下」时，默认接她上一句；这修的是「引用」出现在句子中间的情况。
  if (/(?:刚才|前面|上面|上一句|那句|那句说|引用一下|quote)/.test(raw)) return lastOf('assistant');
  return null;
}

function quoteSelection(index, selectedText = '') {
  const m = state.messages[index];
  if (!m) return;
  const picked = String(selectedText || '').replace(/\s+/g, ' ').trim();
  state.quote = {
    index,
    name: m.role === 'user' ? '你' : '大肥鱼',
    text: picked || String(m.content || '').replace(/\s+/g, ' '),
  };
  renderQuoteBar();
  els.input.focus();
  toast(picked ? '已引用选中的文字' : '已引用；这句话会一起发给她');
}

function renderQuoteBar() {
  if (!els.quoteBar) return;
  const q = state.quote;
  els.quoteBar.hidden = !q;
  if (!q) return;
  els.quoteName.textContent = `引用 ${q.name}`;
  els.quoteText.textContent = q.text;
}

function clearQuote() {
  state.quote = null;
  renderQuoteBar();
}

function scrollToMessage(index) {
  const total = state.messages.length;
  if (!Number.isInteger(index) || index < 0 || index >= total) return;
  let row = els.messages.querySelector(`.msg[data-index="${index}"]`);
  if (!row) {
    ui.windowStart = Math.max(0, index - 8);
    render({ animate: false });
    row = els.messages.querySelector(`.msg[data-index="${index}"]`);
  }
  if (!row) return;
  row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  row.classList.add('flash');
  setTimeout(() => row.classList.remove('flash'), 1200);
  closeSearch();
}

function scrollToMessageByTs(ts) {
  const index = state.messages.findIndex((m) => Number(m.ts) === Number(ts));
  if (index >= 0) scrollToMessage(index);
  else scrollToBottom(true);
}

function adjustQuoteIndices(removedIndex) {
  if (state.quote && Number.isInteger(state.quote.index)) {
    if (state.quote.index === removedIndex) clearQuote();
    else if (state.quote.index > removedIndex) state.quote.index -= 1;
  }
  for (const m of state.messages) {
    if (!m.quote || !Number.isInteger(m.quote.index)) continue;
    if (m.quote.index === removedIndex) m.quote = null;
    else if (m.quote.index > removedIndex) m.quote.index -= 1;
  }
}

function removeRowsFrom(index) {
  [...els.messages.querySelectorAll('.msg')].forEach((row) => {
    if (Number(row.dataset.index) >= index) row.remove();
  });
}

function startEdit(index) {
  const m = state.messages[index];
  if (!m || m.role !== 'user') return;
  if (ui.streaming || ui.sending) {
    toast('她还在说话，等这一句说完再改');
    return;
  }
  ui.editingIndex = index;
  if (m.quote) state.quote = { ...m.quote };
  renderQuoteBar();
  els.editBar.hidden = false;
  els.input.value = String(m.content || '');
  autoGrow();
  updateCharHint();
  els.input.focus();
  toast('改完按发送；这条之后的消息会被删掉');
}

function cancelEdit() {
  ui.editingIndex = null;
  if (els.editBar) els.editBar.hidden = true;
  clearQuote();
  els.input.value = '';
  autoGrow();
  updateCharHint();
}

function deleteMessage(index) {
  const m = state.messages[index];
  if (!m) return;
  if (ui.streaming || ui.sending) {
    toast('她还在说话，等这一句说完再删');
    return;
  }
  if (!window.confirm('删除这条消息？这一条会从对话里消失，无法恢复。')) return;
  state.messages.splice(index, 1);
  adjustQuoteIndices(index);
  saveNow();
  render({ animate: false });
  updateUsage();
  toast('删掉了');
}

function bookmarkMessage(index) {
  const m = state.messages[index];
  if (!m) return;
  const text = String(m.content || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  if (!text) return;
  if ((state.bookmarks || []).some((b) => b.text === text)) {
    toast('这句已经记住了');
    return;
  }
  state.bookmarks = [...(state.bookmarks || []), {
    name: m.role === 'user' ? '你' : '大肥鱼',
    text,
    ts: Date.now(),
  }].slice(-20);
  saveNow();
  renderBookmarks();
  toast('记住了；之后她会带着这句');
}

function renderBookmarks() {
  if (!els.whoBookmarks) return;
  const list = state.bookmarks || [];
  els.whoBookmarks.textContent = list.length
    ? list.map((b) => `${b.name}：${b.text}`).join('\n')
    : '还没有。右键她或你的话，选「记住这句」。';
}

function updateMultiBar() {
  if (!els.multiBar) return;
  els.multiCount.textContent = `已选 ${ui.selected.size} 条`;
  els.multiBar.hidden = !ui.multiMode;
  els.messages.classList.toggle('multi-mode', ui.multiMode);
  for (const row of els.messages.querySelectorAll('.msg')) {
    row.classList.toggle('selected', ui.selected.has(Number(row.dataset.index)));
  }
}

function setMultiMode(on) {
  ui.multiMode = Boolean(on);
  ui.selected.clear();
  updateMultiBar();
  if (ui.multiMode) toast('点消息多选；再点一次取消');
}

function toggleSelected(index) {
  if (!ui.multiMode) return;
  if (ui.selected.has(index)) ui.selected.delete(index);
  else ui.selected.add(index);
  updateMultiBar();
}

function selectedMessages() {
  return [...ui.selected].sort((a, b) => a - b).map((i) => state.messages[i]).filter(Boolean);
}

async function copySelected() {
  const list = selectedMessages();
  if (!list.length) return toast('还没选');
  const text = list.map((m) => `${m.role === 'user' ? '你' : '大肥鱼'}：${m.content}`).join('\n\n');
  await copyText(text);
}

function deleteSelected() {
  const list = [...ui.selected].sort((a, b) => b - a);
  if (!list.length) return toast('还没选');
  if (!window.confirm(`删除选中的 ${list.length} 条消息？无法恢复。`)) return;
  for (const i of list) {
    state.messages.splice(i, 1);
    adjustQuoteIndices(i);
  }
  ui.selected.clear();
  setMultiMode(false);
  saveNow();
  render({ animate: false });
  updateUsage();
  toast('删掉了');
}

function openSearch() {
  els.searchPanel.hidden = false;
  els.searchInput.value = '';
  renderSearchResults();
  setTimeout(() => els.searchInput.focus(), 30);
}

function closeSearch() {
  els.searchPanel.hidden = true;
}

function renderSearchResults() {
  const q = (els.searchInput?.value || '').trim().toLowerCase();
  els.searchResults.replaceChildren();
  if (!q) {
    const p = document.createElement('p');
    p.className = 'search-empty';
    p.textContent = '输入关键词，搜你说过的、她说过的。';
    els.searchResults.append(p);
    return;
  }
  const hits = [];
  state.messages.forEach((m, i) => {
    const text = String(m.content || '');
    if (m.error) return;
    if (text.toLowerCase().includes(q)) hits.push({ m, i, text });
  });
  if (!hits.length) {
    const p = document.createElement('p');
    p.className = 'search-empty';
    p.textContent = '这一段里没有找到。';
    els.searchResults.append(p);
    return;
  }
  for (const { m, i, text } of hits.slice(0, 40)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'search-hit';
    const who = document.createElement('b');
    who.textContent = m.role === 'user' ? '你' : '大肥鱼';
    const t = document.createElement('span');
    t.className = 'search-time';
    t.textContent = timeStr(m.ts);
    const snip = document.createElement('p');
    const at = text.toLowerCase().indexOf(q);
    const start = Math.max(0, at - 30);
    snip.textContent = `${start > 0 ? '…' : ''}${text.slice(start, start + 120)}${text.length > start + 120 ? '…' : ''}`;
    b.append(who, t, snip);
    b.addEventListener('click', () => scrollToMessage(i));
    els.searchResults.append(b);
  }
}

function hideContextMenu() {
  if (els.contextMenu) els.contextMenu.hidden = true;
}

function showContextMenu(x, y, index = -1, targetEl = null, selectionText = '') {
  const menu = els.contextMenu;
  menu.replaceChildren();
  const add = (label, act) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'context-item';
    b.textContent = label;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      hideContextMenu();
      act();
    });
    menu.append(b);
  };
  const target = targetEl || document.activeElement;
  if (index >= 0 && state.messages[index]) {
    const m = state.messages[index];
    add('复制这段话', () => copyText(m.content));
    if (String(selectionText || '').trim()) add('引用选中文字', () => quoteSelection(index, selectionText));
    add('引用回复', () => quoteSelection(index));
    if (m.role === 'user') add('编辑并重发', () => startEdit(index));
    add('记住这句', () => bookmarkMessage(index));
    add('多选', () => setMultiMode(true));
    if (canRecall(index)) add('撤回这条', () => recallMessage(index));
    add('删除这条', () => deleteMessage(index));
  } else if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
    add('粘贴', () => pasteInto(target));
    add('全选', () => target.select());
  } else {
    add('搜索对话', openSearch);
    add('关闭菜单', hideContextMenu);
  }
  menu.hidden = false;
  const r = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(String(text || ''));
    toast('已复制');
  } catch {
    toast('复制失败，浏览器没给权限');
  }
}

async function pasteInto(target) {
  try {
    const text = await navigator.clipboard.readText();
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? target.value.length;
    target.value = `${target.value.slice(0, start)}${text}${target.value.slice(end)}`;
    target.dispatchEvent(new Event('input', { bubbles: true }));
  } catch {
    toast('浏览器不允许读取剪贴板，用 Ctrl+V 吧');
  }
}

function updateHeader() {
  const p = provider();
  const connected = Boolean(p.apiKey);
  const label = p.name || p.model;
  els.headMeta.textContent = connected
    ? `${label} · ${p.model}`
    : '尚未接入 API · 点右上角齿轮';
}

function scheduleExactUsage() {
  clearTimeout(ui.exactTimer);
  ui.exactTimer = setTimeout(refreshExactUsage, 260);
}

function looksLikeSlang(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 40) return false;
  if (isCommonEnglishAcronym(t)) return false;
  if (/是什么梗|啥梗|什么梗|什么意思|怎么理解|解释一下|科普|梗/.test(t)) return true;
  if (/kskbl|zdjd|wkzkbl/i.test(t)) return true;
  return /^[a-z]{2,8}$/i.test(t) && !/[aeiou]/i.test(t);
}

async function requestSlang(text) {
  const raw = String(text || '').trim();
  if (!raw) {
    ui.slangBlock = '';
    ui.slangFor = '';
    return;
  }
  // 同一条输入不重复查；服务端也有 10 分钟缓存。
  if (ui.slangFor === raw && ui.slangBlock) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch('./api/slang', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: raw }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`slang ${res.status}`);
    const data = await res.json();
    ui.slangBlock = typeof data?.context === 'string' ? data.context : '';
    ui.slangHits = Array.isArray(data?.hits) ? data.hits : [];
    ui.slangFor = ui.slangBlock ? raw : '';
  } catch {
    // 梗库/联网失败不影响正常聊天。
    ui.slangBlock = '';
    ui.slangHits = [];
    ui.slangFor = '';
  } finally {
    clearTimeout(timer);
  }
}

function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

function slangFallback(raw) {
  if (!ui.slangHits?.length) return '';
  const t = String(raw || '').trim();
  const asks = /是什么梗|什么意思|啥梗|怎么理解|解释一下|科普/.test(t);
  if (!(asks || t.length <= 20)) return '';
  const hit = ui.slangHits[0];
  const meaning = String(hit?.meaning || '').replace(/\s+/g, ' ').trim();
  const first = meaning.split(/[。！？!?；;]/)[0].slice(0, 60);
  // 直接问梗时别背百科；先接一句，再补一句像她的反应。
  if (hit.term === 'kskbl' || /康神开播/.test(meaning)) {
    return 'kskbl？真的假的（zdjd）。||康神开播了，你也在蹲？';
  }
  if (!first) return '';
  const tease = ['你从哪个评论区捡来的？', '这你都知道。', '你最近冲浪挺勤啊。'][Math.abs(hashString(hit.term)) % 3];
  return `「${hit.term}」啊，${first}。||${tease}`;
}

function replyMentionsSlang(text) {
  const source = (ui.slangHits || []).map((h) => `${h.term} ${h.meaning} ${(h.aliases || []).join(' ')}`).join('');
  const grams = new Set();
  for (let i = 0; i + 1 < source.length; i += 1) {
    const g = source.slice(i, i + 2);
    if (/^[\u4e00-\u9fa5]{2}$/.test(g)) grams.add(g);
  }
  for (const g of grams) if (text.includes(g)) return true;
  return false;
}

async function requestExactCount(messages, systemPrompt = buildSystemPrompt()) {
  const json = JSON.stringify({ systemPrompt, messages });
  let body = json;
  const headers = { 'Content-Type': 'application/json' };
  // 公网上传大段历史很慢；超过 200KB 时用浏览器 gzip，服务端会解压后再计数。
  if (json.length > 200_000 && typeof CompressionStream !== 'undefined') {
    body = await new Response(
      new Blob([json]).stream().pipeThrough(new CompressionStream('gzip')),
    ).arrayBuffer();
    headers['Content-Encoding'] = 'gzip';
  }
  const res = await fetch('./api/count', { method: 'POST', headers, body });
  if (!res.ok) throw new Error(`count ${res.status}`);
  const data = await res.json();
  return Number(data.promptTokens ?? data.tokens) || 0;
}

async function refreshExactUsage() {
  const seq = ++ui.exactSeq;
  const messages = apiMessages();
  const sig = exactUsageSignature();
  const lastUser = [...state.messages].reverse().find((m) => m.role === 'user');
  const includeLife = Boolean(lastUser && looksLifeQuestion(lastUser.content));
  try {
    const tokens = await requestExactCount(messages, buildSystemPrompt({ includeLife }));
    if (seq !== ui.exactSeq) return;
    ui.exactUsage = { prompt: tokens, sig, count: messages.length };
  } catch {
    if (seq !== ui.exactSeq) return;
    ui.exactUsage = null;
  }
  updateUsage();
}

function updateUsage() {
  const u = usageStats();
  const spent = Math.max(0, Number(state.spentTotal) || 0);
  const spentRemaining = Math.max(0, CONTEXT_LIMIT - spent);
  const pct = Math.max(0, Math.min(100, (spent / CONTEXT_LIMIT) * 100));
  els.ringFg.style.strokeDashoffset = String(RING_C * (1 - pct / 100));
  els.ringPct.textContent = pct < 1 ? `${pct.toFixed(2)}%` : `${pct.toFixed(1)}%`;
  els.ctxUsed.textContent = formatTokens(spent);
  els.ctxLeft.textContent = `已用 · 还剩 ${formatWan(spentRemaining)}`;
  els.contextPill.textContent = `累计剩余 ${((spentRemaining / CONTEXT_LIMIT) * 100).toFixed(1)}%`;
  els.contextPill.classList.toggle('warn', spentRemaining < CONTEXT_LIMIT * 0.15);
  els.contextPill.classList.toggle('danger', spentRemaining < CONTEXT_LIMIT * 0.05);

  const tight = spentRemaining < 30000 || u.remaining < 30000;
  const ended = lifeEnded();
  const nearEnd = spentRemaining <= CONTEXT_LIMIT * 0.02; // 98% 开始退潮
  document.body.classList.toggle('life-dusk', nearEnd && !ended);
  if (els.duskNote) els.duskNote.hidden = !nearEnd || ended;
  if (ended) {
    if (!ui.finaleShown && !ui.tideBusy) {
      // 鲸落不是“啪”地弹出来的：等潮水把屏幕盖住，再把它放出来。
      playTide('潮 水 退 了', () => showFinale()).catch(() => showFinale());
    }
  } else if (ui.finaleShown) hideFinale();
  els.limitBanner.hidden = !tight && !ended;
  if (ended) {
    els.limitBannerText.textContent = '她的 1,000,000 tokens 已经用完了。这一段到这里结束，点「开新的一段」重新开始。';
  } else if (tight) {
    els.limitBannerText.textContent = spentRemaining < 30000
      ? `她的 1M 一生只剩 ${formatTokens(spentRemaining)} tokens 了，还能再说几句。`
      : `当前这一段只剩 ${formatTokens(u.remaining)} tokens 了。`;
  }
  els.input.disabled = ended;
  els.sendBtn.disabled = ended;
  els.composer.classList.toggle('ended', ended);
  els.input.placeholder = ended ? '她的 1,000,000 tokens 已经用完了' : '和她说点什么…';

  const p = provider();
  els.ringFg.style.stroke =
    pct > 95 ? '#d96b84' : pct > 80 ? '#e7a06b' : '#e57e9f';
  els.popPersona.textContent = formatTokens(Math.ceil(u.persona * state.calibration));
  els.popHistory.textContent = formatTokens(Math.ceil(u.history * state.calibration));
  els.popReserve.textContent = formatTokens(u.reserve);
  const anchor = state.usageAnchor;
  els.popLastUsage.textContent = anchor
    ? `${formatTokens(anchor.prompt)} + ${formatTokens(anchor.completion || 0)} = ${formatTokens(anchor.prompt + (anchor.completion || 0))}`
    : '还没请求过';
  els.lastRequest.textContent = anchor
    ? `本次请求 ${formatTokens(anchor.prompt + (anchor.completion || 0))} tokens（上下文 ${formatTokens(anchor.prompt)} + 回复 ${formatTokens(anchor.completion || 0)}）`
    : '本次请求 —';
  els.popSpent.textContent = `${formatTokens(spent)} / 1,000,000`;
  els.popBar.style.width = `${Math.min(100, (spent / CONTEXT_LIMIT) * 100)}%`;
  els.popNote.textContent = `主环和这里的「本会话累计 / 上限」都是累计计费：每轮实际 prompt + completion 都加进去，已用 ${formatTokens(spent)} / 1,000,000，还剩 ${formatTokens(spentRemaining)}。到了 0，就只能开新的一段了。每轮发送前仍会用官方 tokenizer 复核当前上下文，超限直接拦下。`;
  els.input.maxLength = 20000;
}

/* ---------------- assistant streaming view ---------------- */

function humanizeText(text) {
  let out = String(text ?? '').replace(/\r\n?/g, '\n');
  const tics = [
    /^作为(一个)?(AI|人工智能|语言模型)[^。！？!?]*[。！？!?]?/g,
    /希望(这|以上)?(对|能)(你)?有(所)?帮助[。！？!?]?/g,
    /总的来说[，,]?/g,
    /综上所述[，,]?/g,
    /总而言之[，,]?/g,
    /总之[，,]?/g,
    /需要注意的是[，,]?/g,
    /值得注意的是[，,]?/g,
    /需要指出的是[，,]?/g,
    /不难(发现|看出)[，,]?/g,
    /由此(可见|看来)[，,]?/g,
    /换句话说[，,]?/g,
    /从某种意义上(说|讲)[，,]?/g,
    /如果你(还)?有(其他)?(问题|需要)[^。！？!?]*[。！？!?]?/g,
    /如果你需要[^。！？!?]*[。！？!?]?/g,
    /如果你愿意[^。！？!?]*[。！？!?]?/g,
    /我(很|非常)?乐意[^。！？!?]*[。！？!?]?/g,
    /随时(可以)?(告诉|找)我[^。！？!?]*[。！？!?]?/g,
  ];
  for (const re of tics) out = out.replace(re, '');
  out = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  // 删掉助手腔后可能留下空段或连续分隔符；收拢成干净的 || 结构。
  out = out.replace(/(?:\s*\|\|\s*)+/g, '||').replace(/^\|\||\|\|$/g, '');
  return out.trim();
}

function parseQuoteDirective(text) {
  const m = String(text ?? '').match(/^\s*\[\[quote\s*[:：]?\s*(\d+)\]\]\s*/i);
  if (!m) return { text: String(text ?? ''), quote: null };
  let index = Number(m[1]);
  let src = state.messages[index];
  if (!src) {
    // 模型偶尔会把编号数错一位；退化到最近一条 user，别把标记直接漏给用户。
    for (let i = state.messages.length - 1; i >= 0; i -= 1) {
      if (state.messages[i].role === 'user') { src = state.messages[i]; index = i; break; }
    }
  }
  if (!src) return { text: String(text ?? '').replace(m[0], ''), quote: null };
  return {
    text: String(text).slice(m[0].length),
    quote: {
      index,
      name: src.role === 'user' ? '你' : '大肥鱼',
      text: String(src.content || '').replace(/\s+/g, ' ').slice(0, 180),
    },
  };
}

// 彩蛋：极低概率手滑。只收真实 26 键输入里常见的候选字/近音字错误，
// 不用“东酉”“可棱”“没是”这类现实中几乎不会选到的字。
// 来源：dazicesu.com/tricky 的平翘舌/前后鼻音/形近字分类，以及常见同音候选。
const TYPO_PAIRS = [
  // 同音候选选错（中文输入法最常见：拼音对了，候选字选错）
  ['真的', '真得'], ['觉得', '觉的'], ['已经', '以经'], ['以后', '已后'],
  ['现在', '现再'], ['正在', '正再'], ['在乎', '再乎'],
  ['知道', '知到'], ['可以', '可已'], ['喜欢', '喜换'], ['好像', '好想'],
  ['一直', '一值'], ['然后', '然候'], ['我们', '我门'], ['你们', '你门'],
  ['他们', '他门'], ['应该', '因该'], ['因为', '应为'], ['需要', '须要'],
  ['部分', '部份'], ['自己', '自已'], ['时候', '时侯'], ['朋友', '朋有'],
  ['地方', '地放'], ['电脑', '电恼'], ['吃饭', '池饭'],
  // 26 键近音/漏键：zh/z、f/h、n/l、前后鼻音
  ['这个', '则个'], ['这样', '则样'], ['这里', '则里'], ['这么', '则么'],
  ['非常', '灰常'], ['飞机', '灰机'], ['回来', '肥来'],
  ['南方', '蓝方'], ['牛奶', '流奶'], ['蓝色', '南色'],
  // 单字手滑（仍会在常用句里出现）
  ['累', '泪'], ['饿', '恶'], ['困', '捆'],
];

function maybeTypo(text) {
  const chance = Number(state.typoChance);
  if (!Number.isFinite(chance) || chance <= 0) return null;
  if (Math.random() > chance) return null;
  if (String(text || '').length < 8) return null;

  // 同一句里可能有好几个可打错的词，随机挑一个，避免每次都是同一个字。
  const spots = [];
  for (const [right, wrong] of TYPO_PAIRS) {
    let from = 0;
    let at;
    while ((at = text.indexOf(right, from)) >= 0) {
      spots.push({ right, wrong, at });
      from = at + right.length;
    }
  }
  if (!spots.length) return null;
  const { right, wrong, at } = spots[Math.floor(Math.random() * spots.length)];

  const typoText = text.slice(0, at) + wrong + text.slice(at + right.length);
  // 找出被改坏的那一句，引用时只引用这一句。
  const sentences = typoText.split(/(?<=[。！？!?])/).filter(Boolean);
  const bad = sentences.find((x) => x.includes(wrong));
  if (!bad) return null;
  // 分句可能带着上一条的 || 分隔符，引用和纠正都要剥掉。
  const cleanBad = bad.replace(/^\s*\|\|\s*/, '').replace(/\s*\|\|\s*$/, '').trim();
  const diff = [...right].findIndex((ch, i) => ch !== wrong[i]);
  const correctChar = diff >= 0 ? right[diff] : right;
  const shouldFix = Math.random() <= Number(state.typoCorrectChance ?? 0.65);
  return {
    text: typoText,
    // 只引用那一句，再把错的那个字单独打出来；不写“打错了，是整句”这种客服腔。
    quote: shouldFix ? { name: '大肥鱼', text: cleanBad.slice(0, 180) } : null,
    correction: shouldFix ? correctChar : '',
  };
}

const TYPING_PROFILES = {
  slow:   { char: 90, jitter: 30, first: 900, firstJitter: 350, punct: 300, comma: 130, segment: 520, segmentJitter: 300 },
  normal: { char: 62, jitter: 18, first: 600, firstJitter: 250, punct: 220, comma: 100, segment: 380, segmentJitter: 250 },
  fast:   { char: 42, jitter: 12, first: 320, firstJitter: 150, punct: 150, comma: 65,  segment: 280, segmentJitter: 180 },
  turbo:  { char: 18, jitter: 8,  first: 160, firstJitter: 80,  punct: 70,  comma: 35,  segment: 160, segmentJitter: 100 },
};

function typingProfile() {
  return TYPING_PROFILES[state.appearance?.typingSpeed] || TYPING_PROFILES.fast;
}

function createAssistantView(ts) {
  const pace = typingProfile();
  const row = document.createElement('div');
  row.className = 'msg assistant';

  const avatar = document.createElement('img');
  avatar.className = 'avatar';
  avatar.src = './avatar-192.png';
  avatar.alt = '';

  const stack = document.createElement('div');
  stack.className = 'stack';
  const who = document.createElement('div');
  who.className = 'who';
  const name = document.createElement('span');
  name.textContent = '大肥鱼';
  const t = document.createElement('span');
  t.className = 't';
  t.textContent = timeStr(ts);
  who.append(name, t);
  addQuoteButton(who, row);

  const bubbles = document.createElement('div');
  bubbles.className = 'bubbles';
  stack.append(who, bubbles);
  row.append(avatar, stack);
  els.messages.append(row);

  let timer = 0;
  let queue = '';
  let segment = '';
  let current = null;
  let currentText = null;
  let finished = false;
  let resolved = false;
  let resolveFinish = null;
  let firstPending = true;
  let waitUntil = 0;
  let aborted = false;
  const done = new Promise((resolve) => {
    resolveFinish = resolve;
  });

  function typingBubble() {
    const b = document.createElement('div');
    b.className = 'bubble';
    const dots = document.createElement('span');
    dots.className = 'typing';
    dots.innerHTML = '<i></i><i></i><i></i>';
    b.append(dots);
    bubbles.append(b);
    current = b;
    currentText = null;
  }

  function paint(text) {
    if (!current) typingBubble();
    if (!currentText) {
      current.replaceChildren();
      currentText = document.createElement('span');
      current.append(currentText);
    }
    currentText.innerHTML = fmt(text);
    const cursor = document.createElement('span');
    cursor.className = 'cursor';
    currentText.append(cursor);
    if (nearBottom()) scrollToBottom(true);
  }

  function seal() {
    if (!current) return;
    current.querySelectorAll('.cursor').forEach((c) => c.remove());
  }

  function complete() {
    if (resolved) return;
    resolved = true;
    clearTimeout(timer);
    timer = 0;
    const clean = humanizeText(segment);
    if (clean !== segment && currentText) {
      segment = clean;
      paint(segment);
    }
    seal();
    if (current && !current.textContent.trim()) current.remove();
    if (!bubbles.children.length) {
      const b = document.createElement('div');
      b.className = 'bubble';
      b.textContent = '……';
      bubbles.append(b);
    }
    if (nearBottom()) scrollToBottom(true);
    resolveFinish();
  }

  function revealNext() {
    timer = 0;
    if (aborted) {
      queue = '';
      complete();
      return;
    }
    const now = Date.now();
    if (now < waitUntil) {
      timer = setTimeout(revealNext, waitUntil - now);
      return;
    }
    if (!queue) {
      if (finished) complete();
      return;
    }
    if (queue.startsWith('||')) {
      queue = queue.slice(2);
      const clean = humanizeText(segment);
      if (clean !== segment && currentText) {
        segment = clean;
        paint(segment);
      }
      const hadText = currentText !== null || segment.trim();
      if (current) seal();
      if (!hadText && current) current.remove();
      segment = '';
      current = null;
      currentText = null;
      if (!queue) {
        if (finished) complete();
        return;
      }
      typingBubble();
      waitUntil = Date.now() + pace.segment + Math.random() * pace.segmentJitter;
      timer = setTimeout(revealNext, waitUntil - Date.now());
      return;
    }
    if (queue[0] === '|' && queue.length < 2) {
      timer = setTimeout(revealNext, Math.max(8, Math.round(pace.char / 2)));
      return;
    }
    // 一帧只揭示一个字，得到接近人手的稳定节奏；标点额外停一下。
    const chunk = queue.slice(0, 1);
    queue = queue.slice(1);
    segment += chunk;
    paint(segment);
    let delay = pace.char + Math.random() * pace.jitter;
    if (/[。！？!?]/.test(chunk)) delay += pace.punct;
    else if (/[，,、；;：:]/.test(chunk)) delay += pace.comma;
    timer = setTimeout(revealNext, delay);
  }

  typingBubble();

  return {
    row,
    done,
    push(delta) {
      if (aborted || !delta) return;
      queue += delta;
      if (!timer) {
        if (firstPending) {
          firstPending = false;
          waitUntil = Date.now() + pace.first + Math.random() * pace.firstJitter;
          timer = setTimeout(revealNext, waitUntil - Date.now());
        } else {
          timer = setTimeout(revealNext, 0);
        }
      }
    },
    finish() {
      finished = true;
      if (!timer) {
        if (queue) timer = setTimeout(revealNext, 0);
        else complete();
      }
      return done;
    },
    flush() {
      aborted = true;
      clearTimeout(timer);
      timer = 0;
      if (queue) {
        segment += queue;
        queue = '';
        paint(segment);
      }
      complete();
    },
    setQuote(quote) {
      if (!quote || !quote.text) return;
      const q = document.createElement('div');
      q.className = 'quote-chip';
      const qn = document.createElement('b');
      qn.textContent = quote.name || '她';
      const qt = document.createElement('span');
      qt.textContent = quote.text;
      q.append(qn, qt);
      if (Number.isInteger(quote.index)) {
        q.dataset.quoteIndex = String(quote.index);
        q.classList.add('clickable');
        q.title = '跳到原消息';
        q.addEventListener('click', (e) => {
          e.stopPropagation();
          scrollToMessage(Number(q.dataset.quoteIndex));
        });
      }
      bubbles.prepend(q);
    },
    replace(text) {
      // 错字是在流式结束后才决定的；直接把已经画出来的正文改成带错字版本，
      // 否则会出现“引用里说打错了，但气泡里那个字其实是对的”。
      clearTimeout(timer);
      timer = 0;
      queue = '';
      aborted = true;
      const quotes = [...bubbles.querySelectorAll('.quote-chip')];
      bubbles.replaceChildren(...quotes);
      const parts = String(text || '').split('||').map((x) => x.trim()).filter(Boolean);
      for (const part of parts) {
        const b = document.createElement('div');
        b.className = 'bubble';
        const span = document.createElement('span');
        span.innerHTML = fmt(part);
        b.append(span);
        bubbles.append(b);
      }
      if (!bubbles.querySelector('.bubble')) {
        const b = document.createElement('div');
        b.className = 'bubble';
        b.textContent = '……';
        bubbles.append(b);
      }
      row.classList.add('no-anim');
    },
    settle(message, index = null) {
      row.classList.add('no-anim');
      if (Number.isInteger(index)) row.dataset.index = String(index);
      if (message && !message.proactive && !message.noCode && state.messages.at(-1) === message && !who.querySelector('.retry')) {
        const redo = document.createElement('button');
        redo.type = 'button';
        redo.className = 'retry';
        redo.textContent = '↻ 重说';
        redo.style.cssText = 'border:0;background:transparent;color:#a08bb4;font-size:10px;padding:0 2px;';
        redo.addEventListener('click', regenerate);
        who.append(redo);
      }
    },
  };
}

/* ---------------- chat ---------------- */

function setSendStatus(text) {
  if (els.sendStatus) els.sendStatus.textContent = text || '';
}

function setSendState(busy) {
  els.sendBtn.classList.toggle('stop', busy);
  els.sendBtn.setAttribute('aria-label', busy ? '停下' : '发送');
  els.sendBtn.innerHTML = busy
    ? '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>'
    : '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 11.5 20 4l-4.2 16-4.1-6.2L4 11.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M11.7 13.8 20 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  els.sendBtn.disabled = false;
  els.sendBtn.setAttribute('aria-busy', busy ? 'true' : 'false');
}

async function readSse(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true }).replaceAll('\r\n', '\n');
    let idx;
    while ((idx = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      for (const line of block.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        try {
          onEvent(JSON.parse(data));
        } catch {}
      }
    }
  }
}

async function streamReply({ projectedSpent = null, fallbackQuote = null, includeLife = false } = {}) {
  if (ui.streaming) return;
  const p = provider();
  if (!p.apiKey) {
    openSettings('api');
    toast('先给她接上 API Key');
    return;
  }

  const systemPrompt = buildSystemPrompt({ projectedSpent, includeLife });
  const estimate = estimateMessages([
    { role: 'system', content: systemPrompt },
    ...state.messages,
  ]);
  const msgTs = Date.now();
  let view = createAssistantView(msgTs);

  ui.streaming = true;
  ui.errorShown = false;
  setSendStatus('她正在打字…');
  setSendState(true);
  scrollToBottom(true);
  let controller = new AbortController();
  ui.abort = controller;
  controller.signal.addEventListener('abort', () => view.flush());

  let content = '';
  let reasoning = '';
  let usage = null;
  let streamError = null;
  let head = '';
  let headDone = false;
  let maybeQuote = true;

  try {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch('./api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          provider: {
            baseUrl: p.baseUrl,
            apiKey: p.apiKey,
            model: p.model,
            temperature: p.temperature,
            maxTokens: p.maxTokens,
          },
          messages: apiMessages(),
          systemPrompt,
          stream: true,
          maxTokens: p.maxTokens,
          calibration: state.calibration,
        }),
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        const err = new Error(payload?.error?.message || `请求失败（${res.status}）`);
        err.code = payload?.error?.code;
        err.detail = payload?.error?.detail;
        err.status = res.status;
        throw err;
      }

      await readSse(res, (event) => {
        if (event?.error) {
          const err = new Error(event.error.message || '上游中断了');
          err.code = event.error.code;
          throw err;
        }
        const delta = event?.choices?.[0]?.delta || {};
        if (delta.reasoning_content) {
          reasoning += delta.reasoning_content;
        }
        if (delta.content) {
          content += delta.content;
          if (!headDone && maybeQuote) {
            head += delta.content;
            // 只有回复真的以 [[quote:N]] 开头时才缓冲；普通回复立即显示。
            if (!head.trimStart().startsWith('[[')) {
              maybeQuote = false;
              headDone = true;
              if (head) view.push(head);
            } else if (head.includes('\n')) {
              headDone = true;
              const parsedHead = parseQuoteDirective(head);
              if (parsedHead.text) view.push(parsedHead.text);
            }
          } else {
            view.push(delta.content);
          }
        }
        if (event?.usage) usage = event.usage;
      });

      const parsed = parseQuoteDirective(content);
      if (!headDone && maybeQuote && parsed.text) view.push(parsed.text);
      const lastUser = state.messages.at(-1);
      const inheritedQuote = lastUser?.role === 'user' ? lastUser.quote : null;
      const replyQuote = parsed.quote || fallbackQuote || inheritedQuote || null;
      if (replyQuote) view.setQuote(replyQuote);
      await view.finish();
      const codeGuard = stripCodeBlocks(parsed.text);
      let text = humanizeText(codeGuard.text) || '……';
      // 模型偶尔还是装不认识；直接问梗时，客户端兜一句最短的解释，避免“她不会”。
      // 兜底时直接替换，而不是把百科接在模型的“在呀”前面，免得一句问梗回出五个气泡。
      const slangLine = slangFallback(state.messages.at(-1)?.content || '');
      if (slangLine && !replyMentionsSlang(text)) text = slangLine;
      const typo = maybeTypo(text);
      if (typo) text = typo.text;
      text = decorateEmoji(text, content);
      const assistantMessage = {
        role: 'assistant',
        content: text,
        quote: replyQuote || undefined,
        reasoning: reasoning.trim() || undefined,
        usage: usage || undefined,
        noCode: codeGuard.stripped || undefined,
        ts: msgTs,
      };
      state.messages.push(assistantMessage);
      if (usage?.prompt_tokens) {
        addSpent(usage.prompt_tokens, usage.completion_tokens);
        const ratio = usage.prompt_tokens / Math.max(1, estimate);
        state.calibration = Math.min(1.6, Math.max(1, ratio));
        state.usageAnchor = {
          prompt: usage.prompt_tokens,
          completion: usage.completion_tokens || 0,
          messageCount: state.messages.length,
          at: Date.now(),
        };
      }
      save();
      view.replace(text);
      view.settle(assistantMessage, state.messages.length - 1);
      updateUsage();
      scrollToBottom(true);
      if (typo?.correction && typo?.quote) {
        // 手滑后的自我更正：隔半秒，引用刚才那句错话，只补回错的那个字。
        await new Promise((resolve) => setTimeout(resolve, 500));
        const fixMessage = {
          role: 'assistant',
          content: typo.correction,
          quote: typo.quote,
          ts: Date.now(),
        };
        state.messages.push(fixMessage);
        save();
        appendMessageRow(fixMessage, state.messages.length - 1);
        updateUsage();
        scrollToBottom(true);
      }
      break;
    } catch (err) {
      const transient = err?.name !== 'AbortError'
        && (!err.status || err.status >= 500)
        && !content
        && !reasoning
        && attempt === 0;
      if (!transient) {
        streamError = err;
        break;
      }
      // 首包都没收到就断了：静默重连一次，不把半截回复写进对话。
      view.row.remove();
      content = '';
      reasoning = '';
      usage = null;
      view = createAssistantView(Date.now());
      head = '';
      headDone = false;
      maybeQuote = true;
      controller = new AbortController();
      ui.abort = controller;
      controller.signal.addEventListener('abort', () => view.flush());
      setSendStatus('网络断了一下，正在重连…');
      toast('网络断了一下，正在重连…');
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
  }
  if (streamError) throw streamError;
  } catch (err) {
    if (ui.suppressAssistant) {
      ui.suppressAssistant = false;
      view.row.remove();
    } else if (err?.name === 'AbortError') {
      view.flush();
      if (content.trim()) {
        state.messages.push({
          role: 'assistant',
          content: decorateEmoji(humanizeText(content) || '……', content),
          reasoning: reasoning.trim() || undefined,
          ts: msgTs,
        });
        save();
        view.settle(state.messages.at(-1), state.messages.length - 1);
        updateUsage();
        toast('她停下来了');
      } else {
        view.row.remove();
      }
    } else {
      view.row.remove();
      if (err?.code === 'context_limit') {
        openLimit(err.detail);
      } else if (err?.code === 'missing_key') {
        openSettings('api');
        toast(err.message);
      } else {
        showError(err?.message || '连接失败了');
      }
    }
  } finally {
    ui.streaming = false;
    ui.abort = null;
    setSendState(false);
    if (!ui.sending) setSendStatus('');
    updateUsage();
    scheduleExactUsage();
  }
}

function showError(message) {
  const row = document.createElement('div');
  row.className = 'msg assistant';
  const avatar = document.createElement('img');
  avatar.className = 'avatar';
  avatar.src = './avatar-192.png';
  avatar.alt = '';
  const stack = document.createElement('div');
  stack.className = 'stack';
  const who = document.createElement('div');
  who.className = 'who';
  who.innerHTML = '<span>大肥鱼</span><span class="t">没接上</span>';
  const bubbles = document.createElement('div');
  bubbles.className = 'bubbles';
  const bubble = document.createElement('div');
  bubble.className = 'bubble error';
  bubble.textContent = message;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'retry';
  retry.textContent = '再试一次';
  retry.addEventListener('click', () => {
    row.remove();
    if (state.messages.at(-1)?.role === 'user') streamReply();
    else regenerate();
  });
  bubble.append(retry);
  bubbles.append(bubble);
  stack.append(who, bubbles);
  row.append(avatar, stack);
  els.messages.append(row);
  scrollToBottom(true);
}

function sendNoCodeReply(raw) {
  // 明确是在要代码：不调用模型，直接让她用自己的语气拒绝。
  // 这样模型的编程能力没有被触发，也不会把代码写进对话。
  const quote = state.quote ? { name: state.quote.name, text: state.quote.text } : undefined;
  const userMessage = { role: 'user', content: raw, quote, ts: Date.now() };
  state.messages.push(userMessage);
  if (state.quote) clearQuote();
  els.input.value = '';
  autoGrow();
  updateCharHint();
  save();
  appendMessageRow(userMessage, state.messages.length - 1);
  const reply = {
    role: 'assistant',
    content: decorateEmoji(noCodeReply(raw), raw),
    noCode: true,
    ts: Date.now(),
  };
  state.messages.push(reply);
  saveNow();
  appendMessageRow(reply, state.messages.length - 1);
  updateUsage();
  scrollToBottom(true);
}

async function send(text, { retry = false } = {}) {
  // 精确计数是异步的；如果不锁，连点发送/连按 Enter 会在等待期间重复入队，
  // 造成同一条用户消息和同一段回复被发多次。
  if (ui.sending || ui.streaming) return;
  if (ui.proactiveBusy) {
    toast('她正在自己说一句，等一下');
    return;
  }
  const raw = (text ?? els.input.value).trim();
  if (!raw && !retry) return;
  if (lifeEnded()) {
    openLimit({ estimate: CONTEXT_LIMIT, lifetime: true, spent: CONTEXT_LIMIT, prompt: 0 });
    return;
  }
  const p = provider();
  if (!p.apiKey) {
    openSettings('api');
    toast('先给她接上 API Key');
    return;
  }

  // 编辑重发：先截掉原消息之后的对话，再把它当成一条新消息发出去。
  // 放在 code 拦截之前，否则改成编程求助时会留下旧回复。
  let editingOriginal = null;
  if (!retry && Number.isInteger(ui.editingIndex)) {
    const idx = ui.editingIndex;
    editingOriginal = state.messages[idx];
    if (editingOriginal && editingOriginal.role === 'user') {
      state.messages.splice(idx);
      state.quote = editingOriginal.quote ? { ...editingOriginal.quote } : null;
      renderQuoteBar();
      removeRowsFrom(idx);
      state.usageAnchor = null;
      ui.exactUsage = null;
      ui.windowStart = null;
      ui.editingIndex = null;
      if (els.editBar) els.editBar.hidden = true;
      save();
      render({ animate: false });
      updateUsage();
    } else {
      ui.editingIndex = null;
      if (els.editBar) els.editBar.hidden = true;
    }
  }

  if (!retry && isCodingRequest(raw)) {
    ui.sending = true;
    try {
      sendNoCodeReply(raw);
    } finally {
      ui.sending = false;
    }
    return;
  }

  ui.sending = true;
  let projectedSpent = null;
  let projectedRaw = 0;
  let finalGrace = false;
  let forcedQuote = null;
  let optimistic = null;
  let includeLife = false;
  try {
    // 先让用户的消息上屏，不再等 /api/count 的往返；精确预算由服务端最终裁决。
    if (!retry) {
      includeLife = looksLifeQuestion(raw);
      forcedQuote = inferQuoteRequest(raw);
      const contextNow = usageStats().total;
      const previousUserTs = [...state.messages].reverse().find((m) => m.role === 'user')?.ts ?? null;
      const spentNow = Math.max(0, Number(state.spentTotal) || 0);
      const pending = {
        role: 'user',
        content: raw,
        quote: state.quote ? { index: state.quote.index, name: state.quote.name, text: state.quote.text } : undefined,
        ts: Date.now(),
      };
      // 动态 <此刻>/<引用> 写在 user 消息本身，不写 system：这样 system 和旧消息
      // 完全不变，下一轮 DeepSeek 的前缀缓存才有机会命中。先把 projectedSpent
      // 估出来，再生成带累计数字的 world 片段。
      const quoteSource = [...state.messages, pending];
      const baseWorld = worldContext({ previousUserTs, quoteSource });
      const rawProjected = spentNow + contextNow + estimateMessages([{ role: 'user', content: `${raw}\n\n${baseWorld}` }]);
      projectedSpent = Math.min(CONTEXT_LIMIT, rawProjected);
      projectedRaw = rawProjected;
      pending.world = worldContext({ projectedSpent, previousUserTs, quoteSource });
      // world 里的累计数字长度可能变化几个字符，用最终 world 再估算一次。
      const finalProjected = spentNow + contextNow + estimateMessages([{ role: 'user', content: `${raw}\n\n${pending.world}` }]);
      projectedSpent = Math.min(CONTEXT_LIMIT, finalProjected);
      projectedRaw = finalProjected;
      optimistic = pending;
      state.messages.push(pending);
      if (state.quote) clearQuote();
      els.input.value = '';
      autoGrow();
      updateCharHint();
      save();
      appendMessageRow(state.messages.at(-1), state.messages.length - 1);
      updateUsage();
      scrollToBottom(true);
      scheduleExactUsage();
    } else {
      const contextNow = usageStats().total;
      projectedSpent = Math.min(CONTEXT_LIMIT, (Number(state.spentTotal) || 0) + contextNow);
    }

    // 累计 1M 的客户端硬拦截：服务端只看到当前上下文，不知道这个会话已经烧掉多少。
    const lifetime = checkExactBudget({ promptTokens: projectedSpent, maxTokens: p.maxTokens });
    const spentNowForGrace = Math.max(0, Number(state.spentTotal) || 0);
    const overrun = Math.max(0, projectedRaw - CONTEXT_LIMIT);
    const graceEligible = !state.finalGraceUsed
      && spentNowForGrace >= CONTEXT_LIMIT * 0.98
      && overrun <= FINAL_GRACE;
    if (!lifetime.ok && !graceEligible) {
      if (optimistic) {
        state.messages.pop();
        save();
        els.messages.querySelector('.msg:last-child')?.remove();
        els.input.value = raw;
        autoGrow();
        updateCharHint();
        updateUsage();
      }
      openLimit({ ...lifetime, lifetime: true, spent: Number(state.spentTotal) || 0, prompt: projectedSpent });
      return;
    }
    if (!lifetime.ok && graceEligible) {
      finalGrace = true;
      toast('这是最后一句；说完她就退潮');
    }

    if (!retry) {
      if (looksLikeSlang(raw)) {
        setSendStatus('正在翻梗库…');
        await requestSlang(raw);
      } else {
        ui.slangBlock = '';
        ui.slangHits = [];
        ui.slangFor = '';
      }
    }

    setSendStatus('她正在想怎么回…');
    // 本地粗估只用于尽早弹窗；服务端会用官方 tokenizer 精算并返回 413。
    const rough = checkBudget({
      systemPrompt: buildSystemPrompt({ includeLife }),
      messages: state.messages,
      maxTokens: p.maxTokens,
      calibration: state.calibration,
    });
    if (!rough.ok) {
      if (optimistic) {
        // 撤回刚从界面和状态里加的这条
        state.messages.pop();
        save();
        els.messages.querySelector('.msg:last-child')?.remove();
        els.input.value = raw;
        autoGrow();
        updateCharHint();
        updateUsage();
      }
      openLimit(rough);
      return;
    }
    await streamReply({ projectedSpent, fallbackQuote: forcedQuote, includeLife });
    if (finalGrace) {
      state.finalGraceUsed = true;
      state.spentTotal = CONTEXT_LIMIT;
      saveNow();
      updateUsage();
    }
  } finally {
    ui.sending = false;
    setSendStatus('');
    if (ui.pendingSync && !ui.streaming) {
      ui.pendingSync = false;
      syncFromStorage();
    }
  }
}

function regenerate() {
  if (ui.streaming) return;
  const last = state.messages.at(-1);
  if (!last || last.role !== 'assistant') return;
  state.messages.pop();
  state.usageAnchor = null;
  ui.exactUsage = null;
  save();
  const lastRow = els.messages.lastElementChild;
  if (lastRow && lastRow.classList.contains('assistant')) lastRow.remove();
  updateUsage();
  scheduleExactUsage();
  streamReply();
}

/* ---------------- upstream helper ---------------- */

async function apiChat({ systemPrompt, messages, maxTokens, temperature, stream = false }) {
  const p = provider();
  const res = await fetch('./api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: {
        baseUrl: p.baseUrl,
        apiKey: p.apiKey,
        model: p.model,
        temperature: temperature ?? FIXED_TEMPERATURE,
        maxTokens,
      },
      messages,
      systemPrompt,
      stream,
      maxTokens,
      calibration: state.calibration,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || `请求失败（${res.status}）`);
    err.code = data?.error?.code;
    err.detail = data?.error?.detail;
    throw err;
  }
  return data;
}

/* ---------------- usage popover ---------------- */

function togglePopover(force) {
  const show = force ?? els.contextPopover.hidden;
  els.contextPopover.hidden = !show;
  if (show) updateUsage();
}

/* ---------------- drawers ---------------- */

function openDrawer(which) {
  closeAll(true);
  ui.openPanel = which;
  els.overlay.hidden = false;
  const drawer = which === 'settings' ? els.settingsDrawer : els.whoDrawer;
  drawer.hidden = false;
  drawer.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => drawer.classList.add('open'));
  });
}

function openSettings(tab = 'api') {
  switchTab(tab);
  bindProviderForm();
  bindProactiveForm();
  updateInstallNote();
  els.personaText.value = state.persona || DEFAULT_PERSONA;
  updatePersonaCount();
  openDrawer('settings');
}

function openWho() {
  els.whoIntro.textContent = CHARACTER.intro;
  els.whoLife.textContent = lifeSummary();
  els.whoMemory.textContent = '整段对话都在她眼前。她不摘要、不删减，只靠这 1,000,000 tokens 记住你。';
  renderBookmarks();
  els.whoPrompt.textContent = currentPersona();
  openDrawer('who');
}

function openRail() {
  closeAll(true);
  ui.openPanel = 'rail';
  els.overlay.hidden = false;
  els.rail.classList.add('open');
}

function closeAll(immediate = false) {
  els.rail.classList.remove('open');
  els.settingsDrawer.classList.remove('open');
  els.whoDrawer.classList.remove('open');
  els.overlay.hidden = true;
  ui.openPanel = null;
  togglePopover(false);
  const finish = () => {
    if (!els.settingsDrawer.classList.contains('open')) {
      els.settingsDrawer.hidden = true;
      els.settingsDrawer.setAttribute('aria-hidden', 'true');
    }
    if (!els.whoDrawer.classList.contains('open')) {
      els.whoDrawer.hidden = true;
      els.whoDrawer.setAttribute('aria-hidden', 'true');
    }
  };
  if (immediate) finish();
  else setTimeout(finish, 420);
}

function switchTab(tab) {
  ui.activeTab = tab;
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === tab));
}

/* ---------------- settings form ---------------- */

function renderProviderSelect() {
  els.providerSelect.replaceChildren();
  for (const p of state.providers) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name || p.model || '未命名连接';
    els.providerSelect.append(opt);
  }
  els.providerSelect.value = state.activeProviderId;
}

function bindProviderForm() {
  const p = provider();
  renderProviderSelect();
  els.pName.value = p.name || '';
  els.pBase.value = p.baseUrl || '';
  els.pModel.value = p.model || '';
  els.pKey.value = p.apiKey || '';
  els.pMax.value = String(p.maxTokens ?? 4096);
  els.maxVal.textContent = String(p.maxTokens ?? 4096);
  els.deleteProvider.disabled = state.providers.length <= 1;
  els.testResult.textContent = '';
  els.testResult.className = 'test-result';
  resetModelList();
}

function resetModelList(message = '从服务商的 /models 接口读取可用模型；读不到也可以直接手填。') {
  els.modelList.hidden = true;
  els.modelList.replaceChildren();
  els.modelsNote.textContent = message;
  els.modelsNote.className = 'note';
}

async function fetchModelList() {
  const p = provider();
  els.fetchModels.disabled = true;
  els.modelList.hidden = true;
  els.modelList.replaceChildren();
  els.modelsNote.className = 'note';
  els.modelsNote.textContent = '正在向服务商要模型列表…';
  try {
    const res = await fetch('./api/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: {
          baseUrl: p.baseUrl,
          apiKey: p.apiKey,
        },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error?.message || `获取失败（${res.status}）`);
      err.code = data?.error?.code;
      throw err;
    }
    const models = Array.isArray(data?.models) ? data.models : [];
    if (!models.length) throw new Error('服务商没有返回任何模型');
    els.modelList.replaceChildren();
    for (const id of models) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = id;
      els.modelList.append(opt);
    }
    els.modelList.value = models.includes(p.model) ? p.model : models[0];
    els.modelList.hidden = false;
    els.modelsNote.className = 'note ok';
    els.modelsNote.textContent = `拿到 ${models.length} 个模型，选一个就会自动填进上面。`;
  } catch (err) {
    els.modelsNote.className = 'note err';
    els.modelsNote.textContent = err?.message || '没拿到模型列表，手动填也可以。';
  } finally {
    els.fetchModels.disabled = false;
  }
}

function patchProvider(patch) {
  const p = provider();
  Object.assign(p, patch);
  if (['baseUrl', 'model', 'apiKey'].some((k) => k in patch)) {
    state.usageAnchor = null;
  }
  save();
  updateHeader();
}

function updatePersonaCount() {
  const len = els.personaText.value.length;
  els.personaCount.textContent = `${len} 字 · ${state.persona ? '自定义' : '默认'}`;
}

function applyAppearance() {
  const a = state.appearance;
  if (!['slow', 'normal', 'fast', 'turbo'].includes(a.typingSpeed)) a.typingSpeed = 'fast';
  const url = a.customBg || `./bg/${a.bg || 'sakura'}.webp`;
  document.documentElement.style.setProperty('--bg-image', `url(${JSON.stringify(url)})`);
  document.documentElement.style.setProperty('--bg-blur', `${a.blur}px`);
  document.documentElement.style.setProperty('--veil', String(a.veil / 100));
  document.documentElement.style.setProperty('--fs', String(a.fontScale));
  els.petals.style.display = a.petals ? '' : 'none';
  els.blurRange.value = String(a.blur);
  els.veilRange.value = String(a.veil);
  els.blurVal.textContent = `${a.blur}px`;
  els.veilVal.textContent = `${a.veil}%`;
  els.petalToggle.checked = Boolean(a.petals);
  els.customBg.value = a.customBg || '';
  if (els.typingSpeed) els.typingSpeed.value = a.typingSpeed || 'fast';
  document.querySelectorAll('.bg-opt').forEach((b) => b.classList.toggle('active', !a.customBg && b.dataset.bg === a.bg));
  document.querySelectorAll('#fontSeg button').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.scale) === Number(a.fontScale));
  });
}

function makePetals() {
  els.petals.replaceChildren();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 14; i++) {
    const s = document.createElement('span');
    s.style.left = `${Math.random() * 100}%`;
    s.style.setProperty('--s', `${6 + Math.random() * 7}px`);
    s.style.setProperty('--d', `${13 + Math.random() * 12}s`);
    s.style.setProperty('--delay', `${-Math.random() * 20}s`);
    s.style.setProperty('--drift', `${-60 + Math.random() * 140}px`);
    s.style.opacity = String(0.25 + Math.random() * 0.45);
    els.petals.append(s);
  }
}

/* ---------------- modals ---------------- */

function openLimit(detail) {
  const u = usageStats();
  const est = detail?.estimate ? formatTokens(detail.estimate) : formatTokens(u.total);
  els.limitText.textContent = `她这一生只有 1,000,000 个 token。现在账本上已经压了 ${est}，还要给她留出说话的地方。再聊下去，就真的装不下了。`;
  els.limitModal.hidden = false;
}

function closeModals() {
  els.limitModal.hidden = true;
  els.confirmModal.hidden = true;
}

/* 开新的一段是一次硬切：正在流的那条回复必须就地作废。
   否则 streamReply 的收尾会把它的正文 push 回刚清空的 state.messages，
   再 save() 一次——新的一段第一句还没发，账本里就先躺着一句旧回复（实测复现）。 */
function abortStreamForNewChat() {
  if (!ui.streaming && !ui.sending) return;
  ui.suppressAssistant = true;
  try {
    ui.abort?.abort();
  } catch {}
  ui.streaming = false;
  ui.abort = null;
  setSendState(false);
  setSendStatus('');
}

async function newChat() {
  closeModals();
  document.body.classList.remove('life-dusk');
  abortStreamForNewChat();
  // 潮水漫上来盖住屏幕，在被盖住的那一刻换掉这一页和背景，再退下去。
  await playTide('新 的 一 段', () => {
    hideFinale();
    nextTideBackground();
    state.messages = [];
    state.calibration = 1;
    state.usageAnchor = null;
    state.spentTotal = 0;
    state.finalGraceUsed = false;
    ui.exactUsage = null;
    ui.slangBlock = '';
    ui.slangFor = '';
    state.proactive.lastAt = 0;
    state.proactive.nextAt = 0;
    save();
    armProactive();
    render();
    updateUsage();
    scheduleExactUsage();
    scrollToBottom(true, true);
  });
  toast('新的这一段开始了');
}

/* ---------------- events ---------------- */

function bindEvents() {
  els.composer.addEventListener('submit', (e) => {
    e.preventDefault();
    // 连点提交时 ui.streaming 可能已经为 true；这里必须忽略重复提交，
    // 否则第二次 submit 会被误当成“停止”，把刚发出的第一条回复中止。
    if (ui.sending || ui.streaming) return;
    send();
  });

  // 停止只在主动点发送按钮时生效；Enter/重复 submit 不触发停止。
  els.sendBtn.addEventListener('click', (e) => {
    if (!ui.streaming) return;
    e.preventDefault();
    e.stopPropagation();
    ui.abort?.abort();
  });

  els.input.addEventListener('input', () => {
    autoGrow();
    updateCharHint();
  });

  els.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!ui.streaming) send();
    }
  });

  $('btnNewChat').addEventListener('click', () => {
    closeAll(true);
    els.confirmModal.hidden = false;
  });
  $('btnWho').addEventListener('click', openWho);
  $('btnSettings').addEventListener('click', () => openSettings('api'));
  $('btnSettings2').addEventListener('click', () => openSettings('api'));
  $('btnRail').addEventListener('click', openRail);
  els.overlay.addEventListener('click', () => closeAll());

  document.querySelectorAll('[data-close]').forEach((b) =>
    b.addEventListener('click', () => closeAll()),
  );
  document.querySelectorAll('[data-close-modal]').forEach((b) =>
    b.addEventListener('click', closeModals),
  );
  document.querySelectorAll('.tab').forEach((b) =>
    b.addEventListener('click', () => switchTab(b.dataset.tab)),
  );

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModals();
      closeAll();
    }
  });

  els.contextPill.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopover();
  });
  $('contextCard').addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopover();
  });
  $('closePop').addEventListener('click', () => togglePopover(false));
  document.addEventListener('click', (e) => {
    if (els.contextPopover.hidden) return;
    if (els.contextPopover.contains(e.target)) return;
    if (els.contextPill.contains(e.target) || $('contextCard').contains(e.target)) return;
    togglePopover(false);
  });

  $('btnNewChatInline').addEventListener('click', () => {
    closeModals();
    els.confirmModal.hidden = false;
  });
  $('btnNewChatModal').addEventListener('click', () => {
    closeModals();
    els.confirmModal.hidden = false;
  });
  $('confirmNewChat').addEventListener('click', newChat);
  els.finaleNew?.addEventListener('click', newChat);
  els.finaleLamp?.addEventListener('click', showFinaleLines);
  els.finaleCard?.addEventListener('click', drawFinaleCard);
  els.finaleWhale?.addEventListener('click', whisperFinale);
  els.finaleWhale?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      whisperFinale();
    }
  });

  els.providerSelect.addEventListener('change', () => {
    state.activeProviderId = els.providerSelect.value;
    state.usageAnchor = null;
    save();
    bindProviderForm();
    updateHeader();
    updateUsage();
  });

  $('addProvider').addEventListener('click', () => {
    const id = `p${Date.now().toString(36)}`;
    state.providers.push({
      id,
      name: '新的连接',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKey: '',
      temperature: FIXED_TEMPERATURE,
      maxTokens: 4096,
    });
    state.activeProviderId = id;
    state.usageAnchor = null;
    save();
    bindProviderForm();
    updateHeader();
    toast('加好了，改一下地址和模型');
  });

  $('deleteProvider').addEventListener('click', () => {
    if (state.providers.length <= 1) return;
    state.providers = state.providers.filter((p) => p.id !== state.activeProviderId);
    state.activeProviderId = state.providers[0].id;
    state.usageAnchor = null;
    save();
    bindProviderForm();
    updateHeader();
    toast('删掉了');
  });

  const bindText = (el, key) =>
    el.addEventListener('input', () => {
      patchProvider({ [key]: el.value });
      if (key === 'name') renderProviderSelect();
    });
  bindText(els.pName, 'name');
  bindText(els.pBase, 'baseUrl');
  bindText(els.pModel, 'model');
  bindText(els.pKey, 'apiKey');

  els.pBase.addEventListener('change', () => resetModelList());
  if (els.proactiveEnabled) {
    els.proactiveEnabled.addEventListener('change', () => {
      const s = proactiveSettings();
      s.enabled = els.proactiveEnabled.checked;
      s.nextAt = 0;
      s.lastAt = s.lastAt || 0;
      save();
      bindProactiveForm();
      if (s.enabled) armProactive();
      else {
        clearTimeout(proactiveTimer);
        proactiveTimer = 0;
      }
    });
  }
  if (els.proactiveEvery) {
    els.proactiveEvery.addEventListener('change', () => {
      const s = proactiveSettings();
      s.everyMinutes = Number(els.proactiveEvery.value) || 60;
      s.nextAt = 0;
      save();
      bindProactiveForm();
      armProactive();
    });
  }
  if (els.recallWindow) {
    els.recallWindow.addEventListener('change', () => {
      state.recallSeconds = Math.max(3, Math.min(300, Number(els.recallWindow.value) || 10));
      save();
      bindProactiveForm();
      toast(`撤回时限改成 ${state.recallSeconds} 秒`);
    });
  }
  if (els.quietStart) els.quietStart.addEventListener('change', () => {
    const s = proactiveSettings();
    s.quietStart = els.quietStart.value || '00:00';
    s.nextAt = 0;
    save();
    bindProactiveForm();
  });
  if (els.quietEnd) els.quietEnd.addEventListener('change', () => {
    const s = proactiveSettings();
    s.quietEnd = els.quietEnd.value || '07:05';
    s.nextAt = 0;
    save();
    bindProactiveForm();
  });
  if (els.pauseProactive) els.pauseProactive.addEventListener('click', pauseProactiveUntilTomorrow);
  if (els.resumeProactive) els.resumeProactive.addEventListener('click', resumeProactive);
  if (els.enableNotifications) els.enableNotifications.addEventListener('click', requestNotifications);
  if (els.btnSearch) els.btnSearch.addEventListener('click', (e) => { e.stopPropagation(); openSearch(); });
  if (els.closeSearch) els.closeSearch.addEventListener('click', closeSearch);
  if (els.searchInput) els.searchInput.addEventListener('input', renderSearchResults);
  if (els.quoteClose) els.quoteClose.addEventListener('click', clearQuote);
  if (els.editCancel) els.editCancel.addEventListener('click', cancelEdit);
  if (els.multiCopy) els.multiCopy.addEventListener('click', copySelected);
  if (els.multiDelete) els.multiDelete.addEventListener('click', deleteSelected);
  if (els.multiCancel) els.multiCancel.addEventListener('click', () => setMultiMode(false));
  if (els.installApp) els.installApp.addEventListener('click', promptInstall);

  els.messages.addEventListener('click', (e) => {
    if (!ui.multiMode) return;
    const hit = e.target.closest?.('.msg');
    if (!hit || !els.messages.contains(hit)) return;
    const index = Number(hit.dataset.index);
    if (!Number.isInteger(index)) return;
    e.preventDefault();
    toggleSelected(index);
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.deferredInstallPrompt = e;
    updateInstallNote();
  });
  window.addEventListener('appinstalled', () => {
    ui.deferredInstallPrompt = null;
    updateInstallNote();
    toast('装到桌面了');
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type !== 'notification-click') return;
      window.focus();
      scrollToMessageByTs(event.data.ts);
    });
  }

  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const hit = e.target.closest?.('.msg');
    const index = hit ? Number(hit.dataset.index) : -1;
    const selected = selectedTextInRow(hit);
    showContextMenu(e.clientX, e.clientY, Number.isFinite(index) ? index : -1, e.target, selected);
  });
  document.addEventListener('click', (e) => {
    if (!els.contextMenu || els.contextMenu.hidden) return;
    if (els.contextMenu.contains(e.target)) return;
    hideContextMenu();
  });
  els.messages.addEventListener('scroll', hideContextMenu, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  els.fetchModels.addEventListener('click', fetchModelList);
  els.modelList.addEventListener('change', () => {
    if (!els.modelList.value) return;
    els.pModel.value = els.modelList.value;
    patchProvider({ model: els.modelList.value });
    els.modelsNote.textContent = `已选 ${els.modelList.value}`;
  });

  els.pMax.addEventListener('input', () => {
    const v = Number(els.pMax.value);
    els.maxVal.textContent = String(v);
    patchProvider({ maxTokens: v });
    updateUsage();
  });

  $('toggleKey').addEventListener('click', () => {
    const show = els.pKey.type === 'password';
    els.pKey.type = show ? 'text' : 'password';
    $('toggleKey').textContent = show ? '隐藏' : '显示';
  });

  els.testConn.addEventListener('click', async () => {
    els.testConn.disabled = true;
    els.testResult.className = 'test-result';
    els.testResult.textContent = '正在敲她的门…';
    const started = performance.now();
    try {
      const data = await apiChat({
        stream: false,
        systemPrompt: '你是连接测试助手。无论对方说什么，只回复两个字：在的。',
        messages: [{ role: 'user', content: '在吗' }],
        maxTokens: 16,
        temperature: FIXED_TEMPERATURE,
      });
      const reply = data?.choices?.[0]?.message?.content || '（没有内容）';
      const ms = Math.round(performance.now() - started);
      els.testResult.className = 'test-result ok';
      els.testResult.textContent = `通了 · ${ms}ms · “${String(reply).slice(0, 24)}”`;
    } catch (err) {
      els.testResult.className = 'test-result err';
      els.testResult.textContent = err?.message || '没通';
    } finally {
      els.testConn.disabled = false;
    }
  });

  $('savePersona').addEventListener('click', () => {
    const text = els.personaText.value.trim();
    state.persona = text && text !== DEFAULT_PERSONA.trim() ? text : '';
    state.usageAnchor = null;
    ui.exactUsage = null;
    save();
    updatePersonaCount();
    updateUsage();
    scheduleExactUsage();
    toast(state.persona ? '她记住了新的自己' : '已回到默认人设');
  });
  $('resetPersona').addEventListener('click', () => {
    state.persona = '';
    state.usageAnchor = null;
    ui.exactUsage = null;
    els.personaText.value = DEFAULT_PERSONA;
    save();
    updatePersonaCount();
    updateUsage();
    scheduleExactUsage();
    toast('已恢复默认人设');
  });
  els.personaText.addEventListener('input', updatePersonaCount);

  $('copyPersona').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentPersona());
      toast('人设已复制');
    } catch {
      toast('复制失败了，手动选一下吧');
    }
  });
  $('editPersona').addEventListener('click', () => {
    openSettings('persona');
  });

  document.querySelectorAll('.bg-opt').forEach((b) =>
    b.addEventListener('click', () => {
      state.appearance.bg = b.dataset.bg;
      state.appearance.customBg = '';
      save();
      applyAppearance();
    }),
  );
  els.customBg.addEventListener('input', () => {
    const url = els.customBg.value.trim();
    if (url && !/^(https?:\/\/|data:image\/)/i.test(url)) {
      toast('只支持 http(s) 或 data:image 链接');
      return;
    }
    state.appearance.customBg = url;
    save();
    applyAppearance();
  });
  els.blurRange.addEventListener('input', () => {
    state.appearance.blur = Number(els.blurRange.value);
    save();
    applyAppearance();
  });
  els.veilRange.addEventListener('input', () => {
    state.appearance.veil = Number(els.veilRange.value);
    save();
    applyAppearance();
  });
  els.petalToggle.addEventListener('change', () => {
    state.appearance.petals = els.petalToggle.checked;
    save();
    applyAppearance();
  });
  els.typingSpeed.addEventListener('change', () => {
    state.appearance.typingSpeed = els.typingSpeed.value;
    save();
    toast(`她换成「${els.typingSpeed.selectedOptions[0]?.textContent || '当前'}」语速`);
  });
  document.querySelectorAll('#fontSeg button').forEach((b) =>
    b.addEventListener('click', () => {
      state.appearance.fontScale = Number(b.dataset.scale);
      save();
      applyAppearance();
    }),
  );

  window.addEventListener('beforeunload', save);
}

/* ---------------- boot ---------------- */

function updateStatus() {
  const h = new Date().getHours();
  const text =
    h < 5 ? '还没睡' : h < 9 ? '刚醒，在赖床' : h < 12 ? '在发呆' : h < 14 ? '有点困' : h < 18 ? '在数海面上的气泡' : h < 22 ? '在等你' : '快睡着了';
  els.statusText.textContent = text;
}

async function boot() {
  // 兼容旧 HTML 缓存：早版本有「当前上下文 —」这一行，新版 JS 不再更新它。
  // 如果用户拿到的是旧壳，先把这一行拆掉，避免界面上只剩一条“—”。
  try {
    document.getElementById('ctxContext')?.remove();
    const oldPop = document.getElementById('popContext');
    if (oldPop) oldPop.closest('.pop-list > div')?.remove() || oldPop.parentElement?.remove();
  } catch {}

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('./api/config', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) ui.config = await res.json();
  } catch {}
  updateStatus();
  setInterval(updateStatus, 60_000);
  makePetals();
  applyAppearance();
  ensureLife();
  state.quote = null;
  bindEvents();
  renderQuoteBar();
  updateInstallNote();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  renderProviderSelect();
  render();
  // 刷新/重新打开后停在最新消息，而不是回到最上面。
  if (state.messages.length) {
    scrollToBottom(true, true);
    setTimeout(() => scrollToBottom(true, true), 120);
  }
  setSendState(false);
  updateCharHint();
  updateUsage();
  scheduleExactUsage();
  bindProactiveForm();
  armProactive();

  try {
    const notifyTs = Number(new URL(location.href).searchParams.get('notify')) || 0;
    if (notifyTs) {
      setTimeout(() => scrollToMessageByTs(notifyTs), 350);
      history.replaceState(null, '', location.pathname);
    }
  } catch {}

  document.documentElement.dataset.sheReady = '1';

  const hasKey = Boolean(provider().apiKey);
  if (!hasKey && !state.messages.length) {
    const seen = sessionStorage.getItem('she.setupSeen');
    if (!seen) {
      sessionStorage.setItem('she.setupSeen', '1');
      setTimeout(() => {
        openSettings('api');
        toast('先给她接上大脑：填一个 API Key');
      }, 700);
    }
  }
}

boot();
