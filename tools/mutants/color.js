// Мутанты этапа 5 видеоредактора (цвет) - законы tests/core/color.test.js и окна tests/web/color.spec.js
const T = 'tests/core/color.test.js';
const C = 'web/core/color.js';
const P = 'web/core/editplan.js';
const L = 'web/core/timeline.js';
const K = 'web/core/tracks.js';
export default [
  { name: 'color: saturation ignored', file: C, from: '  const k = Math.max(0, 1 + e.sat / 100);', to: '  const k = 1;', test: T },
  { name: 'color: gray by average', file: C, from: '  const w = [0.299, 0.587, 0.114];', to: '  const w = [0.333, 0.333, 0.334];', test: T },
  { name: 'color: warm makes red colder', file: C, from: 'const gain = ch === 0 ? 1 + (0.2 * e.temp) / 100', to: 'const gain = ch === 0 ? 1 - (0.2 * e.temp) / 100', test: T },
  { name: 'color: tint ignored on green', file: C, from: ': 1 - (0.12 * e.tint) / 100;', to: ': 1;', test: T },
  { name: 'color: contrast ignored', file: C, from: 'C: r6(Math.max(0, 1 + e.contrast / 100))', to: 'C: 1', test: T },
  { name: 'color: shadows unbounded', file: C, from: 'S: r6(clamp((0.8 * e.shadows) / 100, -0.8, 0.8))', to: 'S: r6((1.6 * e.shadows) / 100)', test: T },
  { name: 'color: preview tone not rounded', file: C, from: '    return clamp(Math.floor((x + S * x * (1 - x) * (1 - x) + H * x * x * (1 - x)) * 255 + 0.5), 0, 255);', to: '    return clamp(Math.floor((x + S * x * (1 - x) * (1 - x) + H * x * x * (1 - x)) * 255), 0, 255);', test: T },
  { name: 'color: expr without channel gain', file: C, from: 'return `st(0,clip(((val/255)*${G}+${B}-0.5)', to: 'return `st(0,clip(((val/255)+${B}-0.5)', test: T },
  { name: 'color: filter strength ignored', file: C, from: '(f ? ((PRESETS[f.id][k] || 0) * f.k) / 100 : 0)', to: '(f ? (PRESETS[f.id][k] || 0) : 0)', test: T },
  { name: 'color: LUT not counted as color', file: C, from: 'export const isPlainColor = (p, c) => isPlainTone(effective(c)) && !lutOf(p, c);', to: 'export const isPlainColor = (p, c) => isPlainTone(effective(c));', test: T },
  { name: 'color: LUT at strength 0 still used', file: C, from: ' && c.lut.k > 0 ? c.lut : null);', to: ' ? c.lut : null);', test: T },
  { name: 'color: cube read with blue fastest', file: C, from: '  const at = (ri, gi, bi, c) => table[((bi * size + gi) * size + ri) * 3 + c];', to: '  const at = (ri, gi, bi, c) => table[((ri * size + gi) * size + bi) * 3 + c];', test: T },
  { name: 'color: cube count unchecked', file: C, from: '  if (!table || n !== size * size * size ||', to: '  if (!table ||', test: T },
  { name: 'color: 1D LUT accepted', file: C, from: "    if (head === 'LUT_1D_SIZE') throw new Error('bad-lut');\n", to: '', test: T },
  { name: 'color: cube domain ignored', file: C, from: '  for (let i = 0; i < table.length; i++) { const c = i % 3; table[i] = clamp((table[i] - dmin[c]) / (dmax[c] - dmin[c]), 0, 1); }', to: '  for (let i = 0; i < table.length; i++) table[i] = clamp(table[i], 0, 1);', test: T },
  { name: 'color: LUT strength ignored', file: C, from: '    for (let i = 0; i < 3; i++) out[n + i] = id[i] + (table[n + i] - id[i]) * (k / 100);', to: '    for (let i = 0; i < 3; i++) out[n + i] = table[n + i];', test: T },
  { name: 'color: cube written rough', file: C, from: '  for (let n = 0; n < table.length; n += 3) lines.push(`${table[n].toFixed(6)}', to: '  for (let n = 0; n < table.length; n += 3) lines.push(`${table[n].toFixed(1)}', test: T },
  { name: 'color: plan without saturation', file: C, from: '  if (e.sat !== 0) {\n    const m = satMatrix(e);', to: '  if (false) {\n    const m = satMatrix(e);', test: T },
  { name: 'color: plan without tone', file: C, from: "  if (!isPlainTone({ ...e, sat: 0 })) out.push(`lutrgb=", to: '  if (false) out.push(`lutrgb=', test: T },
  { name: 'color: plan without LUT', file: C, from: '  if (lutOf(p, c)) out.push(`lut3d=', to: '  if (false) out.push(`lut3d=', test: T },
  { name: 'color: one LUT file name for all', file: C, from: "export const lutName = (items, k) => `lut${items === 'video' ? 'v' : 'o'}${k}.cube`;", to: 'export const lutName = (items, k) => `lut${k}.cube`;', test: T },
  { name: 'color: plan main color dropped', file: P, from: '    if (col) { graph.push(`[${src}]${col}[vc${k}]`); src = `vc${k}`; }', to: '    if (false) { graph.push(`[${src}]${col}[vc${k}]`); src = `vc${k}`; }', test: T },
  { name: 'color: plan overlay color dropped', file: P, from: " + (col ? `,${col},format=yuva420p` : '');", to: " + '';", test: T },
  { name: 'color: load drops LUTs', file: L, from: '  if (Object.keys(luts).length) p = { ...p, luts };\n', to: '', test: T },
  { name: 'color: load drops main color', file: L, from: '    p = { ...p, video: p.video.map((v) => (v.id === id ? { ...v, ...cleanClipColor(c, luts) } : v)) };\n', to: '', test: T },
  { name: 'color: load drops overlay color', file: L, from: ' ...fxOf(o, true), ...cleanClipColor(o, q.luts || {}),', to: ' ...fxOf(o, true),', test: T },
  { name: 'color: freeze loses color', file: K, from: ', ...pickColor(c) };', to: ' };', test: T },
  { name: 'color: edit ignores lock', file: C, from: '  if (!c || lockedItem(p, items, id)) return p;\n  const n = fn({ ...c });', to: '  if (!c) return p;\n  const n = fn({ ...c });', test: T },
  { name: 'color: same LUT twice', file: C, from: '  if (same) return { project: p, id: same };\n', to: '', test: T },
  { name: 'color: broken LUT from file kept', file: C, from: '    try { parsed(l.text); out[id] =', to: '    try { out[id] =', test: T },
  { name: 'color: filter strength unbounded', file: C, from: "filter: PRESETS[fid] ? { id: fid, k: clamp(Math.round(fin(+k) ? +k : 100), 0, 100) } : null", to: "filter: PRESETS[fid] ? { id: fid, k: Math.round(+k) } : null", test: T },
];

