// Видеоредактор, этап 2 (дорожки), ядро без окна. Проект v2: главная дорожка видео (клипы встык, переходы) +
// сколько угодно дорожек «поверх» (картинка в картинке: своё место start, положение и размер в кадре), звука и
// подписей. У каждой дорожки: заглушить, скрыть, замок, громкость. Звук клипа можно отделить на дорожку звука.
// Как и timeline.js: каждая правка возвращает новый проект, старый не меняется (отмена и повтор).
import { layout, clipLen, MIN_LEN, IMAGE_LEN, IMAGE_MAX, SPEEDS, newTrack, frameAt } from './timeline.js';
import { cleanFx, curveFactor, srcAt, fx, FREEZE_LEN } from './clipfx.js';
import { atTime } from './keys.js';

export const MAIN = 'main';
export const TRACK_KINDS = ['main', 'overlay', 'audio', 'text'];
// чьи предметы на дорожке такого вида
export const ITEMS_OF = { main: 'video', overlay: 'overlay', audio: 'audio', text: 'text' };
export const KIND_OF = { video: 'main', overlay: 'overlay', audio: 'audio', text: 'text' };
export const SCALE = [0.05, 4];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const track = newTrack;

// v1 -> v2 (и просто «дорожки на месте»): по одной дорожке звука и подписей, всё старое - на них. Повторно ничего не меняет.
export function withTracks(p) {
  if (p.v === 2 && Array.isArray(p.tracks)) return p;
  const a = `tk${p.nextId}`, x = `tk${p.nextId + 1}`;
  return {
    ...p,
    v: 2,
    nextId: p.nextId + 2,
    tracks: [track(MAIN, 'main'), track(a, 'audio'), track(x, 'text')],
    overlay: [],
    audio: p.audio.map((m) => ({ speed: 1, ...m, track: a })),
    text: p.text.map((t) => ({ ...t, track: x })),
  };
}

export const trackOf = (p, id) => p.tracks.find((t) => t.id === id) || null;
export const tracksOf = (p, kind) => p.tracks.filter((t) => t.kind === kind);
export const firstTrack = (p, kind) => tracksOf(p, kind)[0] || null;

// На какой дорожке предмет (items: 'video' | 'overlay' | 'audio' | 'text')
export function itemTrack(p, items, id) {
  if (items === 'video') return trackOf(p, MAIN);
  const it = p[items].find((x) => x.id === id);
  return it ? trackOf(p, it.track) : null;
}
export const isLocked = (p, items, id) => Boolean(itemTrack(p, items, id)?.locked);

// ---------- дорожки ----------
export function addTrack(p, kind) {
  if (!['overlay', 'audio', 'text'].includes(kind)) return p;
  const t = track(`tk${p.nextId}`, kind);
  return { ...p, nextId: p.nextId + 1, tracks: [...p.tracks, t] };
}

// Главную не удалить; с дорожкой уходит всё, что на ней. Последнюю дорожку звука или подписей тоже не удалить -
// кнопкам «+ Музыка» и «+ Текст» нужно куда класть.
export function removeTrack(p, id) {
  const t = trackOf(p, id);
  if (!t || t.kind === 'main') return p;
  if ((t.kind === 'audio' || t.kind === 'text') && tracksOf(p, t.kind).length < 2) return p;
  const items = ITEMS_OF[t.kind];
  return { ...p, tracks: p.tracks.filter((x) => x.id !== id), [items]: p[items].filter((x) => x.track !== id) };
}

export function setTrack(p, id, patch) {
  const t = trackOf(p, id);
  if (!t) return p;
  const n = { ...t };
  for (const k of ['muted', 'hidden', 'locked']) if (k in patch) n[k] = Boolean(patch[k]);
  if ('volume' in patch) n.volume = clamp(num(patch.volume, t.volume), 0, 2);
  return { ...p, tracks: p.tracks.map((x) => (x.id === id ? n : x)) };
}

