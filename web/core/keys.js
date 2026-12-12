// Видеоредактор, этап 4: ключевые кадры. Ядро без окна (окно - web/app/editor.js, план ffmpeg - core/editplan.js).
// Что анимируется: место x, y, размер, наклон (градусы), непрозрачность - у главного клипа и «поверх»; громкость -
// у клипа со звуком, «поверх» со звуком и куска звука.
//
// Ключи лежат в клипе: c.kf = { x: [{ t, v, e }], ... }, t - время ИСХОДНИКА (секунды файла). Поэтому ключ «прилип»
// к своему кадру: обрезка, разрез, скорость, кривая и реверс его не сдвигают с картинки, а разрез вообще ничего не
// меняет в движении (обе половины помнят все ключи). e - плавность куска ОТ этого ключа до следующего.
// Свойство с ключами берёт значение из ключей, обычное поле клипа тогда не действует (как в CapCut).
import { srcAt, fx, speedSegments, curveFactor } from './clipfx.js';

export const KEY_PROPS = ['x', 'y', 'scale', 'angle', 'opacity', 'volume'];
export const VISUAL = ['x', 'y', 'scale', 'angle', 'opacity'];
export const RANGE = { x: [-1, 2], y: [-1, 2], scale: [0.05, 4], angle: [-3600, 3600], opacity: [0, 1], volume: [0, 2] };
export const EASES = ['linear', 'in', 'out', 'inOut', 'hold'];
export const KEY_EPS = 0.02;        // ключи ближе этого (секунды исходника) - один ключ
export const EASE_STEPS = 12;       // плавный кусок в плане ffmpeg - ломаная из стольких отрезков
export const KEYS_MAX = 2000;       // ключей одного свойства из файла проекта не больше

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fin = (v) => Number.isFinite(v);

// ---------- значение ----------
export function ease(e, u) {
  if (e === 'in') return u * u;
  if (e === 'out') return 1 - (1 - u) * (1 - u);
  if (e === 'inOut') return u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
  if (e === 'hold') return 0;
  return u;
}

