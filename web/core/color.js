// Видеоредактор, этап 5: цвет. Ядро без окна - одна и та же математика для просмотра (applyPixels по точкам холста)
// и для экспорта (фильтры ffmpeg: colorchannelmixer -> lutrgb -> lut3d).
//
// Поля клипа (главного и «поверх»): color = { bright, contrast, sat, temp, tint, shadows, highlights } (-100..100,
// только не нули), filter = { id, k } - набор с силой k 0..100 (его числа складываются с ручными), lut = { id, k } -
// LUT .cube из проекта (p.luts[id] = { name, text }), сила k 0..100 (таблица смешивается с «ничего не меняет»).
// Порядок: насыщенность (матрица по яркости) -> тон: температура, оттенок, яркость, контраст, тени, света
// (по каналу, 8 бит) -> LUT (трилинейно).

export const ADJ = ['bright', 'contrast', 'sat', 'temp', 'tint', 'shadows', 'highlights'];
export const ADJ_MAX = 100;
export const EFF_MAX = 200;                    // ручные + набор вместе
export const LUT_MAX = 65;                      // самый большой LUT_3D_SIZE
export const PRESETS = {
  vivid: { sat: 35, contrast: 15 },
  warm: { temp: 45, sat: 10 },
  cool: { temp: -45, tint: -5 },
  bw: { sat: -100 },
  noir: { sat: -100, contrast: 45, shadows: -20 },
  sepia: { sat: -100, temp: 60, tint: 15, contrast: -5 },
  vintage: { sat: -35, contrast: -20, temp: 25, shadows: 25, bright: 4 },
  film: { contrast: 20, sat: -15, temp: -12, highlights: -25, shadows: 15 },
  fade: { contrast: -40, shadows: 40, sat: -20 },
  sunset: { temp: 70, tint: 25, sat: 20 },
  mint: { temp: -30, tint: -25, bright: 5 },
  pastel: { contrast: -30, bright: 10, sat: -25, highlights: 20 },
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fin = (v) => Number.isFinite(v);
// коэффициенты - с 6 знаками: то же число попадает и в выражение ffmpeg, и в расчёт просмотра
const r6 = (v) => Number((Math.round(v * 1e6) / 1e6).toFixed(6));

// ---------- числа клипа ----------
export function cleanColor(c) {
  const out = {};
  for (const k of ADJ) { const v = Math.round(+(c && c[k])); if (fin(v) && v !== 0) out[k] = clamp(v, -ADJ_MAX, ADJ_MAX); }
  return out;
}
// Итог: ручные + набор x силу
export function effective(c) {
  const e = {};
  const f = c.filter && PRESETS[c.filter.id] ? c.filter : null;
  for (const k of ADJ) e[k] = clamp((c.color?.[k] || 0) + (f ? ((PRESETS[f.id][k] || 0) * f.k) / 100 : 0), -EFF_MAX, EFF_MAX);
  return e;
}
const lutOf = (p, c) => (c.lut && p && p.luts && p.luts[c.lut.id] && c.lut.k > 0 ? c.lut : null);
export const isPlainTone = (e) => ADJ.every((k) => e[k] === 0);
export const isPlainColor = (p, c) => isPlainTone(effective(c)) && !lutOf(p, c);

// ---------- насыщенность: матрица 3x3 по яркости (BT.601) ----------
export function satMatrix(e) {
  const k = Math.max(0, 1 + e.sat / 100);
  const w = [0.299, 0.587, 0.114];
  return [0, 1, 2].map((o) => [0, 1, 2].map((i) => r6(w[i] * (1 - k) + (i === o ? k : 0))));
}

// ---------- тон по каналу (8 бит -> 8 бит) ----------
// x = v/255; x*усиление канала + яркость; контраст вокруг 0,5; в [0, 1]; тени x(1-x)^2, света x^2(1-x).
// Тени и света не сильнее 0,8: кривая не идёт назад (светлее на входе - не темнее на выходе)
export function toneCoef(e, ch) {
  const gain = ch === 0 ? 1 + (0.2 * e.temp) / 100 + (0.06 * e.tint) / 100 : ch === 2 ? 1 - (0.2 * e.temp) / 100 + (0.06 * e.tint) / 100 : 1 - (0.12 * e.tint) / 100;
  return { G: r6(Math.max(0, gain)), B: r6((0.25 * e.bright) / 100), C: r6(Math.max(0, 1 + e.contrast / 100)), S: r6(clamp((0.8 * e.shadows) / 100, -0.8, 0.8)), H: r6(clamp((0.8 * e.highlights) / 100, -0.8, 0.8)) };
}
export function toneFn(e, ch) {
  const { G, B, C, S, H } = toneCoef(e, ch);
  return (v) => {
    const x = clamp(((v / 255) * G + B - 0.5) * C + 0.5, 0, 1);
    return clamp(Math.floor((x + S * x * (1 - x) * (1 - x) + H * x * x * (1 - x)) * 255 + 0.5), 0, 255);
  };
}
// То же выражением lutrgb (переменная val - 0..255): те же действия в том же порядке
export function toneExpr(e, ch) {
  const { G, B, C, S, H } = toneCoef(e, ch);
  return `st(0,clip(((val/255)*${G}+${B}-0.5)*${C}+0.5,0,1));clip(floor((ld(0)+${S}*ld(0)*(1-ld(0))*(1-ld(0))+${H}*ld(0)*ld(0)*(1-ld(0)))*255+0.5),0,255)`;
}

// ---------- LUT .cube ----------
// { size, table: Float32Array size^3*3 (r меняется быстрее всех), name } или ошибка 'bad-lut'
export function parseCube(text) {
  if (typeof text !== 'string' || text.length > 20e6) throw new Error('bad-lut');
  let size = 0, dmin = [0, 0, 0], dmax = [1, 1, 1], n = 0, table = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const w = line.split(/\s+/);
    const head = w[0].toUpperCase();
    if (head === 'TITLE') continue;
    if (head === 'LUT_1D_SIZE') throw new Error('bad-lut');
    if (head === 'LUT_3D_SIZE') { size = +w[1]; if (!(Number.isInteger(size) && size >= 2 && size <= LUT_MAX)) throw new Error('bad-lut'); table = new Float32Array(size * size * size * 3); continue; }
    if (head === 'DOMAIN_MIN') { dmin = w.slice(1, 4).map(Number); continue; }
    if (head === 'DOMAIN_MAX') { dmax = w.slice(1, 4).map(Number); continue; }
    if (!table || w.length < 3) throw new Error('bad-lut');
    if (n >= size * size * size) throw new Error('bad-lut');
    for (let i = 0; i < 3; i++) { const v = +w[i]; if (!fin(v)) throw new Error('bad-lut'); table[n * 3 + i] = v; }
    n++;
  }
  if (!table || n !== size * size * size || ![...dmin, ...dmax].every(fin) || dmin.some((v, i) => !(dmax[i] > v))) throw new Error('bad-lut');
  // область не 0..1 - приводим к 0..1 (ffmpeg lut3d понимает DOMAIN_*, а мы пишем ему уже приведённую)
  for (let i = 0; i < table.length; i++) { const c = i % 3; table[i] = clamp((table[i] - dmin[c]) / (dmax[c] - dmin[c]), 0, 1); }
  return { size, table };
}
const cache = new Map();
function parsed(text) {
  let v = cache.get(text);
  if (!v) { v = parseCube(text); if (cache.size > 16) cache.clear(); cache.set(text, v); }
  return v;
}
// Таблица с силой k: «ничего не меняет» + (LUT - «ничего») * k / 100
export function lutTable(text, k) {
  const { size, table } = parsed(text);
  if (k >= 100) return { size, table };
  const out = new Float32Array(table.length);
  const s = size - 1;
  for (let b = 0, n = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++, n += 3) {
    const id = [r / s, g / s, b / s];
    for (let i = 0; i < 3; i++) out[n + i] = id[i] + (table[n + i] - id[i]) * (k / 100);
  }
  return { size, table: out };
}
// Трилинейно (как lut3d interp=trilinear); rgb - 0..1
export function lutAt({ size, table }, r, g, b) {
  const s = size - 1;
  const f = [clamp(r, 0, 1) * s, clamp(g, 0, 1) * s, clamp(b, 0, 1) * s];
  const i0 = f.map((x) => Math.min(s - 1, Math.floor(x)));
  const d = f.map((x, i) => x - i0[i]);
  const at = (ri, gi, bi, c) => table[((bi * size + gi) * size + ri) * 3 + c];
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const c00 = at(i0[0], i0[1], i0[2], c) * (1 - d[0]) + at(i0[0] + 1, i0[1], i0[2], c) * d[0];
    const c10 = at(i0[0], i0[1] + 1, i0[2], c) * (1 - d[0]) + at(i0[0] + 1, i0[1] + 1, i0[2], c) * d[0];
    const c01 = at(i0[0], i0[1], i0[2] + 1, c) * (1 - d[0]) + at(i0[0] + 1, i0[1], i0[2] + 1, c) * d[0];
    const c11 = at(i0[0], i0[1] + 1, i0[2] + 1, c) * (1 - d[0]) + at(i0[0] + 1, i0[1] + 1, i0[2] + 1, c) * d[0];
    out[c] = (c00 * (1 - d[1]) + c10 * d[1]) * (1 - d[2]) + (c01 * (1 - d[1]) + c11 * d[1]) * d[2];
  }
  return out;
}
export function cubeText({ size, table }) {
  const lines = [`LUT_3D_SIZE ${size}`];
  for (let n = 0; n < table.length; n += 3) lines.push(`${table[n].toFixed(6)} ${table[n + 1].toFixed(6)} ${table[n + 2].toFixed(6)}`);
  return lines.join('\n') + '\n';
}

