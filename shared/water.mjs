/**
 * 水面转场：整片海面从屏幕下方涌上来，盖住的一刻换页，再退下去。
 *
 * 为什么是 canvas + backdrop-filter，而不是一块渐变色的板：
 *   1. 水线是真的在动——三重正弦叠加（远涌反向、中浪、细碎），不是一条直线往上平移；
 *   2. 浪头有泡沫白边、飞溅、水下气泡和焦散光，浅水透亮、深水转暗；
 *   3. 水下的页面被真正折射：SVG feDisplacementMap 挂到 backdrop-filter 上，
 *      压在下面的字会像隔着水一样歪掉，越靠近水面越明显。
 *
 * 全部逐帧用 rAF 直接写样式，不依赖 CSS transition：
 * style.css 里有 `@media (prefers-reduced-motion: reduce){*{transition-duration:.01ms !important}}`，
 * 那条规则会把内联 transition 一起压平成瞬切，用户只会以为转场坏了。
 */
import { easeSurge, easeDrain, clamp01, WAVES, surfaceY } from './water-shape.mjs?v=20261201water7';

const SVG_NS = 'http://www.w3.org/2000/svg';
const TAU = Math.PI * 2;

const RISE_MS = 1080;
const HOLD_MS = 300;
const DRAIN_MS = 880;
const RISE_REDUCED_MS = 380;
const HOLD_REDUCED_MS = 180;
const DRAIN_REDUCED_MS = 320;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 便宜的一维伪噪声：够泡沫用。真随机数会让每帧的泡沫抖成雪花。 */
function noise1(x) {
  return Math.sin(x * 1.7) * 0.5 + Math.sin(x * 0.43 + 1.3) * 0.3 + Math.sin(x * 3.9 + 2.7) * 0.2;
}

function ensureDefs() {
  const found = document.getElementById('tideWarp');
  if (found) return;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.id = 'tideDefs';
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  svg.innerHTML =
    '<filter id="tideWarp" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.0085 0.024" numOctaves="2" seed="7" result="warp"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="warp" scale="20" xChannelSelector="R" yChannelSelector="G"/>' +
    '</filter>';
  document.body.appendChild(svg);
}

/* 转场节点如果不在（浏览器缓存了旧版 HTML），就地补齐——否则用户看到的就是「啪」地换页。 */
export function mountWater() {
  let tide = document.getElementById('tide');
  if (!tide) {
    tide = document.createElement('div');
    tide.id = 'tide';
    tide.className = 'tide';
    tide.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tide);
  }
  for (const [cls, tag] of [['tide-water', 'div'], ['tide-foam', 'canvas'], ['tide-word', 'div']]) {
    if (!tide.querySelector(`.${cls}`)) {
      const node = document.createElement(tag);
      node.className = cls;
      if (cls === 'tide-word') node.id = 'tideWord';
      tide.appendChild(node);
    }
  }
  ensureDefs();
  return {
    tide,
    water: tide.querySelector('.tide-water'),
    foam: tide.querySelector('.tide-foam'),
    word: tide.querySelector('.tide-word'),
  };
}