// keys отсортированы по t; до первого - значение первого, после последнего - последнего
export function valueAt(keys, s) {
  if (s <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (s >= last.t) return last.v;
  let i = 1;
  while (keys[i].t < s) i++;
  const a = keys[i - 1], b = keys[i];
  if (s === b.t) return b.v;
  return a.v + (b.v - a.v) * ease(a.e, (s - a.t) / (b.t - a.t));
}

// ---------- время ----------
// Длина предмета на шкале (у куска звука нет kind и кривой)
export const itemLen = (c) => ((c.out - c.in) / (c.speed || 1)) * curveFactor(fx(c).curve);

// Время на шкале от начала предмета -> время исходника (кривая и реверс - как в кадре, core/clipfx.js srcAt)
export function keyTime(c, local) {
  if (c.kind === 'freeze') return c.in + clamp(local, 0, c.out - c.in);
  if (c.kind == null) return clamp(c.in + local * (c.speed || 1), c.in, c.out);
  return srcAt(c, local);
}

// Обратное: время исходника -> время на шкале; вне [in, out] - null
export function localOf(c, s) {
  if (!(s >= c.in - 1e-9 && s <= c.out + 1e-9)) return null;
  if (c.kind === 'freeze') return s - c.in;
  if (c.kind == null) return (s - c.in) / (c.speed || 1);
  const src = fx(c).reverse ? c.in + c.out - s : s;
  let t = 0;
  for (const g of speedSegments(c)) {
    if (src <= g.to + 1e-9) return t + (Math.max(src, g.from) - g.from) / g.speed;
    t += (g.to - g.from) / g.speed;
  }
  return t;
}

// ---------- свойства ----------
// Что можно анимировать у предмета (items: 'video' | 'overlay' | 'audio')
export function propsOf(items, c) {
  if (items === 'audio') return ['volume'];
  if (items !== 'video' && items !== 'overlay') return [];
  return c.kind === 'video' && c.hasAudio ? KEY_PROPS : VISUAL;
}

// Обычное (не анимированное) значение: у «поверх» место, размер, непрозрачность - свои поля, у главного - поля клипа
export function baseValue(items, c, prop) {
  if (prop === 'volume') return c.volume ?? 1;
  if (items === 'overlay' && prop !== 'angle') return c[prop];
  return fx(c)[prop];
}

export const keysOf = (c, prop) => (c.kf && c.kf[prop] && c.kf[prop].length ? c.kf[prop] : null);
export const isKeyed = (c, prop) => Boolean(keysOf(c, prop));
export const hasKeys = (c) => KEY_PROPS.some((k) => isKeyed(c, k));

export function propAt(items, c, prop, local) {
  const k = keysOf(c, prop);
  return k ? valueAt(k, keyTime(c, local)) : baseValue(items, c, prop);
}

// Предмет с подставленными значениями в момент local (для кадра и звука в просмотре)
export function atTime(items, c, local) {
  if (!hasKeys(c)) return c;
  const n = { ...c };
  for (const k of KEY_PROPS) if (isKeyed(c, k)) n[k] = propAt(items, c, k, local);
  return n;
}

// Нужен ли кадру «подвижный» путь плана (ключи на картинке или наклон не 0)
export const isMoving = (items, c) => VISUAL.some((k) => isKeyed(c, k)) || propAt(items, c, 'angle', 0) !== 0;

// ---------- правки (каждая - новый проект) ----------
function lockedItem(p, items, id) {
  const tid = items === 'video' ? 'main' : p[items].find((x) => x.id === id)?.track;
  return Boolean(p.tracks && p.tracks.find((t) => t.id === tid)?.locked);
}
function findItem(p, items, id) {
  if (!['video', 'overlay', 'audio'].includes(items) || !p[items]) return null;
  return p[items].find((x) => x.id === id) || null;
}
const putItem = (p, items, n) => ({ ...p, [items]: p[items].map((x) => (x.id === n.id ? n : x)) });
const inside = (c, local) => fin(local) && local >= -1e-9 && local <= itemLen(c) + 1e-9;
const withKf = (c, prop, list) => {
  const kf = { ...(c.kf || {}) };
  if (list && list.length) kf[prop] = list; else delete kf[prop];
  const n = { ...c, kf };
  if (!Object.keys(kf).length) delete n.kf;
  return n;
};
const writeStatic = (c, prop, v) => ({ ...c, [prop]: clamp(v, ...RANGE[prop]) });

// Поставить ключ свойства в момент local (время от начала предмета на шкале); рядом уже есть - заменить значение
export function setKey(p, items, id, prop, local, v, e) {
  const c = findItem(p, items, id);
  if (!c || lockedItem(p, items, id) || !propsOf(items, c).includes(prop) || !inside(c, local) || !fin(+v)) return p;
  const s = keyTime(c, local);
  const val = clamp(+v, ...RANGE[prop]);
  const list = [...(keysOf(c, prop) || [])];
  const i = list.findIndex((k) => Math.abs(k.t - s) < KEY_EPS);
  if (i >= 0) list[i] = { ...list[i], v: val, ...(EASES.includes(e) ? { e } : {}) };
  else list.push({ t: s, v: val, e: EASES.includes(e) ? e : 'linear' });
  list.sort((a, b) => a.t - b.t);
  return putItem(p, items, withKf(c, prop, list));
}

// Правка из окна (поле, мышь в просмотре): свойство с ключами - ключ в момент local, без ключей - обычное поле
export function setProps(p, items, id, patch, local) {
  let q = p;
  for (const [prop, v] of Object.entries(patch)) {
    const c = findItem(q, items, id);
    if (!c || lockedItem(q, items, id) || !propsOf(items, c).includes(prop) || !fin(+v)) continue;
    q = isKeyed(c, prop) ? setKey(q, items, id, prop, local, v) : putItem(q, items, writeStatic(c, prop, +v));
  }
  return q;
}

export function hasKeyAt(c, local) {
  const s = keyTime(c, local);
  return KEY_PROPS.some((k) => (keysOf(c, k) || []).some((x) => Math.abs(x.t - s) < KEY_EPS));
}

// Ромбик: ключа в этот момент нет - ключи всех свойств предмета с нынешними значениями; есть - убрать их
export function toggleKey(p, items, id, local) {
  const c = findItem(p, items, id);
  if (!c || lockedItem(p, items, id) || !inside(c, local)) return p;
  if (hasKeyAt(c, local)) return removeKeyAt(p, items, id, local);
  let q = p;
  for (const k of propsOf(items, c)) q = setKey(q, items, id, k, local, propAt(items, c, k, local));
  return q;
}

// Убрать ключи всех свойств в момент local. Свойство, у которого на предмете не осталось видимых ключей, перестаёт
// быть анимированным и остаётся с тем значением, что было видно в этот момент (без скачка)
export function removeKeyAt(p, items, id, local) {
  const c = findItem(p, items, id);
  if (!c || lockedItem(p, items, id) || !inside(c, local) || !hasKeyAt(c, local)) return p;
  const s = keyTime(c, local);
  let n = c;
  for (const k of KEY_PROPS) {
    const list = keysOf(c, k);
    if (!list) continue;
    const rest = list.filter((x) => Math.abs(x.t - s) >= KEY_EPS);
    if (rest.length === list.length) continue;
    const seen = rest.some((x) => localOf(c, x.t) !== null);
    n = seen ? withKf(n, k, rest) : writeStatic(withKf(n, k, null), k, propAt(items, c, k, local));
  }
  return putItem(p, items, n);
}

// Плавность куска от ключа в момент local до следующего (у всех свойств)
export function setEaseAt(p, items, id, local, e) {
  const c = findItem(p, items, id);
  if (!c || lockedItem(p, items, id) || !EASES.includes(e) || !inside(c, local) || !hasKeyAt(c, local)) return p;
  const s = keyTime(c, local);
  let n = c;
  for (const k of KEY_PROPS) {
    const list = keysOf(c, k);
    if (list) n = withKf(n, k, list.map((x) => (Math.abs(x.t - s) < KEY_EPS ? { ...x, e } : x)));
  }
  return putItem(p, items, n);
}

export function easeAt(c, local) {
  const s = keyTime(c, local);
  for (const k of KEY_PROPS) for (const x of keysOf(c, k) || []) if (Math.abs(x.t - s) < KEY_EPS) return x.e;
  return null;
}

// Сбросить анимацию: ключей нет, обычные поля - значения в момент local
export function clearKeys(p, items, id, local = 0) {
  const c = findItem(p, items, id);
  if (!c || !hasKeys(c) || lockedItem(p, items, id)) return p;
  let n = c;
  for (const k of KEY_PROPS) if (isKeyed(c, k)) n = writeStatic(withKf(n, k, null), k, propAt(items, c, k, clamp(local, 0, itemLen(c))));
  return putItem(p, items, n);
}

// Моменты ключей на шкале (от начала предмета), по возрастанию, без повторов; ключи вне обрезки не видны
export function keyLocals(c) {
  const out = [];
  for (const k of KEY_PROPS) for (const x of keysOf(c, k) || []) { const l = localOf(c, x.t); if (l !== null) out.push(l); }
  out.sort((a, b) => a - b);
  return out.filter((v, i) => i === 0 || v - out[i - 1] > 1e-3);
}

// Следующий (dir > 0) или предыдущий ключ от local; нет - null
export function nextKey(c, local, dir) {
  const ls = keyLocals(c);
  return dir > 0 ? (ls.find((l) => l > local + 1e-3) ?? null) : ([...ls].reverse().find((l) => l < local - 1e-3) ?? null);
}

// Ключи из файла проекта: только известные свойства, числа, границы, по порядку, без двойников
export function cleanKf(kf, props = KEY_PROPS) {
  if (!kf || typeof kf !== 'object') return undefined;
  const out = {};
  for (const k of props) {
    if (!Array.isArray(kf[k])) continue;
    const list = kf[k].slice(0, KEYS_MAX).filter((x) => x && fin(+x.t) && fin(+x.v) && +x.t >= 0)
      .map((x) => ({ t: +x.t, v: clamp(+x.v, ...RANGE[k]), e: EASES.includes(x.e) ? x.e : 'linear' }))
      .sort((a, b) => a.t - b.t);
    const uniq = [];
    for (const x of list) { if (uniq.length && x.t - uniq[uniq.length - 1].t < KEY_EPS) uniq[uniq.length - 1] = x; else uniq.push(x); }
    if (uniq.length) out[k] = uniq;
  }
  return Object.keys(out).length ? out : undefined;
}

// ---------- для плана ffmpeg ----------
// Ломаная [[t, v]] по времени на шкале 0..len, повторяющая propAt: изломы - в ключах и на стыках кусков кривой
// скорости, плавные куски дробятся на EASE_STEPS отрезков. Концы каждого куска берутся изнутри куска (предел слева
// и справа): у «без перехода» ступенька - две точки с одним временем, и ключ не попадает «не на ту сторону»
// из-за округления (кривая с реверсом)
export function propCurve(items, c, prop, len = itemLen(c)) {
  const keys = keysOf(c, prop);
  if (!keys) return [[0, baseValue(items, c, prop)]];
  const ts = [0, len];
  for (const k of keys) { const l = localOf(c, k.t); if (l !== null) ts.push(l); }
  if (c.kind === 'video' && fx(c).curve) { let t = 0; for (const g of speedSegments(c)) { t += (g.to - g.from) / g.speed; ts.push(t); } }
  const bp = ts.filter((t) => t >= 0 && t <= len).sort((a, b) => a - b).filter((v, i, a) => i === 0 || v - a[i - 1] > 1e-6);
  const at = (t) => propAt(items, c, prop, t);
  if (bp.length === 1) return [[0, at(0)]];
  const pts = [];
  for (let i = 1; i < bp.length; i++) {
    const a = bp[i - 1], b = bp[i];
    const d = (b - a) * 1e-9;
    pts.push([a, at(a + d)]);
    const k = activeKey(keys, keyTime(c, (a + b) / 2));
    if (k && k.e !== 'linear' && k.e !== 'hold') for (let j = 1; j < EASE_STEPS; j++) { const u = a + ((b - a) * j) / EASE_STEPS; pts.push([u, at(u)]); }
    pts.push([b, at(b - d)]);
  }
  return simplify(pts);
}
// Ключ, от которого идёт кусок с моментом исходника s (до первого и после последнего - null)
function activeKey(keys, s) {
  if (s < keys[0].t || s >= keys[keys.length - 1].t) return null;
  let i = 0;
  while (keys[i + 1].t <= s) i++;
  return keys[i];
}
// Двойники (то же время, то же число) и точки на одной прямой с соседями не нужны; ступенька остаётся
function simplify(pts) {
  const q = [];
  for (const p of pts) { const l = q[q.length - 1]; if (l && l[0] === p[0] && Math.abs(l[1] - p[1]) <= 1e-6 * Math.max(1, Math.abs(p[1]))) continue; q.push(p); }
  const out = [q[0]];
  for (let i = 1; i < q.length; i++) {
    const [t, v] = q[i];
    if (i < q.length - 1) {
      const [t0, v0] = out[out.length - 1], [t1, v1] = q[i + 1];
      if (t0 < t && t < t1 && Math.abs(v0 + ((v1 - v0) * (t - t0)) / (t1 - t0) - v) < 1e-9) continue;
    }
    out.push([t, v]);
  }
  return out.every((x) => x[1] === out[0][1]) ? [[0, out[0][1]]] : out;
}

export function evalPwl(pts, t) {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [t0, v0] = pts[i - 1], [t1, v1] = pts[i];
    if (t < t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return pts[pts.length - 1][1];
}

// Ломаная -> выражение ffmpeg от переменной tv (вложенные if(lt(...))); числа без экспоненты
const n9 = (x) => { const s = (Math.round(x * 1e9) / 1e9).toFixed(9).replace(/\.?0+$/, ''); return s.startsWith('-') ? `(${s})` : s; };
export function pwlExpr(pts, tv = 't') {
  if (pts.length === 1) return n9(pts[0][1]);
  let e = n9(pts[pts.length - 1][1]);
  for (let i = pts.length - 1; i >= 1; i--) {
    const [t0, v0] = pts[i - 1], [t1, v1] = pts[i];
    const seg = v0 === v1 || t1 === t0 ? n9(v1) : `${n9(v0)}+${n9((v1 - v0) / (t1 - t0))}*(${tv}-${n9(t0)})`;
    e = `if(lt(${tv},${n9(t1)}),${seg},${e})`;
  }
  return `if(lt(${tv},${n9(pts[0][0])}),${n9(pts[0][1])},${e})`;
}

// Непрозрачность по кадрам командами sendcmd (у colorchannelmixer нет выражений от времени): строка меняется
// только там, где меняется значение
export function opacityCmds(pts, len, fps, target) {
  const lines = [];
  let prev = null;
  const n = Math.ceil(len * fps - 1e-9);
  for (let i = 0; i <= n; i++) {
    const t = i / fps;
    const v = Math.round(evalPwl(pts, t) * 1000) / 1000;
    // время вниз до миллисекунды: команда не должна опоздать на кадр
    if (v !== prev) { lines.push(`${Math.floor(t * 1000 + 1e-6) / 1000} ${target} aa ${v}`); prev = v; }
  }
  return lines.join(';');
}