// ---------- просмотр: точки RGBA на месте ----------
// таблицы для просмотра - один раз на набор чисел (кадр за кадром не пересчитывать)
const toneCache = new Map();
const lutCache = new WeakMap();
function tables(e) {
  const key = JSON.stringify(e);
  let t = toneCache.get(key);
  if (!t) {
    // как colorchannelmixer: целые доли каждого слагаемого (lrint), сумма в 0..255
    const mt = satMatrix(e).map((row) => row.map((k) => Int16Array.from({ length: 256 }, (_, v) => Math.round(v * k))));
    const tone = [0, 1, 2].map((ch) => Uint8Array.from({ length: 256 }, (_, v) => toneFn(e, ch)(v)));
    t = { mt, tone };
    if (toneCache.size > 32) toneCache.clear();
    toneCache.set(key, t);
  }
  return t;
}
function lutFor(entry, k) {
  let m = lutCache.get(entry);
  if (!m) { m = new Map(); lutCache.set(entry, m); }
  if (!m.has(k)) m.set(k, lutTable(entry.text, k));
  return m.get(k);
}
export function pixelFn(p, c) {
  const e = effective(c);
  const plainSat = e.sat === 0;
  const { mt, tone } = tables(e);
  const lr = lutOf(p, c);
  const lut = lr ? lutFor(p.luts[lr.id], lr.k) : null;
  return (r, g, b) => {
    let x = [r, g, b];
    if (!plainSat) x = [0, 1, 2].map((o) => clamp(mt[o][0][x[0]] + mt[o][1][x[1]] + mt[o][2][x[2]], 0, 255));
    x = [tone[0][x[0]], tone[1][x[1]], tone[2][x[2]]];
    if (lut) x = lutAt(lut, x[0] / 255, x[1] / 255, x[2] / 255).map((v) => clamp(Math.round(v * 255), 0, 255));
    return x;
  };
}
export function applyPixels(data, p, c) {
  if (isPlainColor(p, c)) return;
  const fn = pixelFn(p, c);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const [r, g, b] = fn(data[i], data[i + 1], data[i + 2]);
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
  }
}