const E = 'web/app/editor.js';
const app = 'tests/web/color.spec.js';
export const windowMutants = [
  { name: 'color win: preview ignores color', file: E, from: '    const colored = Boolean(m) && !COL.isPlainColor(P(), c);', to: '    const colored = false;', app, grep: 'Чёрно-белый' },
  { name: 'color win: pixels not processed', file: E, from: ' COL.applyPixels(d.data, P(), c);', to: '', app, grep: 'Чёрно-белый' },
  { name: 'color win: only left half colored', file: E, from: 'x1 = Math.min(W, Math.ceil(ccx + hw))', to: 'x1 = Math.min(W, Math.ceil(ccx))', app, grep: 'Чёрно-белый' },
  { name: 'color win: slider commits every move', file: E, from: "    rng.addEventListener('input', () => { num.value = rng.value; fn(+rng.value, true); });", to: "    rng.addEventListener('input', () => { num.value = rng.value; fn(+rng.value, false); });", app, grep: 'Яркость' },
  { name: 'color win: slider change lost after live', file: E, from: '{ h = { ...h, present: p0 }; apply(next); } };', to: '{ apply(next); } };', app, grep: 'Яркость' },
  { name: 'color win: LUT not set on clip', file: E, from: '      apply(COL.setLut(project, s.track, s.id, id, 100));', to: '      apply(project);', app, grep: 'обратный LUT' },
  { name: 'color win: export without LUT files', file: E, from: '      for (const f of COL.lutFiles(q)) files.push(', to: '      for (const f of []) files.push(', app, grep: 'ffmpeg.wasm' },
  { name: 'color win: reset does nothing', file: E, from: "const rs = actBtn('ed.colorReset', () => apply(COL.resetColor(P(), items, id)));", to: "const rs = actBtn('ed.colorReset', () => apply(P()));", app, grep: 'Чёрно-белый' },
];
