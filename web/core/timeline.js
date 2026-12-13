// Видеоредактор: ядро таймлайна без окна. Проект - простые данные; каждая правка возвращает НОВЫЙ проект
// (старый не меняется) - на этом стоят отмена и повтор. Время - секунды.
//
// Проект v2 (этап 2, дорожки):
//   video   - главная дорожка: клипы встык по порядку (видео и картинки), обрезка in/out, скорость, переход В клип;
//   overlay - «поверх» (картинка в картинке): своё место start, положение и размер в кадре (core/tracks.js);
//   audio   - музыка и звук: дорожка track, место start, обрезка, скорость, громкость, затухания;
//   text    - подписи: дорожка track, start/end, размер, цвет, место, шрифт;
//   tracks  - дорожки по порядку: main (одна), overlay, audio, text; у каждой muted, hidden, locked, volume.
// Проект v1 (до 12.12: без tracks и overlay) открывается и переводится в v2 (loadProject).
import { curveFactor, srcAt, cleanFx, DEFAULT_FX, fx } from './clipfx.js';
import { cleanKf, propsOf } from './keys.js';
import { cleanLuts, cleanClipColor } from './color.js';
import { cleanEffects } from './effects.js';
import { cleanSound, cleanBeats } from './audiofx.js';
import { ASPECTS as CANVAS_ASPECTS, frameSize as canvasFrameSize, setAspect as canvasSetAspect, setBg, cleanSize } from './canvas.js';
import { FONTS as TEXT_FONTS, cleanStyle, TEXT_STYLE, TEMPLATES } from './text.js';
import { TRANSITIONS as TR_LIST, normalize as normTrans } from './transitions.js';
import { cleanSpeech } from './speechdata.js';

export const MIN_LEN = 0.1;            // короче клип не обрезать
export const IMAGE_LEN = 3;            // картинка по умолчанию, с
export const IMAGE_MAX = 600;          // картинку можно растянуть до 10 мин
export const SPEEDS = [0.25, 4];
export const TRANSITIONS = TR_LIST;        // этап 7: 24 перехода xfade (core/transitions.js)
export const TRANS_MAX = 2;
export const ASPECTS = CANVAS_ASPECTS;     // этап 9: 16:9, 9:16, 1:1, 4:5, 21:9 и свой размер (core/canvas.js)
export const frameSize = canvasFrameSize;
export const TEXT_POS = ['top', 'center', 'bottom'];
export const FONTS = TEXT_FONTS;           // этап 6: 8 шрифтов (core/text.js)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const round3 = (v) => Math.round(v * 1000) / 1000;

export const newTrack = (id, kind) => ({ id, kind, muted: false, hidden: false, locked: false, volume: 1 });
export function newProject(aspect = '16:9') {
  return {
    v: 2, aspect: ASPECTS[aspect] ? aspect : '16:9', nextId: 3, video: [], overlay: [], audio: [], text: [],
    tracks: [newTrack('main', 'main'), newTrack('tk1', 'audio'), newTrack('tk2', 'text')],
  };
}

// Замок дорожки: правки предметов на запертой дорожке ничего не меняют (возвращают тот же проект)
const lockedTrack = (p, tid) => Boolean(p.tracks && p.tracks.find((t) => t.id === tid)?.locked);
const mainLocked = (p) => lockedTrack(p, 'main');
// Куда класть новый звук или подпись: названная дорожка того же вида или первая незапертая; нет такой - null
function pickTrack(p, kind, tid) {
  if (!p.tracks) return undefined;
  const t = tid != null ? p.tracks.find((x) => x.id === tid && x.kind === kind) : p.tracks.find((x) => x.kind === kind && !x.locked);
  return t && !t.locked ? t.id : null;
}

const withId = (p, item) => ({ project: { ...p, nextId: p.nextId + 1 }, item: { ...item, id: p.nextId } });

// ---------- длины и раскладка ----------
// Длина на шкале: обрезка / скорость, кривая скорости удлиняет или укорачивает (core/clipfx.js)
export const clipLen = (c) => ((c.out - c.in) / c.speed) * curveFactor(c.curve);

// Перекрытие перехода В клип i: не длиннее половины каждого из соседей
export function overlapAt(video, i) {
  if (i <= 0 || i >= video.length) return 0;
  const c = video[i];
  if (!c.trans || !c.trans.type) return 0;
  return Math.min(c.trans.dur, clipLen(c) / 2, clipLen(video[i - 1]) / 2);
}

