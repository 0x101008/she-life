/**
 * 水面几何：水线形状和缓动。
 *
 * 单独抽出来，因为 verify/ 里的探针要在 node 里算同一个水线——
 * 如果转场里的浪和探针里的浪不是一条线，探针就是在测一个不存在的东西。
 */

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * 三重正弦叠加。为什么不是一条随机曲线：
 * 纯随机（噪声）抖动出来的水线看起来像毛刺，不像水；
 * 三组不同波长、不同速度、其中一组反向传播的正弦叠起来，才有「涌」的感觉——
 * 长波慢慢往后退、中浪往前推、细碎的在上面跳。
 * 波长按 6px 采样也能保持光滑（最小的 k=0.0438 对应约 143px 一个周期）。
 */
export const WAVES = [
  { k: 0.0061, amp: 15.5, speed: 1.31, phase: 0.0 },
  { k: 0.0172, amp: 6.2, speed: -1.87, phase: 1.7 },
  { k: 0.0438, amp: 2.3, speed: 2.63, phase: 3.4 },
];

/** 水线在屏幕 x 处的 y 坐标（px）。crest 是平均水线，gain 是浪幅系数。 */
export function surfaceY(x, crest, t, gain = 1) {
  let y = crest;
  for (const w of WAVES) {
    y += Math.sin(x * w.k + t * w.speed + w.phase) * w.amp * gain;
  }
  return y;
}

/** 涌上来：开头快、后面放缓，像被一整片水推上来。 */
export const easeSurge = (p) => 1 - Math.pow(1 - clamp01(p), 2.1);

/** 退下去：先慢后快，水像是被抽走。 */
export const easeDrain = (p) => Math.pow(clamp01(p), 1.6);

/** 平均水线在进度 p 时的位置（px），从 from 到 to。 */
export function crestAt(p, from, to, draining = false) {
  return draining ? to + (from - to) * easeDrain(p) : from + (to - from) * easeSurge(p);
}
