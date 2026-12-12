// Мутанты «Кадр по человеку» - законы tests/core/reframe.test.js и tests/app/reframe.spec.js (ПК, настоящая u2netp)
const C = 'web/core/reframe.js', tc = 'tests/core/reframe.test.js', E = 'web/app/editor.js';
export default [
  { name: 'rf: weak pixels counted', file: C, from: 'if (m < 32) continue;', to: 'if (m < 0) continue;', test: tc },
  { name: 'rf: no empty check', file: C, from: '  return area < MASK_MIN ? null : { u: sx / s / w, v: sy / s / h, area };', to: '  return s ? { u: sx / s / w, v: sy / s / h, area } : null;', test: tc },
  { name: 'rf: gap to middle', file: C, from: '  const filled = points.map((p) => (prev = p || prev));', to: "  const filled = points.map((p) => p || { u: 0.5, v: 0.5 });", test: tc },
  { name: 'rf: no smoothing', file: C, from: '    for (let k = Math.max(0, i - smooth); k <= Math.min(filled.length - 1, i + smooth); k++)', to: '    for (let k = i; k <= i; k++)', test: tc },
  { name: 'rf: no speed limit', file: C, from: '    const cl = (a, b) => Math.max(a - lim, Math.min(a + lim, b));', to: '    const cl = (a, b) => b;', test: tc },
  { name: 'rf: holes at edge', file: C, from: '  return { x: clampC(cx, w, W) / W, y: clampC(cy, h, H) / H };', to: '  return { x: cx / W, y: cy / H };', test: tc },
  { name: 'rf: follows the wrong way', file: C, from: '  const cx = W / 2 + (0.5 - u) * w, cy = H / 2 + (0.5 - v) * h;', to: '  const cx = W / 2 + (u - 0.5) * w, cy = H / 2 + (v - 0.5) * h;', test: tc },
  { name: 'rf: fit not cover', file: C, from: 'export function coverScale(iw, ih, W, H) { return Math.max(W / iw, H / ih) / Math.min(W / iw, H / ih); }', to: 'export function coverScale() { return 1; }', test: tc },
  { name: 'rf: clip x clamp 0..1', file: 'web/core/clipfx.js', from: "  if ('x' in patch) n.x = clamp(num(patch.x, f.x), -1, 2);", to: "  if ('x' in patch) n.x = num(patch.x, f.x);", test: 'tests/core/clipfx.test.js' },
];
const pc = 'tests/app/reframe.spec.js', pcCfg = 'playwright.app.config.js';
export const windowMutants = [
  { name: 'rf pc: stays 16:9', file: E, from: "      if (q.aspect === '16:9' || !q.aspect) q = T.setAspect(q, '9:16');", to: '', app: pc, config: pcCfg, grep: 'Кадр по человеку' },
  { name: 'rf pc: one frame only', file: E, from: '        await seekTo(el, F.srcAt(it, tl));', to: '        await seekTo(el, F.srcAt(it, 0));', app: pc, config: pcCfg, grep: 'Кадр по человеку' },
  { name: 'rf pc: keys not set', file: E, from: "      for (const k of rf.keys) { q = KF.setKey(q, 'video', it.id, 'x', k.t, k.x); q = KF.setKey(q, 'video', it.id, 'y', k.t, k.y); }", to: '', app: pc, config: pcCfg, grep: 'Кадр по человеку' },
];