// Начало и конец каждого клипа на таймлайне
export function layout(p) {
  const out = [];
  let t = 0;
  p.video.forEach((c, i) => {
    const ov = overlapAt(p.video, i);
    const start = i === 0 ? 0 : t - ov;
    const len = clipLen(c);
    out.push({ id: c.id, start, end: start + len, len, overlap: ov });
    t = start + len;
  });
  return out;
}

export function videoDuration(p) {
  const l = layout(p);
  return l.length ? l[l.length - 1].end : 0;
}

export function duration(p) {
  let d = videoDuration(p);
  for (const a of p.audio) d = Math.max(d, a.start + (a.out - a.in) / (a.speed || 1));
  for (const o of p.overlay || []) d = Math.max(d, o.start + (o.out - o.in) / o.speed);
  for (const x of p.text) d = Math.max(d, x.end);
  return d;
}

// Что видно в момент t: клип a (и клип b с долей mix во время перехода); srcT - время в исходнике
export function frameAt(p, t) {
  const l = layout(p);
  if (!l.length || t < 0 || t > l[l.length - 1].end) return null;
  let i = l.findIndex((x) => t < x.end);
  if (i < 0) i = l.length - 1;
  const src = (k, tt) => srcAt(p.video[k], tt - l[k].start);
  const next = l[i + 1];
  if (next && next.overlap > 0 && t >= next.start) {
    return { a: p.video[i], aT: src(i, t), b: p.video[i + 1], bT: src(i + 1, t), mix: (t - next.start) / next.overlap, type: p.video[i + 1].trans.type };
  }
  return { a: p.video[i], aT: src(i, t), b: null, bT: 0, mix: 0, type: null };
}

// Подписи в момент t; со скрытых дорожек - нет
export function textsAt(p, t) {
  return p.text.filter((x) => t >= x.start && t < x.end && !(p.tracks && p.tracks.find((k) => k.id === x.track)?.hidden));
}

// ---------- видеодорожка ----------
export function addClip(p, { src, name = '', kind = 'video', dur, hasAudio = kind === 'video' }, index = p.video.length) {
  if (mainLocked(p)) return p;
  const image = kind === 'image';
  const full = image ? IMAGE_MAX : Math.max(MIN_LEN, num(dur, MIN_LEN));
  const len = image ? IMAGE_LEN : full;
  const { project, item } = withId(p, { src, name, kind, dur: full, in: 0, out: len, speed: 1, volume: 1, trans: null, hasAudio: !image && Boolean(hasAudio) });
  const video = [...p.video];
  video.splice(clamp(Math.round(index), 0, video.length), 0, item);
  return { ...project, video };
}

const mapClip = (p, id, fn) => {
  if (!p.video.some((c) => c.id === id) || mainLocked(p)) return p;
  return { ...p, video: p.video.map((c) => (c.id === id ? fn(c) : c)) };
};

export function removeClip(p, id) {
  if (mainLocked(p)) return p;
  const video = p.video.filter((c) => c.id !== id);
  if (video.length === p.video.length) return p;
  // первому клипу переход не нужен
  if (video[0]?.trans) video[0] = { ...video[0], trans: null };
  return { ...p, video };
}

export function moveClip(p, id, to) {
  const from = p.video.findIndex((c) => c.id === id);
  if (from < 0 || mainLocked(p)) return p;
  const video = [...p.video];
  const [c] = video.splice(from, 1);
  video.splice(clamp(Math.round(to), 0, video.length), 0, c);
  if (video[0].trans) video[0] = { ...video[0], trans: null };
  return { ...p, video };
}

// Обрезка по исходнику: 0 <= in < out <= dur и не короче MIN_LEN
export function trimClip(p, id, inS, outS) {
  return mapClip(p, id, (c) => {
    let a = clamp(num(inS, c.in), 0, c.dur - MIN_LEN);
    let b = clamp(num(outS, c.out), 0, c.dur);
    if (b - a < MIN_LEN && num(inS, c.in) !== c.in) a = Math.max(0, b - MIN_LEN);
    if (b - a < MIN_LEN) b = Math.min(c.dur, a + MIN_LEN);
    return { ...c, in: a, out: b };
  });
}