// Перенести предмет на другую дорожку того же вида (замок на любой из двух - нельзя)
export function moveToTrack(p, items, id, to) {
  const it = p[items]?.find((x) => x.id === id);
  const dest = trackOf(p, to);
  if (!it || !dest || ITEMS_OF[dest.kind] !== items || dest.locked || trackOf(p, it.track)?.locked || it.track === to) return p;
  return { ...p, [items]: p[items].map((x) => (x.id === id ? { ...x, track: to } : x)) };
}

// ---------- поверх (картинка в картинке) ----------
// x, y - центр в долях кадра (0..1), scale - доля от «вписать в кадр», opacity 0..1
export function addOverlay(p, { src, name = '', kind = 'video', dur, hasAudio = kind === 'video' }, { track: tid, start = 0 } = {}) {
  let q = p;
  let t = tid ? trackOf(q, tid) : firstTrack(q, 'overlay');
  if (!t || t.kind !== 'overlay') { q = addTrack(q, 'overlay'); t = q.tracks[q.tracks.length - 1]; }
  const image = kind === 'image';
  const full = image ? IMAGE_MAX : Math.max(MIN_LEN, num(dur, MIN_LEN));
  const item = {
    id: q.nextId, track: t.id, src, name, kind, dur: full, in: 0, out: image ? IMAGE_LEN : full, speed: 1, volume: 1,
    start: Math.max(0, num(start, 0)), x: 0.5, y: 0.5, scale: 0.5, opacity: 1, hasAudio: !image && Boolean(hasAudio),
  };
  return { ...q, nextId: q.nextId + 1, overlay: [...q.overlay, item] };
}

export const overlayLen = (o) => ((o.out - o.in) / o.speed) * curveFactor(o.curve);

export function updateOverlay(p, id, patch) {
  const o = p.overlay.find((x) => x.id === id);
  if (!o || isLocked(p, 'overlay', id)) return p;
  const n = { ...o };
  if ('start' in patch) n.start = Math.max(0, num(patch.start, o.start));
  if ('in' in patch || 'out' in patch) {
    n.in = clamp(num(patch.in, o.in), 0, o.dur - MIN_LEN);
    n.out = clamp(num(patch.out, o.out), n.in + MIN_LEN, o.dur);
  }
  if ('speed' in patch) n.speed = clamp(num(patch.speed, o.speed), SPEEDS[0], SPEEDS[1]);
  if ('volume' in patch) n.volume = clamp(num(patch.volume, o.volume), 0, 2);
  if ('x' in patch) n.x = clamp(num(patch.x, o.x), 0, 1);
  if ('y' in patch) n.y = clamp(num(patch.y, o.y), 0, 1);
  if ('scale' in patch) n.scale = clamp(num(patch.scale, o.scale), SCALE[0], SCALE[1]);
  if ('opacity' in patch) n.opacity = clamp(num(patch.opacity, o.opacity), 0, 1);
  return { ...p, overlay: p.overlay.map((x) => (x.id === id ? n : x)) };
}

// Файл клипа заменён готовой копией его куска [in, out] (фон в видео, п. 12): копия начинается с 0, длина клипа на шкале,
// место, скорость, эффекты и ключи - те же. Запертая дорожка - без изменений.
export function swapSource(p, items, id, { src, name, dur, hasAudio }) {
  const list = items === 'video' ? p.video : p.overlay;
  const c = list.find((x) => x.id === id);
  if (!c || c.kind !== 'video' || isLocked(p, items, id) || !(num(dur, 0) > 0)) return p;
  const len = Math.min(c.out - c.in, num(dur, 0));
  const n = { ...c, src, name: name || c.name, dur: num(dur, 0), in: 0, out: len, hasAudio: Boolean(hasAudio), alpha: true };
  return items === 'video' ? { ...p, video: p.video.map((x) => (x.id === id ? n : x)) } : { ...p, overlay: p.overlay.map((x) => (x.id === id ? n : x)) };
}

