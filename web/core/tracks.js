// Видеоредактор, этап 2 (дорожки), ядро без окна. Проект v2: главная дорожка видео (клипы встык, переходы) +
// сколько угодно дорожек «поверх» (картинка в картинке: своё место start, положение и размер в кадре), звука и
// подписей. У каждой дорожки: заглушить, скрыть, замок, громкость. Звук клипа можно отделить на дорожку звука.
// Как и timeline.js: каждая правка возвращает новый проект, старый не меняется (отмена и повтор).
import { layout, clipLen, MIN_LEN, IMAGE_LEN, IMAGE_MAX, SPEEDS, newTrack } from './timeline.js';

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

export const overlayLen = (o) => (o.out - o.in) / o.speed;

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
    .map((o) => ({ o, srcT: clamp(o.in + (t - o.start) * o.speed, o.in, o.out) }));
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
  if (!c || !c.hasAudio || c.audioOff || isLocked(p, items, id)) return p;
  let q = p;
  let t = tid ? trackOf(q, tid) : tracksOf(q, 'audio').find((x) => !x.locked);
  if (!t || t.kind !== 'audio' || t.locked) { q = addTrack(q, 'audio'); t = q.tracks[q.tracks.length - 1]; }
  const start = items === 'video' ? layout(q).find((x) => x.id === id).start : c.start;
  const a = { id: q.nextId, track: t.id, src: c.src, name: c.name, dur: c.dur, in: c.in, out: c.out, speed: c.speed, start, volume: c.volume ?? 1, fadeIn: 0, fadeOut: 0 };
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

export { clipLen };