export function setSpeed(p, id, s) {
  return mapClip(p, id, (c) => ({ ...c, speed: clamp(num(s, 1), SPEEDS[0], SPEEDS[1]) }));
}

export function setClipVolume(p, id, v) {
  return mapClip(p, id, (c) => ({ ...c, volume: clamp(num(v, 1), 0, 2) }));
}

export function setTransition(p, id, type, dur = 0.5) {
  const i = p.video.findIndex((c) => c.id === id);
  if (i <= 0) return p;                                   // у первого клипа перехода нет
  const tt = normTrans(type);
  const t = tt ? { type: tt, dur: clamp(num(dur, 0.5), 0.1, TRANS_MAX) } : null;
  return mapClip(p, id, (c) => ({ ...c, trans: t }));
}

// Разрезать клип под отметкой t (время таймлайна): две половины по исходнику, переход остаётся у первой
export function splitAt(p, t) {
  if (mainLocked(p)) return p;
  const l = layout(p);
  const i = l.findIndex((x) => t > x.start + MIN_LEN / 2 && t < x.end - MIN_LEN / 2);
  if (i < 0) return p;
  const c = p.video[i];
  // кадр исходника под отметкой - с кривой и реверсом (этап 4: закон ключей нашёл, что у клипа «назад» половинки
  // показывали не тот кусок); у клипа «назад» левая половина - конец исходника
  const cut = round3(srcAt(c, t - l[i].start));
  if (cut - c.in < MIN_LEN || c.out - cut < MIN_LEN) return p;
  const rev = fx(c).reverse;
  const left = rev ? { ...c, in: cut } : { ...c, out: cut };
  const right = rev ? { ...c, id: p.nextId, out: cut, trans: null } : { ...c, id: p.nextId, in: cut, trans: null };
  const video = [...p.video];
  video.splice(i, 1, left, right);
  const q = { ...p, nextId: p.nextId + 1, video };
  // половинки короче - переходы у краёв стали бы короче и сдвинули всё после: такой разрез не делаем
  return Math.abs(videoDuration(q) - videoDuration(p)) > 1e-6 ? p : q;
}

export function setAspect(p, aspect, size) {
  return canvasSetAspect(p, aspect, size);
}

// ---------- звук ----------
export function addAudio(p, { src, name = '', dur, start = 0, track }) {
  const tid = pickTrack(p, 'audio', track);
  if (tid === null) return p;
  const d = Math.max(MIN_LEN, num(dur, MIN_LEN));
  const { project, item } = withId(p, { src, name, dur: d, in: 0, out: d, start: Math.max(0, num(start, 0)), speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...(tid ? { track: tid } : {}) });
  return { ...project, audio: [...p.audio, item] };
}

const audioLocked = (p, id) => lockedTrack(p, p.audio.find((a) => a.id === id)?.track);
const textLocked = (p, id) => lockedTrack(p, p.text.find((x) => x.id === id)?.track);

export function updateAudio(p, id, patch) {
  if (!p.audio.some((a) => a.id === id) || audioLocked(p, id)) return p;
  return {
    ...p,
    audio: p.audio.map((a) => {
      if (a.id !== id) return a;
      const n = { ...a };
      if ('start' in patch) n.start = Math.max(0, num(patch.start, a.start));
      if ('in' in patch || 'out' in patch) {
        n.in = clamp(num(patch.in, a.in), 0, a.dur - MIN_LEN);
        n.out = clamp(num(patch.out, a.out), n.in + MIN_LEN, a.dur);
      }
      if ('volume' in patch) n.volume = clamp(num(patch.volume, a.volume), 0, 2);
      if ('speed' in patch) n.speed = clamp(num(patch.speed, a.speed ?? 1), SPEEDS[0], SPEEDS[1]);
      const len = (n.out - n.in) / (n.speed || 1);
      // затухания вместе не длиннее самого куска
      n.fadeIn = clamp(num('fadeIn' in patch ? patch.fadeIn : n.fadeIn, 0), 0, len / 2);
      n.fadeOut = clamp(num('fadeOut' in patch ? patch.fadeOut : n.fadeOut, 0), 0, len / 2);
      return n;
    }),
  };
}

export function removeAudio(p, id) {
  if (audioLocked(p, id)) return p;
  const audio = p.audio.filter((a) => a.id !== id);
  return audio.length === p.audio.length ? p : { ...p, audio };
}