export function removeOverlay(p, id) {
  if (!p.overlay.some((x) => x.id === id) || isLocked(p, 'overlay', id)) return p;
  return { ...p, overlay: p.overlay.filter((x) => x.id !== id) };
}

// Что видно поверх в момент t, снизу вверх (порядок дорожек; скрытые не видны); srcT - время в исходнике
export function overlaysAt(p, t) {
  const order = tracksOf(p, 'overlay').filter((x) => !x.hidden).map((x) => x.id);
  return p.overlay
    .filter((o) => order.includes(o.track) && t >= o.start && t < o.start + overlayLen(o))
    .sort((a, b) => order.indexOf(a.track) - order.indexOf(b.track))
    .map((o) => ({ o, srcT: srcAt(o, t - o.start) }));
}

// Прямоугольник предмета поверх в кадре W x H (исходник iw x ih вписывается в кадр, потом scale)
export function overlayRect(o, iw, ih, W, H) {
  const k = Math.min(W / iw, H / ih) * o.scale;
  const w = iw * k, h = ih * k;
  return { x: o.x * W - w / 2, y: o.y * H - h / 2, w, h };
}

// ---------- звук отдельно ----------
// Звук клипа (главного или поверх) - отдельным куском на дорожке звука: то же место, та же обрезка и скорость;
// у самого клипа звук выключается (audioOff), так громкость в сумме не удваивается.
export function detachAudio(p, items, id, { track: tid } = {}) {
  const list = items === 'video' ? p.video : p.overlay;
  const c = list?.find((x) => x.id === id);
  // реверс и кривая скорости у куска звука не повторяются - такой звук не отделяется (останется у клипа)
  if (!c || !c.hasAudio || c.audioOff || fx(c).reverse || fx(c).curve || isLocked(p, items, id)) return p;
  let q = p;
  let t = tid ? trackOf(q, tid) : tracksOf(q, 'audio').find((x) => !x.locked);
  if (!t || t.kind !== 'audio' || t.locked) { q = addTrack(q, 'audio'); t = q.tracks[q.tracks.length - 1]; }
  const start = items === 'video' ? layout(q).find((x) => x.id === id).start : c.start;
  const a = { id: q.nextId, track: t.id, src: c.src, name: c.name, dur: c.dur, in: c.in, out: c.out, speed: c.speed, start, volume: c.volume ?? 1, fadeIn: 0, fadeOut: 0, ...(c.kf?.volume ? { kf: { volume: c.kf.volume } } : {}), ...(c.sound ? { sound: c.sound } : {}) };
  const off = (x) => (x.id === id ? { ...x, audioOff: true } : x);
  return { ...q, nextId: q.nextId + 1, [items]: q[items].map(off), audio: [...q.audio, a] };
}

export const audioLen = (a) => (a.out - a.in) / (a.speed || 1);

// Слышно ли (и насколько громко) в итоге: громкость предмета x громкость дорожки; заглушённая - 0
export function trackGain(p, items, id) {
  const t = itemTrack(p, items, id);
  return !t || t.muted ? 0 : t.volume;
}

// ---------- выделение и замок ----------
// Убрать из списка { track: 'video'|'overlay'|'audio'|'text', id } то, что на запертых дорожках
export const unlocked = (p, sel) => sel.filter((s) => !isLocked(p, s.track, s.id));

// ---------- этап 3: клип ----------
const listOf = (items) => (items === 'video' ? 'video' : items);
// Свойства клипа этапа 3 (реверс, кривая, поворот, отражение, кадрирование, место, размер, прозрачность, наложение,
// хромакей) - для главной и «поверх»; у главной x/y/scale/opacity свои, у «поверх» они же правятся updateOverlay
export function setFx(p, items, id, patch) {
  if (!['video', 'overlay'].includes(items) || isLocked(p, items, id)) return p;
  const list = p[listOf(items)];
  const c = list.find((x) => x.id === id);
  if (!c) return p;
  const allowed = { ...patch };
  if (c.kind !== 'video') { delete allowed.reverse; delete allowed.curve; }       // у фото и стоп-кадра времени нет
  const n = { ...c, ...cleanFx(c, allowed) };
  return { ...p, [listOf(items)]: list.map((x) => (x.id === id ? n : x)) };
}

