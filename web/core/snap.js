// Видеоредактор, этап 1 (шкала): привязка (магнит) и удаление со сдвигом. Ядро без окна, проект не меняется -
// каждая функция возвращает новый (отмена и повтор стоят на этом, см. timeline.js).
import { layout, removeClip } from './timeline.js';
import { beatMarks } from './audiofx.js';

const uniq = (a) => [...new Set(a.map((v) => Math.round(v * 1000) / 1000))].sort((x, y) => x - y);

// Точки привязки: 0, края клипов видео, звука и подписей, отметка. exclude - id того, что сейчас тянут (к себе не липнет).
export function snapPoints(p, { exclude = [], playhead } = {}) {
  const skip = new Set(exclude);
  const pts = [0];
  const l = layout(p);
  p.video.forEach((c, i) => { if (!skip.has(c.id)) pts.push(l[i].start, l[i].end); });
  // этап 8: и метки ритма музыки - нарезка под бит (у той музыки, что тянут сейчас, метки едут вместе с ней)
  for (const a of p.audio) { if (!skip.has(a.id)) pts.push(a.start, a.start + (a.out - a.in) / (a.speed || 1), ...beatMarks(a)); }
  for (const o of p.overlay || []) if (!skip.has(o.id)) pts.push(o.start, o.start + (o.out - o.in) / o.speed);
  for (const x of p.text) if (!skip.has(x.id)) pts.push(x.start, x.end);
  if (Number.isFinite(playhead)) pts.push(playhead);
  return uniq(pts);
}

// Ближайшая точка не дальше tol (секунды; окно переводит пиксели в секунды по масштабу). Нет такой - t как есть.
export function snap(t, points, tol) {
  let best = null;
  for (const q of points) if (Math.abs(q - t) <= tol && (best === null || Math.abs(q - t) < Math.abs(best - t))) best = q;
  return best === null ? { t, to: null } : { t: best, to: best };
}

// Сдвиг отрезка [start, start+len) так, чтобы его начало ИЛИ конец лёг на точку (что ближе).
export function snapSpan(start, len, points, tol) {
  const a = snap(start, points, tol), b = snap(start + len, points, tol);
  if (a.to === null && b.to === null) return { start, to: null };
  if (b.to === null || (a.to !== null && Math.abs(a.to - start) <= Math.abs(b.to - start - len))) return { start: a.to, to: a.to };
  return { start: b.to - len, to: b.to };
}

// Удалить несколько клипов видео (выделение) со сдвигом: видео и так встык, а звук и подписи, что стояли ПОСЛЕ
// удалённого куска, едут влево на его длину (ripple, как в CapCut). Без ripple звук и подписи остаются на месте.
export function removeClips(p, ids, { ripple = true } = {}) {
  const set = new Set(ids);
  if (!p.video.some((c) => set.has(c.id))) return p;
  let q = p;
  for (const id of set) q = removeClip(q, id);
  if (q === p) return p;                                // главная заперта - ничего не ушло
  if (!ripple) return q;
  // момент t едет вместе с оставшимся клипом, что начинался не позже t: на сколько сдвинулось его начало
  const was = new Map(layout(p).map((x) => [x.id, x.start]));
  const now = layout(q).map((x) => ({ old: was.get(x.id), start: x.start }));
  const shift = (t) => { let d = 0; for (const x of now) if (x.old <= t + 1e-9) d = x.old - x.start; return d; };
  // запертые дорожки стоят на месте
  const locked = new Set((q.tracks || []).filter((t) => t.locked).map((t) => t.id));
  const move = (x, fn) => (locked.has(x.track) ? x : fn(x));
  return {
    ...q,
    ...(q.overlay ? { overlay: q.overlay.map((o) => move(o, () => ({ ...o, start: Math.max(0, o.start - shift(o.start)) }))) } : {}),
    audio: q.audio.map((a) => move(a, () => ({ ...a, start: Math.max(0, a.start - shift(a.start)) }))),
    text: q.text.map((x) => move(x, () => { const d = shift(x.start); return { ...x, start: Math.max(0, x.start - d), end: Math.max(0, x.end - d) }; })),
  };
}