// Громкость дорожки звука в момент t своего куска (для предпросмотра и законов): затухание линейное
export function audioGain(a, t) {
  const len = (a.out - a.in) / (a.speed || 1);
  const local = t - a.start;
  if (local < 0 || local > len) return 0;
  let g = a.volume;
  if (a.fadeIn > 0 && local < a.fadeIn) g *= local / a.fadeIn;
  if (a.fadeOut > 0 && local > len - a.fadeOut) g *= (len - local) / a.fadeOut;
  return g;
}

// ---------- подписи ----------
export function addText(p, { text = '', start = 0, end, track }) {
  const tid = pickTrack(p, 'text', track);
  if (tid === null) return p;
  const s = Math.max(0, num(start, 0));
  const e = Math.max(s + MIN_LEN, num(end, s + 3));
  const { project, item } = withId(p, { text: String(text), start: s, end: e, size: 48, color: '#ffffff', pos: 'bottom', font: 'sans', ...(tid ? { track: tid } : {}) });
  return { ...project, text: [...p.text, item] };
}

export function updateText(p, id, patch) {
  if (!p.text.some((x) => x.id === id) || textLocked(p, id)) return p;
  return {
    ...p,
    text: p.text.map((x) => {
      if (x.id !== id) return x;
      const n = { ...x };
      if ('text' in patch) n.text = String(patch.text);
      if ('start' in patch) n.start = Math.max(0, num(patch.start, x.start));
      if ('end' in patch) n.end = num(patch.end, x.end);
      if (n.end < n.start + MIN_LEN) n.end = n.start + MIN_LEN;
      if ('size' in patch) n.size = clamp(Math.round(num(patch.size, x.size)), 12, 200);
      if ('color' in patch && /^#[0-9a-f]{6}$/i.test(patch.color)) n.color = patch.color.toLowerCase();
      // место-заготовка снимает своё место мышью (y)
      if ('pos' in patch && TEXT_POS.includes(patch.pos)) { n.pos = patch.pos; delete n.y; }
      if ('font' in patch && FONTS.includes(patch.font)) n.font = patch.font;
      // этап 6: стиль (жирный, курсив, выравнивание, место, обводка, тень, подложка, анимации) - через границы text.js
      if (Object.keys(patch).some((k) => k in TEXT_STYLE || k === 'y')) {
        const st = cleanStyle(x, patch);
        for (const k of Object.keys(TEXT_STYLE)) n[k] = st[k];
        if ('y' in st) n.y = st.y; else delete n.y;
      }
      return n;
    }),
  };
}

// Шаблон подписи: шрифт, размер, цвет и стиль шаблона; текст и время остаются
export function applyTemplate(p, id, tid) {
  const tpl = TEMPLATES[tid];
  return tpl ? updateText(p, id, tpl) : p;
}

export function removeText(p, id) {
  if (textLocked(p, id)) return p;
  const text = p.text.filter((x) => x.id !== id);
  return text.length === p.text.length ? p : { ...p, text };
}

// ---------- отмена и повтор ----------
export function createHistory(project, limit = 200) {
  return { past: [], present: project, future: [], limit };
}

export function commit(h, next) {
  if (next === h.present) return h;
  const past = [...h.past, h.present];
  if (past.length > h.limit) past.shift();
  return { ...h, past, present: next, future: [] };
}

export function undo(h) {
  if (!h.past.length) return h;
  return { ...h, past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo(h) {
  if (!h.future.length) return h;
  return { ...h, past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

// ---------- сохранение проекта ----------
// Файлы в проект не входят (только имена и длины): при открытии их надо добавить заново, клип узнаётся по имени
export function saveProject(p) {
  const strip = (x) => { const { src, ...rest } = x; return rest; };
  return JSON.stringify({ app: 'FormatBox', kind: 'video-project', ...p, video: p.video.map(strip), overlay: (p.overlay || []).map(strip), audio: p.audio.map(strip), ...(p.bg ? { bg: strip(p.bg) } : {}) });
}

// Открыть проект v1 или v2. Каждое значение проходит через те же правки, что и в окне (границы, замок снимается на
// время сборки и ставится в конце), поэтому битый файл не даёт проекта вне законов.
export function loadProject(json) {
  let d;
  try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch { throw new Error('bad-project'); }
  if (!d || d.kind !== 'video-project' || (d.v !== 1 && d.v !== 2) || !Array.isArray(d.video) || !Array.isArray(d.audio) || !Array.isArray(d.text)) throw new Error('bad-project');
  if (d.v === 2 && (!Array.isArray(d.tracks) || !Array.isArray(d.overlay))) throw new Error('bad-project');
  let p = newProject(d.aspect);
  // этап 9: свой размер кадра и фон (картинка фона - без файла, как клипы: её выбирают заново или она уже есть)
  if (d.aspect === 'custom' && cleanSize(d.size)) p = canvasSetAspect(p, 'custom', d.size);
  if (d.bg) p = setBg(p, { ...d.bg, src: null });
  // этап 5: LUT проекта - до клипов (клипы ссылаются на них)
  const luts = cleanLuts(d.luts);
  if (Object.keys(luts).length) p = { ...p, luts };
  // дорожки: старые id -> новые; v1 - всё на первой дорожке звука и подписей
  const map = new Map([['main', 'main']]);
  const KINDS = ['overlay', 'audio', 'text'];
  if (d.v === 2) {
    p = { ...p, tracks: [newTrack('main', 'main')], nextId: 1 };
    for (const t of d.tracks) {
      if (t.kind === 'main' || !KINDS.includes(t.kind) || map.has(t.id)) continue;
      const id = `tk${p.nextId}`;
      p = { ...p, nextId: p.nextId + 1, tracks: [...p.tracks, newTrack(id, t.kind)] };
      map.set(t.id, id);
    }
    for (const k of ['audio', 'text']) if (!p.tracks.some((t) => t.kind === k)) { p = { ...p, nextId: p.nextId + 1, tracks: [...p.tracks, newTrack(`tk${p.nextId}`, k)] }; }
  }
  const tr = (x, kind) => (d.v === 2 && map.has(x.track) && p.tracks.find((t) => t.id === map.get(x.track)).kind === kind ? map.get(x.track) : undefined);
  for (const c of d.video) {
    p = addClip(p, { src: null, name: String(c.name || ''), kind: c.kind === 'image' ? 'image' : 'video', dur: c.dur, hasAudio: c.hasAudio });
    const id = p.video[p.video.length - 1].id;
    p = trimClip(p, id, c.in, c.out);
    p = setSpeed(p, id, c.speed);
    p = setClipVolume(p, id, c.volume ?? 1);
    if (c.trans) p = setTransition(p, id, c.trans.type, c.trans.dur);
    if (c.audioOff) p = { ...p, video: p.video.map((v) => (v.id === id ? { ...v, audioOff: true } : v)) };
    p = { ...p, video: p.video.map((v) => (v.id === id ? { ...v, ...fxOf(c) } : v)) };
    if (c.kind === 'freeze') p = { ...p, video: p.video.map((v) => (v.id === id ? { ...v, kind: 'freeze', at: Math.max(0, num(c.at, 0)), hasAudio: false } : v)) };
    p = { ...p, video: p.video.map((v) => (v.id === id ? withKf(v, cleanKf(c.kf, propsOf('video', v))) : v)) };
    p = { ...p, video: p.video.map((v) => (v.id === id ? { ...v, ...cleanClipColor(c, luts) } : v)) };
    const fx7 = cleanEffects(c.effects);
    if (Object.keys(fx7).length) p = { ...p, video: p.video.map((v) => (v.id === id ? { ...v, effects: fx7 } : v)) };
    const snd = cleanSound(c.sound);
    if (Object.keys(snd).length) p = { ...p, video: p.video.map((v) => (v.id === id ? { ...v, sound: snd } : v)) };
  }
  for (const a of d.audio) {
    p = addAudio(p, { src: null, name: String(a.name || ''), dur: a.dur, start: a.start, track: tr(a, 'audio') });
    p = updateAudio(p, p.audio[p.audio.length - 1].id, a);
    p = { ...p, audio: p.audio.map((v, i) => (i === p.audio.length - 1 ? withSound(withKf(v, cleanKf(a.kf, ['volume'])), a) : v)) };
  }
  for (const x of d.text) {
    p = addText(p, { ...x, track: tr(x, 'text') });
    p = updateText(p, p.text[p.text.length - 1].id, x);
  }
  for (const o of d.v === 2 ? d.overlay : []) p = loadOverlay(p, o, tr(o, 'overlay'));
  // свойства дорожек - в самом конце (замок раньше не дал бы ничего положить)
  if (d.v === 2) {
    for (const t of d.tracks) {
      const id = map.get(t.id);
      if (!id) continue;
      p = { ...p, tracks: p.tracks.map((k) => (k.id === id ? { ...k, muted: Boolean(t.muted), hidden: Boolean(t.hidden), locked: Boolean(t.locked), volume: clamp(num(t.volume, 1), 0, 2) } : k)) };
    }
  }
  // этап 12: распознанная речь (время шкалы и отпечаток раскладки - устаревшая видна по отпечатку)
  const sp = cleanSpeech(d.speech);
  if (sp) p = { ...p, speech: sp };
  return p;
}

// Предмет «поверх» из файла: те же границы, что у updateOverlay (core/tracks.js) - здесь без импорта, чтобы не
// было круговой зависимости модулей
function loadOverlay(p, o, tid) {
  const t = tid || (p.tracks.find((k) => k.kind === 'overlay') || {}).id;
  let q = p;
  let track = t;
  if (!track) { track = `tk${q.nextId}`; q = { ...q, nextId: q.nextId + 1, tracks: [...q.tracks, newTrack(track, 'overlay')] }; }
  const image = o.kind === 'image';
  const dur = image ? IMAGE_MAX : Math.max(MIN_LEN, num(o.dur, MIN_LEN));
  const a = clamp(num(o.in, 0), 0, dur - MIN_LEN);
  const item = {
    id: q.nextId, track, src: null, name: String(o.name || ''), kind: image ? 'image' : 'video', dur, in: a, out: clamp(num(o.out, dur), a + MIN_LEN, dur),
    speed: clamp(num(o.speed, 1), SPEEDS[0], SPEEDS[1]), volume: clamp(num(o.volume, 1), 0, 2), start: Math.max(0, num(o.start, 0)),
    x: clamp(num(o.x, 0.5), 0, 1), y: clamp(num(o.y, 0.5), 0, 1), scale: clamp(num(o.scale, 0.5), 0.05, 4), opacity: clamp(num(o.opacity, 1), 0, 1),
    hasAudio: !image && Boolean(o.hasAudio), ...(o.audioOff ? { audioOff: true } : {}), ...(o.alpha && !image ? { alpha: true } : {}), ...fxOf(o, true), ...cleanClipColor(o, q.luts || {}),
  };
  return { ...q, nextId: q.nextId + 1, overlay: [...q.overlay, withSound(withKf(item, cleanKf(o.kf, propsOf('overlay', item))), { sound: o.sound })] };
}
// Звук (этап 8) и метки ритма из файла; пустые - полей нет
function withSound(x, src) {
  const s = cleanSound(src.sound), b = cleanBeats(src.beats);
  return { ...x, ...(Object.keys(s).length ? { sound: s } : {}), ...(b && b.length ? { beats: b } : {}) };
}
// Ключевые кадры из файла (core/keys.js cleanKf); пустые - поля kf нет
const withKf = (x, kf) => (kf ? { ...x, kf } : x);

// Поля клипа этапа 3 из файла - через те же границы; только то, что отличается от умолчаний
function fxOf(c, overlay = false) {
  const f = cleanFx({}, c);
  const out = {};
  for (const k of Object.keys(DEFAULT_FX)) {
    if (overlay && ['x', 'y', 'scale', 'opacity'].includes(k)) continue;     // у «поверх» - свои поля выше
    if (JSON.stringify(f[k]) !== JSON.stringify(DEFAULT_FX[k])) out[k] = f[k];
  }
  return out;
}

// Клипы без файла (после открытия проекта): им надо подставить файл с тем же именем
export function missingSources(p) {
  return [...new Set([...p.video, ...(p.overlay || []), ...p.audio, ...(p.bg?.kind === 'image' ? [p.bg] : [])].filter((x) => !x.src).map((x) => x.name))];
}

export function attachSource(p, name, src) {
  const fix = (x) => (!x.src && x.name === name ? { ...x, src } : x);
  return { ...p, video: p.video.map(fix), overlay: (p.overlay || []).map(fix), audio: p.audio.map(fix), ...(p.bg?.kind === 'image' ? { bg: fix(p.bg) } : {}) };
}