// ---------- экспорт ----------
// Цепочка фильтров ffmpeg (без меток) или ''; lutName - имя файла LUT этого клипа (lutFiles)
export function colorFilters(p, c, lutName) {
  if (isPlainColor(p, c)) return '';
  const e = effective(c);
  const out = ['format=rgba'];
  if (e.sat !== 0) {
    const m = satMatrix(e);
    out.push(`colorchannelmixer=${['r', 'g', 'b'].map((o, i) => ['r', 'g', 'b'].map((s, j) => `${o}${s}=${m[i][j]}`).join(':')).join(':')}`);
  }
  if (!isPlainTone({ ...e, sat: 0 })) out.push(`lutrgb=r='${toneExpr(e, 0)}':g='${toneExpr(e, 1)}':b='${toneExpr(e, 2)}'`);
  if (lutOf(p, c)) out.push(`lut3d=file=${lutName}:interp=trilinear`);
  return out.join(',');
}

// Файлы LUT для плана: у каждого клипа с LUT - своя таблица с его силой; имена - как в плане
export const lutName = (items, k) => `lut${items === 'video' ? 'v' : 'o'}${k}.cube`;
export function lutFiles(p) {
  const out = [];
  for (const items of ['video', 'overlay']) (p[items] || []).forEach((c, k) => { const l = lutOf(p, c); if (l) out.push({ name: lutName(items, k), text: cubeText(lutTable(p.luts[l.id].text, l.k)) }); });
  return out;
}

