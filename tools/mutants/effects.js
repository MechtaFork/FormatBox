// Мутанты этапа 7б-в видеоредактора (эффекты, стикеры) - законы tests/core/effects.test.js, stickers.test.js
// и окна tests/web/effects.spec.js, stickers.spec.js
const T = 'tests/core/effects.test.js';
const TS = 'tests/core/stickers.test.js';
const X = 'web/core/effects.js';
const S = 'web/core/stickers.js';
const P = 'web/core/editplan.js';
const L = 'web/core/timeline.js';
export default [
  { name: 'fx: strength unbounded', file: X, from: '  for (const id of EFFECTS) { const k = Math.round(+e[id]); if (Number.isFinite(k) && k > 0) out[id] = clamp(k, 1, 100); }', to: '  for (const id of EFFECTS) { const k = Math.round(+e[id]); if (Number.isFinite(k) && k > 0) out[id] = k; }', test: T },
  { name: 'fx: zero keeps effect', file: X, from: '  if (Number.isFinite(v) && v > 0) e[id] = clamp(v, 1, 100); else delete e[id];', to: '  if (Number.isFinite(v)) e[id] = clamp(v, 1, 100); else delete e[id];', test: T },
  { name: 'fx: lock ignored', file: X, from: "  if (!EFFECTS.includes(id) || p.tracks?.find((t) => t.id === 'main')?.locked) return p;", to: '  if (!EFFECTS.includes(id)) return p;', test: T },
  { name: 'fx: blur sigma halved', file: X, from: 'export const blurSigma = (k, H) => (k / 100) * (H / 36);', to: 'export const blurSigma = (k, H) => (k / 100) * (H / 72);', test: T },
  { name: 'fx: glow without floor', file: X, from: 'export const glowK = (k) => Math.max(30, k);', to: 'export const glowK = (k) => k;', test: T },
  { name: 'fx: glow full opacity', file: X, from: 'blend=all_mode=screen:all_opacity=${r3(k / 100)}', to: 'blend=all_mode=screen:all_opacity=1', test: T },
  { name: 'fx: vignette squared', file: X, from: 'const c = Math.cos(vignetteAngle(k) * d); return c * c * c * c; };', to: 'const c = Math.cos(vignetteAngle(k) * d); return c * c; };', test: T },
  { name: 'fx: vignette in YUV', file: X, from: '`[${cur}]format=rgb24,vignette=', to: '`[${cur}]vignette=', test: T },
  { name: 'fx: pixel cell off', file: X, from: 'export const pixelCell = (k, H) => Math.max(2, Math.round(2 + (k / 100) * (H / 24)));', to: 'export const pixelCell = (k, H) => Math.max(2, Math.round(2 + (k / 100) * (H / 12)));', test: T },
  { name: 'fx: shake preview sign', file: X, from: 'return { dx: -a * Math.sin(t * 31), dy: -a * Math.cos(t * 27), z: 1 + 2 * a }; };', to: 'return { dx: a * Math.sin(t * 31), dy: a * Math.cos(t * 27), z: 1 + 2 * a }; };', test: T },
  { name: 'fx: vhs shift same way', file: X, from: 'rgbashift=rh=${-d}:bh=${d}', to: 'rgbashift=rh=${d}:bh=${-d}', test: T },
  { name: 'fx: grain doubled', file: X, from: 'export const grainAmp = (k) => Math.round(k * 0.4);', to: 'export const grainAmp = (k) => Math.round(k * 0.8);', test: T },
  { name: 'fx: preview grain full range', file: X, from: '    d[i] += 1.164 * y + 1.596 * v; d[i + 1] += 1.164 * y - 0.392 * u - 0.813 * v; d[i + 2] += 1.164 * y + 2.017 * u;', to: '    d[i] += y; d[i + 1] += y; d[i + 2] += y;', test: T },
  { name: 'fx: plan ignores effects', file: P, from: '    if (fxs) { graph[graph.length - 1]', to: '    if (false) { graph[graph.length - 1]', test: T },
  { name: 'fx: load drops effects', file: L, from: '    if (Object.keys(fx7).length) p =', to: '    if (false) p =', test: T },
  { name: 'stk: name keeps any color', file: S, from: "  const c = HEX.test(String(color).toLowerCase()) ? String(color).toLowerCase() : DEFAULT_COLOR;", to: '  const c = String(color);', test: TS },
  { name: 'stk: emoji with color accepted', file: S, from: "  if (isEmoji(m[1]) !== (m[2] === 'emoji')) return null;\n", to: '', test: TS },
  { name: 'stk: star inner radius', file: S, from: "    case 'star': return starPts(5, 0.46, 0.19);", to: "    case 'star': return starPts(5, 0.46, 0.6);", test: TS },
  { name: 'stk: heart lopsided', file: S, from: '[0.5 + (16 * Math.sin(t) ** 3) / 36,', to: '[0.5 + (16 * Math.sin(t) ** 3) / 36 + (Math.sin(t) > 0 ? 0.05 : 0),', test: TS },
  { name: 'stk: arrow points left', file: S, from: "    case 'arrow': return [[0.06, 0.38], [0.58, 0.38], [0.58, 0.18], [0.94, 0.5],", to: "    case 'arrow': return [[0.94, 0.38], [0.42, 0.38], [0.42, 0.18], [0.06, 0.5],", test: TS },
  { name: 'stk: bubble tail crossed', file: S, from: '[0.42, 0.7], [0.24, 0.9], [0.28, 0.7]', to: '[0.28, 0.7], [0.24, 0.9], [0.42, 0.7]', test: TS },
];