// Повтор: копия сразу после (на главной - следующим клипом, на других дорожках - встык справа на той же дорожке)
export function duplicate(p, items, id) {
  if (isLocked(p, items, id)) return p;
  const list = p[items];
  const i = list?.findIndex((x) => x.id === id) ?? -1;
  if (i < 0) return p;
  const c = list[i];
  const copy = { ...c, id: p.nextId };
  if (items === 'video') {
    copy.trans = null;
    const video = [...list];
    video.splice(i + 1, 0, copy);
    return { ...p, nextId: p.nextId + 1, video };
  }
  const len = items === 'overlay' ? overlayLen(c) : items === 'audio' ? (c.out - c.in) / (c.speed || 1) : c.end - c.start;
  copy.start = c.start + len;
  if (items === 'text') copy.end = copy.start + len;
  return { ...p, nextId: p.nextId + 1, [items]: [...list, copy] };
}

// Стоп-кадр под отметкой t на главной: клип режется, между половинками - кадр на len секунд (картинка из того же
// файла, звука нет). Длина видео растёт ровно на len. Не под клипом видео - ничего.
export function freezeAt(p, t, len = FREEZE_LEN) {
  if (isLocked(p, 'video', 0) || trackOf(p, MAIN)?.locked) return p;
  const l = layout(p);
  const i = l.findIndex((x) => t >= x.start && t < x.end);
  if (i < 0 || p.video[i].kind !== 'video') return p;
  const c = p.video[i];
  const f = frameAt(p, t);
  const at = f && f.a.id === c.id ? f.aT : srcAt(c, t - l[i].start);
  const d = Math.min(60, Math.max(MIN_LEN, len));
  const local = t - l[i].start;
  // ключевые кадры: стоп-кадр берёт место, размер, наклон и непрозрачность, какие видны в этот момент
  const frz = { id: p.nextId, src: c.src, name: c.name, kind: 'freeze', at: Math.round(at * 1000) / 1000, dur: IMAGE_MAX, in: 0, out: d, speed: 1, volume: 1, trans: null, hasAudio: false, ...pickGeom(atTime('video', c, local)), ...pickColor(c) };
  let video = [...p.video];
  let nextId = p.nextId + 1;
  const cutSrc = srcAt({ ...c, reverse: false }, local);
  if (local > MIN_LEN / 2 && l[i].len - local > MIN_LEN / 2 && !fx(c).curve && !fx(c).reverse) {
    const left = { ...c, out: cutSrc };
    const right = { ...c, id: nextId, in: cutSrc, trans: null };
    nextId += 1;
    video.splice(i, 1, left, frz, right);
  } else video.splice(local <= MIN_LEN / 2 ? i : i + 1, 0, frz);
  if (video[0].trans) video = [{ ...video[0], trans: null }, ...video.slice(1)];
  return { ...p, nextId, video };
}
// цвет стоп-кадра - как у клипа (этап 5)
const pickColor = (c) => ({ ...(c.color ? { color: c.color } : {}), ...(c.filter ? { filter: c.filter } : {}), ...(c.lut ? { lut: c.lut } : {}), ...(c.effects ? { effects: c.effects } : {}) });
const pickGeom = (c) => { const f = fx(c); return { rot: f.rot, flipH: f.flipH, flipV: f.flipV, crop: f.crop, x: f.x, y: f.y, scale: f.scale, angle: f.angle, opacity: f.opacity }; };

export { clipLen };