// ---------- правки (новый проект) ----------
function lockedItem(p, items, id) {
  const tid = items === 'video' ? 'main' : p[items].find((x) => x.id === id)?.track;
  return Boolean(p.tracks && p.tracks.find((t) => t.id === tid)?.locked);
}
function edit(p, items, id, fn) {
  if (!['video', 'overlay'].includes(items) || !p[items]) return p;
  const c = p[items].find((x) => x.id === id);
  if (!c || lockedItem(p, items, id)) return p;
  const n = fn({ ...c });
  for (const k of ['color', 'filter', 'lut']) if (n[k] == null || (k === 'color' && !Object.keys(n[k]).length)) delete n[k];
  return { ...p, [items]: p[items].map((x) => (x.id === id ? n : x)) };
}
export const setColor = (p, items, id, patch) => edit(p, items, id, (c) => ({ ...c, color: cleanColor({ ...(c.color || {}), ...patch }) }));
export const setFilter = (p, items, id, fid, k = 100) => edit(p, items, id, (c) => ({ ...c, filter: PRESETS[fid] ? { id: fid, k: clamp(Math.round(fin(+k) ? +k : 100), 0, 100) } : null }));
export function setLut(p, items, id, lid, k = 100) {
  if (lid != null && !(p.luts && p.luts[lid])) return p;
  return edit(p, items, id, (c) => ({ ...c, lut: lid == null ? null : { id: lid, k: clamp(Math.round(fin(+k) ? +k : 100), 0, 100) } }));
}
export const resetColor = (p, items, id) => edit(p, items, id, (c) => ({ ...c, color: null, filter: null, lut: null }));
// LUT в проект: тот же текст - тот же id; битый - ошибка 'bad-lut'
export function addLut(p, name, text) {
  parsed(text);
  const luts = p.luts || {};
  const same = Object.keys(luts).find((k) => luts[k].text === text);
  if (same) return { project: p, id: same };
  let n = 1;
  while (luts[`lut${n}`]) n++;
  const id = `lut${n}`;
  return { project: { ...p, luts: { ...luts, [id]: { name: String(name || 'LUT').slice(0, 120), text } } }, id };
}
// Из файла проекта: годные LUT и ссылки на них
export function cleanLuts(luts) {
  const out = {};
  if (!luts || typeof luts !== 'object') return out;
  for (const [id, l] of Object.entries(luts)) {
    if (!/^lut\d+$/.test(id) || !l || typeof l.text !== 'string') continue;
    try { parsed(l.text); out[id] = { name: String(l.name || 'LUT').slice(0, 120), text: l.text }; } catch { /* битый LUT пропускаем */ }
  }
  return out;
}
export function cleanClipColor(c, luts) {
  const o = {};
  const col = cleanColor(c.color);
  if (Object.keys(col).length) o.color = col;
  if (c.filter && PRESETS[c.filter.id]) o.filter = { id: c.filter.id, k: clamp(Math.round(fin(+c.filter.k) ? +c.filter.k : 100), 0, 100) };
  if (c.lut && luts[c.lut.id]) o.lut = { id: c.lut.id, k: clamp(Math.round(fin(+c.lut.k) ? +c.lut.k : 100), 0, 100) };
  return o;
}