function makePainter(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W = 1;
  let H = 1;
  let ctx = canvas.getContext('2d');

  const resize = () => {
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const spray = [];
  const bubbles = [];

  /* 真实水面素材：一张俯拍深色海面纹理，逐行做轻微波动 + 双层缓慢漂移。
     它只给 canvas 当纹理，真正的水线、泡沫和折射仍由下面逐帧画。 */
  const poster = new Image();
  poster.decoding = 'async';
  poster.src = '/bg/water-surface.webp';
  let texture = 'none';
  const soft = document.createElement('canvas');
  const softCtx = soft.getContext('2d');
  const makeSoft = () => {
    if (!softCtx || !poster.naturalWidth) return;
    soft.width = 400;
    soft.height = Math.max(1, Math.round(400 * poster.naturalHeight / poster.naturalWidth));
    softCtx.filter = 'blur(4px) brightness(1.8) saturate(.75)';
    softCtx.drawImage(poster, 0, 0, soft.width, soft.height);
    softCtx.filter = 'none';
  };

  const makeFoamTexture = () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const f = c.getContext('2d');
    if (!f) return c;
    for (let i = 0; i < 120; i += 1) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 2 + Math.random() * 16;
      const g = f.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${0.18 + Math.random() * 0.45})`);
      g.addColorStop(0.55, `rgba(238,255,255,${0.08 + Math.random() * 0.18})`);
      g.addColorStop(1, 'rgba(238,255,255,0)');
      f.fillStyle = g;
      f.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return c;
  };
  const foamTexture = makeFoamTexture();
  const foamPattern = ctx ? ctx.createPattern(foamTexture, 'repeat') : null;

  const blob = document.createElement('canvas');
  blob.width = 64;
  blob.height = 64;
  const blobCtx = blob.getContext('2d');
  if (blobCtx) {
    const g = blobCtx.createRadialGradient(32, 32, 0, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,.95)');
    g.addColorStop(0.45, 'rgba(245,255,255,.72)');
    g.addColorStop(0.78, 'rgba(225,250,250,.18)');
    g.addColorStop(1, 'rgba(225,250,250,0)');
    blobCtx.fillStyle = g;
    blobCtx.fillRect(0, 0, 64, 64);
  }

  const drawTextureBody = (xs, ys, t) => {
    const el = poster.complete && poster.naturalWidth >= 2 ? poster : null;
    if (!el) {
      texture = 'none';
      return false;
    }
    const vw = el.naturalWidth;
    const vh = el.naturalHeight;
    const scale = Math.max(W / vw, H / vh) * 1.16;
    const dw = vw * scale;
    const dh = vh * scale;
    const baseX = (W - dw) / 2 + Math.sin(t * 0.29) * 22;
    const baseY = (H - dh) / 2 + Math.cos(t * 0.21) * 14 - H * 0.03;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], ys[i]);
    ctx.lineTo(W + 6, H + 4);
    ctx.lineTo(-6, H + 4);
    ctx.closePath();
    ctx.clip();
    ctx.globalAlpha = 0.96;

    // 逐行轻微横移：不换素材也能让静图有“水在喘气”的流动感。
    // 行高 8px，制造连续波纹；每行只画一条，1 秒转场的开销可以接受。
    const step = 10;
    for (let y = -step; y < H + step; y += step) {
      const wave = Math.sin(y * 0.021 + t * 1.55) * 12 + Math.sin(y * 0.0085 - t * 1.12) * 22;
      const srcY = Math.max(0, Math.min(vh - 1, (y - baseY) / scale));
      const srcH = Math.max(1, Math.min(vh - srcY, (step + 1) / scale));
      ctx.drawImage(el, 0, srcY, vw, srcH, baseX + wave, y, dw, step + 1);
    }
    ctx.filter = 'none';
    ctx.globalAlpha = 1;

    // 统一调成数据海的青绿：暗部压深，水面附近留一点光
    ctx.globalCompositeOperation = 'multiply';
    const tint = ctx.createLinearGradient(0, Math.max(0, ys[0] - 20), 0, H);
    tint.addColorStop(0, 'rgba(86,178,182,.42)');
    tint.addColorStop(0.24, 'rgba(30,112,126,.52)');
    tint.addColorStop(0.7, 'rgba(10,55,70,.66)');
    tint.addColorStop(1, 'rgba(4,28,40,.78)');
    ctx.fillStyle = tint;
    ctx.fillRect(-6, -6, W + 12, H + 12);
    ctx.globalCompositeOperation = 'screen';
    ctx.filter = 'brightness(1.55) contrast(1.45) saturate(.55)';
    ctx.globalAlpha = 0.2;
    ctx.drawImage(el, baseX - 26, baseY + 18, dw, dh);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    // 柔光层：把暗部的大块黑洞用邻近水色晕开，顺便制造一点水体透光
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.22;
    if (!soft.width) makeSoft();
    if (soft.width) ctx.drawImage(soft, baseX - 30, baseY - 20, dw + 60, dh + 40);
    ctx.globalAlpha = 1;

    // 环境光：从上方打下来的一层很淡的青蓝，让浪谷不至于黑成一块塑料
    ctx.globalCompositeOperation = 'screen';
    const env = ctx.createLinearGradient(0, Math.max(0, ys[0] - 40), W * 0.7, H);
    env.addColorStop(0, 'rgba(150,232,236,.13)');
    env.addColorStop(0.45, 'rgba(44,136,154,.07)');
    env.addColorStop(1, 'rgba(10,48,66,.035)');
    ctx.fillStyle = env;
    ctx.fillRect(-6, Math.max(0, ys[0] - 40), W + 12, H + 60);

    // 细碎高光：短、斜、随机，给水面一点高频反光，不要整张图一起平移
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 46; i += 1) {
      const hx = (i * 197 + Math.sin(t * 1.4 + i) * 33) % (W + 80) - 40;
      const hy = Math.max(40, ys[0] + 30) + ((i * 83 + t * 26) % Math.max(80, H - 40));
      const len = 3 + (i % 5) * 2;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + len, hy + len * 0.22);
      ctx.strokeStyle = 'rgba(218,255,252,.7)';
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    texture = 'image';
    return true;
  };

  const spawnSpray = (count, crest, gain) => {
    for (let i = 0; i < count; i += 1) {
      const x = Math.random() * W;
      spray.push({
        x,
        y: surfaceY(x, crest, performance.now() / 1000, gain) - 2,
        vx: (Math.random() - 0.5) * 0.17,
        vy: -(0.12 + Math.random() * 0.3),
        r: 0.7 + Math.random() * 1.8,
        life: 1,
        decay: 0.001 + Math.random() * 0.001,
      });
    }
  };

  const spawnBubbles = (count, crest, gain) => {
    for (let i = 0; i < count; i += 1) {
      const x = Math.random() * W;
      const y = surfaceY(x, crest, performance.now() / 1000, gain) + 30 + Math.random() * H * 0.5;
      bubbles.push({ x, y, vy: -(0.03 + Math.random() * 0.07), r: 0.9 + Math.random() * 2.3, life: 1, decay: 0.0006 + Math.random() * 0.0007 });
    }
  };

  /* 水面几何：每 6px 一个点，供水线与裁剪共用 */
  const walk = (crest, gain, t) => {
    const xs = [];
    const ys = [];
    for (let x = -6; x <= W + 6; x += 6) {
      xs.push(x);
      // 主波形之外再叠低频起伏和高频细纹：水线不是一条数学曲线，
      // 而是有大小不一的浪头、偶尔断开。clipPath 和画布共用这套采样。
      ys.push(
        surfaceY(x, crest, t, gain)
        + Math.sin(x * 0.0031 + t * 0.72) * 7
        + Math.sin(x * 0.0017 - t * 0.55) * 9
        + noise1(x * 0.085 + t * 2.1) * 2.2
      );
    }
    return { xs, ys };
  };

  const draw = (crest, gain, t, dt, opts = {}) => {
    if (!ctx) return;
    const reduced = !!opts.reduced;
    ctx.clearRect(0, 0, W, H);
    const { xs, ys } = walk(crest, gain, t);

    // 水线以下的整体：近水面透亮偏青，越深越暗越蓝
    const body = ctx.createLinearGradient(0, crest - 20, 0, Math.max(crest + 380, H));
    body.addColorStop(0, 'rgba(120,196,203,0.32)');
    body.addColorStop(0.12, 'rgba(44,124,140,0.68)');
    body.addColorStop(0.40, 'rgba(17,72,90,0.94)');
    body.addColorStop(1, 'rgba(6,30,42,0.985)');
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], ys[i]);
    ctx.lineTo(W + 6, H + 4);
    ctx.lineTo(-6, H + 4);
    ctx.closePath();
    ctx.fillStyle = body;
    ctx.fill();

    // 真实水面纹理；加载失败时保留上面的渐变兜底
    drawTextureBody(xs, ys, t);

    // 焦散：浅水下几道流动的光带（先画，会被泡沫盖住一部分）
    if (!reduced) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let b = 1; b <= 4; b += 1) {
        const off = b * (18 + 6 * Math.sin(t * 1.7 + b));
        ctx.beginPath();
        for (let i = 0; i < xs.length; i += 1) {
          const y = ys[i] + off + Math.sin(xs[i] * 0.011 + t * (1.1 + b * 0.4) + b) * (5 + b * 2);
          if (i === 0) ctx.moveTo(xs[i], y);
          else ctx.lineTo(xs[i], y);
        }
        ctx.lineWidth = Math.max(0.8, 2.4 - b * 0.35);
        ctx.strokeStyle = `rgba(186,244,238,${0.10 / b})`;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 水面亮带：贴着水线的一层高光，是「一块色板」变「水面」的关键
    const sheen = ctx.createLinearGradient(0, crest - 54, 0, crest + 30);
    sheen.addColorStop(0, 'rgba(214,246,246,0)');
    sheen.addColorStop(0.6, 'rgba(228,250,250,0.17)');
    sheen.addColorStop(1, 'rgba(176,232,236,0)');
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0] - 54);
    for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], ys[i] - 54);
    for (let i = xs.length - 1; i >= 0; i -= 1) ctx.lineTo(xs[i], ys[i] + 30);
    ctx.closePath();
    ctx.fillStyle = sheen;
    ctx.fill();

    // 水线下方一窄条暗面：真实水面在泡沫下面会先压暗，再进入水体
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], ys[i]);
    ctx.lineTo(W + 6, ys[ys.length - 1] + 10);
    ctx.lineTo(-6, ys[0] + 10);
    ctx.closePath();
    ctx.fillStyle = 'rgba(3,25,33,.22)';
    ctx.fill();

    // 浅水透明度：刚被水淹到的页面不该被一张完全不透明的照片盖死。
    // 水线以下 0–180px 逐渐恢复透明，让 .tide-water 的折射/模糊真的透出来；
    // 完全盖住时这段渐变已经在屏幕上方，不影响遮罩。
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const shallow = ctx.createLinearGradient(0, crest, 0, crest + 190);
    shallow.addColorStop(0, 'rgba(0,0,0,.42)');
    shallow.addColorStop(0.28, 'rgba(0,0,0,.22)');
    shallow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shallow;
    ctx.fillRect(-6, crest - 2, W + 12, 220);
    ctx.restore();

    // 泡沫：不是一条白线，而是水线附近一团厚薄不匀、带孔洞的泡沫。
    // 先铺一层很淡的雾状底，再叠噪声泡沫纹理，最后补几团柔和的泡沫块。
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], ys[i]);
    for (let i = xs.length - 1; i >= 0; i -= 1) {
      const n = noise1(xs[i] * 0.021 + t * 0.9);
      const thick = (5 + 11 * (0.5 + 0.5 * n)) * (0.58 + 0.42 * gain);
      ctx.lineTo(xs[i], ys[i] + thick);
    }
    ctx.closePath();
    ctx.clip();
    ctx.filter = 'blur(1.15px)';
    ctx.fillStyle = 'rgba(232,252,252,.28)';
    ctx.fillRect(-6, crest - 2, W + 12, 64);
    const pattern = ctx.createPattern(foamTexture, 'repeat');
    if (pattern) {
      ctx.translate(-(t * 7) % 256, (t * 2.2) % 256);
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = pattern;
      ctx.fillRect(-6, crest - 2, W + 12, 64);
    }
    ctx.restore();

    // 泡沫团：用柔边光斑而不是硬圆点，边缘会自然融进水面
    for (let i = 0; i < xs.length; i += 2) {
      const n = noise1(xs[i] * 0.047 - t * 1.35);
      if (n < 0.02) continue;
      const r = (1.7 + 7.5 * Math.abs(n)) * (0.7 + 0.3 * gain);
      const x = xs[i] + Math.sin(t * 1.1 + i) * 2;
      const y = ys[i] + 1.4 + 2.5 * Math.abs(n);
      ctx.globalAlpha = Math.min(0.85, 0.22 + 0.5 * Math.abs(n));
      ctx.drawImage(blob, x - r, y - r * 0.72, r * 2, r * 1.45);
    }
    ctx.globalAlpha = 1;

    // 水面高光：一条很淡的湿边，让水线有“张力”，不是白描边
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], ys[i]);
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = 'rgba(226,252,250,.32)';
    ctx.shadowColor = 'rgba(170,250,242,.65)';
    ctx.shadowBlur = 11;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 极少量贴水的白色泡沫丝，方向顺着水线
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 0.7;
    for (let i = 0; i < xs.length; i += 4) {
      const n = noise1(xs[i] * 0.09 - t * 2.1);
      if (n < 0.35) continue;
      ctx.beginPath();
      ctx.moveTo(xs[i], ys[i] + 1);
      ctx.lineTo(xs[i] + 5 + 6 * n, ys[i] + 2.4 + 2 * n);
      ctx.strokeStyle = 'rgba(250,255,255,.52)';
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 水线以上被打碎的水雾：真实水面涌上来时，浪尖会先溅出一层很薄的雾，
    // 让水线和网页之间不是一条干净的裁切线。画在 clip 外，才会盖到页面。
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < xs.length; i += 2) {
      const n = noise1(xs[i] * 0.036 + t * 1.7);
      if (n < -0.15) continue;
      const boost = Math.max(0, n);
      const r = (2.4 + 7.2 * boost) * (0.7 + 0.3 * gain);
      const x = xs[i] + Math.sin(t * 2 + i) * 2;
      const y = ys[i] - 1.6 - r * 0.3;
      ctx.globalAlpha = 0.07 + 0.12 * boost;
      ctx.drawImage(blob, x - r, y - r * 0.8, r * 2, r * 1.6);
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // 飞溅与水下的气泡
    if (!reduced) {
      for (let i = spray.length - 1; i >= 0; i -= 1) {
        const p = spray[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.0012 * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) {
          spray.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = 0.55 * p.life;
        ctx.drawImage(blob, p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4);
        ctx.globalAlpha = 1;
      }
      for (let i = bubbles.length - 1; i >= 0; i -= 1) {
        const b = bubbles[i];
        b.y += b.vy * dt;
        b.life -= b.decay * dt;
        if (b.life <= 0 || b.y < crest) {
          bubbles.splice(i, 1);
          continue;
        }
        const bx = b.x + Math.sin(b.y * 0.02 + t) * 1.5;
        ctx.beginPath();
        ctx.arc(bx, b.y, b.r, 0, TAU);
        ctx.fillStyle = `rgba(210,250,252,${0.06 * b.life})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(236,255,255,${0.26 * b.life})`;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
    canvas.dataset.texture = texture;
  };

  return {
    draw,
    spawnSpray,
    spawnBubbles,
    clipPath(crest, gain, t) {
      const { xs, ys } = walk(crest, gain, t);
      let d = '';
      for (let i = 0; i < xs.length; i += 1) {
        d += `${i === 0 ? 'M' : 'L'}${xs[i].toFixed(1)} ${ys[i].toFixed(1)} `;
      }
      return `polygon(${xs.map((x, i) => `${x.toFixed(1)}px ${ys[i].toFixed(1)}px`).join(', ')}, ${W + 6}px ${H}px, -6px ${H}px)`;
    },
    dispose() {
      window.removeEventListener('resize', resize);
    },
    size() {
      return { W, H };
    },
  };
}

/* 每一次 playWater 领一张票。中途来了新的转场（比如旧的鲸落潮还在涨，
   用户已经点了「开新的一段」），旧的那次必须立刻停下并且**不许再执行 during**——
   否则旧的一次会在盖住时把终幕重新放出来，把刚开的新一段又锁死。
   旧票作废后由它自己的 finally 收尾（隐藏转场层、放掉 tide-running）。 */
let waterTicket = 0;

/** 播一次水面转场；during 在「水已经完全盖住屏幕」时调用。 */
export async function playWater(opts = {}) {
  const refs = mountWater();
  const { tide, water, word } = refs;
  const reduced = opts.reduced ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const painter = makePainter(refs.foam);
  const { W, H } = painter.size();

  const riseMs = reduced ? RISE_REDUCED_MS : RISE_MS;
  const holdMs = reduced ? HOLD_REDUCED_MS : HOLD_MS;
  const drainMs = reduced ? DRAIN_REDUCED_MS : DRAIN_MS;
  const gainFull = reduced ? 0.45 : 1;
  const from = H + 80;
  const to = -Math.max(170, H * 0.26);

  const ticket = ++waterTicket;
  const alive = () => ticket === waterTicket;

  tide.hidden = false;
  tide.dataset.cover = '0';
  if (word) {
    word.textContent = opts.word || '';
    word.style.opacity = '0';
  }
  if (water) {
    water.style.opacity = '1';
    water.style.clipPath = `inset(${H}px 0 0 0)`;
    water.style.webkitClipPath = `inset(${H}px 0 0 0)`;
  }
  void tide.offsetHeight;

  const t0 = performance.now();
  let last = t0;
  let crest = from;

  const apply = (crestNow, gain, now) => {
    const t = now / 1000;
    const clip = painter.clipPath(crestNow, gain, t);
    if (water) {
      water.style.clipPath = clip;
      water.style.webkitClipPath = clip;
    }
    tide.style.setProperty('--tide-crest', `${Math.round(crestNow)}px`);
    // 完全盖住：平均水线已经高过屏幕顶（浪的最低点也在屏幕之上）
    tide.dataset.cover = crestNow <= -34 ? '1' : '0';
    if (word) word.style.opacity = String(clamp01((H * 0.18 - crestNow) / (H * 0.34)) * 0.95);
    painter.draw(crestNow, gain, t, Math.min(48, now - last), { reduced });
    last = now;
  };

  // 起：水从屏幕下方涌上来
  await new Promise((resolve) => {
    const tick = (now) => {
      if (!alive()) return resolve();
      const p = clamp01((now - t0) / riseMs);
      crest = from + (to - from) * easeSurge(p);
      const gain = gainFull * (1 - 0.3 * p);
      apply(crest, gain, now);
      if (!reduced && p < 1 && Math.random() < 0.28) painter.spawnSpray(1, crest, gain);
      if (p < 1) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });

  // 盖住的那一刻：换页/换背景/清空对话都发生在这段里，屏幕上只剩水和一行字
  if (!reduced) {
    painter.spawnSpray(12, to + 30, gainFull * 0.6);
    painter.spawnBubbles(18, to, gainFull * 0.6);
  }
  const holdT0 = performance.now();
  await new Promise((resolve) => {
    const tick = (now) => {
      if (!alive()) return resolve();
      const p = clamp01((now - holdT0) / holdMs);
      // 盖住之后水面还在轻轻地起伏，不是定格
      const ripple = reduced ? 0 : Math.sin((now - holdT0) / 420) * 3.4;
      apply(to + ripple, gainFull * 0.52, now);
      if (p < 1) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });

  // 只有还活着的那一次转场才有资格换页：被顶掉的那次拿着旧世界关进杯子
  if (alive()) {
    try {
      await opts.during?.();
    } catch (err) {
      console.error('[tide] during 失败', err);
    }
  }

  // 落：水退下去，露出新页面
  const drainT0 = performance.now();
  await new Promise((resolve) => {
    const tick = (now) => {
      if (!alive()) return resolve();
      const p = clamp01((now - drainT0) / drainMs);
      crest = to + (from + 60 - to) * easeDrain(p);
      const gain = gainFull * (0.55 + 0.9 * p);
      apply(crest, gain, now);
      if (!reduced && p < 0.7 && Math.random() < 0.25) painter.spawnSpray(1, crest, gain);
      if (p < 1) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });

  painter.dispose();
  // 被顶掉的那次不许清理现场——新的一次正等着用这层水和这块画布
  if (!alive()) return;

  tide.hidden = true;
  tide.dataset.cover = '0';
  tide.style.removeProperty('--tide-crest');
  if (water) {
    water.style.opacity = '0';
    water.style.clipPath = '';
    water.style.webkitClipPath = '';
  }
  if (word) {
    word.textContent = '';
    word.style.opacity = '0';
  }
  document.body.classList.remove('tide-running');
  await sleep(60);
}