const E = 'web/app/editor.js';
export const windowMutants = [
  { name: 'fx win: preview ignores effects', file: E, from: '    if (!over && !noFx && m && FX.hasEffects(c)) {', to: '    if (false) {', app: 'tests/web/effects.spec.js', grep: 'ползунков' },
  { name: 'fx win: blur radius off', file: E, from: "        g.filter = `blur(${FX.blurSigma(id === 'blur' ? k : FX.glowK(k), H)}px)`;", to: "        g.filter = `blur(${FX.blurSigma(id === 'blur' ? k : FX.glowK(k), H) / 2}px)`;", app: 'tests/web/effects.spec.js', grep: 'ползунков' },
  { name: 'fx win: pixelate smooth', file: E, from: "        g.save(); g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'copy';", to: "        g.save(); g.globalCompositeOperation = 'copy';", app: 'tests/web/effects.spec.js', grep: 'ползунков' },
  { name: 'fx win: shake fixed', file: E, from: "      applyEffects(g, W, H, c, KF.localOf(c, srcT) ?? 0);", to: '      applyEffects(g, W, H, c, 0);', app: 'tests/web/effects.spec.js', grep: 'ползунков' },
  { name: 'fx win: slider commits twice', file: E, from: '    const commit = (v) => { if (v === last) return; last = v; fn(v, false); };', to: '    const commit = (v) => { last = v; fn(v, false); };', app: 'tests/web/effects.spec.js', grep: 'ползунков' },
  { name: 'stk win: color swatch closes picker', file: E, from: "if (!stickerBox.hidden && !path.includes(stickerBox) && !path.includes($('#edAddSticker'))) {", to: "if (!stickerBox.hidden && !stickerBox.contains(e.target) && !path.includes($('#edAddSticker'))) {", app: 'tests/web/stickers.spec.js', grep: 'окно над кнопкой' },
  { name: 'stk win: shape ignores color', file: E, from: '    g.fillStyle = color; g.fill();', to: "    g.fillStyle = '#ffd60a'; g.fill();", app: 'tests/web/stickers.spec.js', grep: 'окно над кнопкой' },
  { name: 'stk win: not restored on open', file: E, from: '      const p = await restoreStickers(T.loadProject(await f.text()));', to: '      const p = T.loadProject(await f.text());', app: 'tests/web/stickers.spec.js', grep: 'сохранить, открыть' },
  { name: 'stk win: recolor ignored', file: E, from: "      if (stk && stk.color) box.append(field('ed.stickerColor', swatches(stk.color, (c) => recolorSticker(it, c), 'sticker')));", to: "      if (stk && stk.color) box.append(field('ed.stickerColor', swatches(stk.color, () => {}, 'sticker')));", app: 'tests/web/stickers.spec.js', grep: 'окно над кнопкой' },
];
