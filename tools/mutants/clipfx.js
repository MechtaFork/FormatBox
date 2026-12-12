// Мутанты этапа 3 видеоредактора (клип) - законы tests/core/clipfx.test.js
const T = 'tests/core/clipfx.test.js';
const F = 'web/core/clipfx.js';
const K = 'web/core/tracks.js';
const P = 'web/core/editplan.js';
const L = 'web/core/timeline.js';
export default [
  { name: 'clipfx: curve ignored in length', file: L, from: 'export const clipLen = (c) => ((c.out - c.in) / c.speed) * curveFactor(c.curve);', to: 'export const clipLen = (c) => (c.out - c.in) / c.speed;', test: T },
  { name: 'clipfx: curve factor is mean speed', file: F, from: 'return m ? m.reduce((s, v) => s + 1 / v, 0) / m.length : 1;', to: 'return m ? m.length / m.reduce((s, v) => s + v, 0) : 1;', test: T },
  { name: 'clipfx: last segment short', file: F, from: 'to: i === m.length - 1 ? c.out : c.in + (i + 1) * step', to: 'to: c.in + (i + 1) * step * 0.99', test: T },
  { name: 'clipfx: reverse ignored in time', file: F, from: '  return fx(c).reverse ? c.in + c.out - src : src;', to: '  return src;', test: T },
  { name: 'clipfx: freeze moves', file: F, from: "  if (c.kind === 'freeze') return c.at ?? c.in;\n", to: '', test: T },
  { name: 'clipfx: rotation not a multiple of 90', file: F, from: "const r = ((Math.round(num(patch.rot, 0) / 90) * 90) % 360 + 360) % 360; n.rot = r;", to: 'n.rot = num(patch.rot, 0);', test: T },
  { name: 'clipfx: crop not limited', file: F, from: 'cr[k] = clamp(num(patch.crop[k], 0), 0, CROP_MAX);', to: 'cr[k] = num(patch.crop[k], 0);', test: T },
  { name: 'clipfx: blend any string', file: F, from: "n.blend = BLENDS.includes(patch.blend) ? patch.blend : 'normal';", to: 'n.blend = patch.blend;', test: T },
  { name: 'clipfx: key color unchecked', file: F, from: "n.key = k && /^#[0-9a-f]{6}$/i.test(k.color || '') ?", to: 'n.key = k ?', test: T },
  { name: 'clipfx: rect ignores rotation', file: F, from: '  if (f.rot === 90 || f.rot === 270) [cw, ch] = [ch, cw];\n', to: '', test: T },
  { name: 'clipfx: rect ignores crop', file: F, from: 'let cw = iw * (1 - f.crop.l - f.crop.r), ch = ih * (1 - f.crop.t - f.crop.b);', to: 'let cw = iw, ch = ih;', test: T },
  { name: 'clipfx: 270 as 90', file: F, from: "  else if (f.rot === 270) out.push('transpose=2');", to: "  else if (f.rot === 270) out.push('transpose=1');", test: T },
  { name: 'clipfx: setFx ignores lock', file: K, from: "  if (!['video', 'overlay'].includes(items) || isLocked(p, items, id)) return p;", to: "  if (!['video', 'overlay'].includes(items)) return p;", test: T },
  { name: 'clipfx: photo gets reverse', file: K, from: "  if (c.kind !== 'video') { delete allowed.reverse; delete allowed.curve; }", to: '', test: T },
  { name: 'clipfx: detach of reversed clip', file: K, from: ' || fx(c).reverse || fx(c).curve || isLocked(p, items, id)) return p;', to: ' || isLocked(p, items, id)) return p;', test: T },
  { name: 'clipfx: duplicate at the end of main', file: K, from: '    video.splice(i + 1, 0, copy);', to: '    video.push(copy);', test: T },
  { name: 'clipfx: duplicate text keeps old end', file: K, from: "  if (items === 'text') copy.end = copy.start + len;\n", to: '', test: T },
  { name: 'clipfx: freeze frame from clip start', file: K, from: '  const at = f && f.a.id === c.id ? f.aT : srcAt(c, t - l[i].start);', to: '  const at = c.in;', test: T },
  { name: 'clipfx: freeze not split', file: K, from: '    video.splice(i, 1, left, frz, right);', to: '    video.splice(i + 1, 0, frz);', test: T },
  { name: 'clipfx: plan without reverse', file: P, from: "  const rev = fx(c).reverse ? ',reverse' : '';", to: "  const rev = '';", test: T },
  { name: 'clipfx: plan curve as one piece', file: P, from: '  if (segs.length === 1) {\n    graph.push(`[${i}:v]trim', to: '  if (true) {\n    graph.push(`[${i}:v]trim', test: T },
  { name: 'clipfx: plan blend ignored', file: P, from: '  const mode = BLEND_FF[f.blend];', to: '  const mode = null;', test: T },
  { name: 'clipfx: plan chroma key ignored', file: P, from: "      const key = (f.key ? `,chromakey=${keyColor(f.key)}:${r3(f.key.sim)}:${r3(f.key.soft)}` : '')", to: "      const key = ('')", test: T },
  { name: 'clipfx: load drops clip fx', file: L, from: '    p = { ...p, video: p.video.map((v) => (v.id === id ? { ...v, ...fxOf(c) } : v)) };\n', to: '', test: T },
  { name: 'clipfx: load drops freeze', file: L, from: "    if (c.kind === 'freeze') p = { ...p, video:", to: "    if (false) p = { ...p, video:", test: T },
];

const E = 'web/app/editor.js';
const app = 'tests/web/clipfx.spec.js';
export const windowMutants = [
  { name: 'clipfx win: preview drag ignored', file: E, from: "      next = movePlace(p0, hit, { x: s0.x + (qx - px) / canvas.width, y: s0.y + (qy - py) / canvas.height });", to: '      next = p0;', app, grep: 'тянется мышью' },
  { name: 'clipfx win: wheel does not scale', file: E, from: "    apply(movePlace(P(), s, { scale: Math.round(cur * (e.deltaY < 0 ? 1.05 : 1 / 1.05) * 1000) / 1000 }));", to: '', app, grep: 'тянется мышью' },
  { name: 'clipfx win: drag commits every move', file: E, from: "      h = { ...h, present: next };\n      draw();\n    };\n    const up = () => {\n      canvas.removeEventListener", to: "      apply(next);\n    };\n    const up = () => {\n      canvas.removeEventListener", app, grep: 'тянется мышью' },
  { name: 'clipfx win: flip not drawn', file: E, from: '    g.scale(f.flipH ? -1 : 1, f.flipV ? -1 : 1);', to: '    g.scale(1, f.flipV ? -1 : 1);', app, grep: 'отражение' },
  { name: 'clipfx win: chroma key not drawn', file: E, from: '    if (over && f.key) {', to: '    if (false) {', app, grep: 'хромакей' },
  { name: 'clipfx win: freeze at clip start', file: E, from: "b('ed.freeze', () => apply(K.freezeAt(p, time)));", to: "b('ed.freeze', () => apply(K.freezeAt(p, 0)));", app, grep: 'Повтор' },
];
