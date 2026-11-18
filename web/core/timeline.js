// Видеоредактор: ядро таймлайна без окна. Проект - простые данные; каждая правка возвращает НОВЫЙ проект
// (старый не меняется) - на этом стоят отмена и повтор. Время - секунды.
//
// Дорожки первой версии:
//   video - клипы встык по порядку (видео и картинки), у клипа обрезка in/out по исходнику, скорость, переход В него;
//   audio - музыка и звук: своё место start, обрезка, громкость, затухание в начале и в конце;
//   text  - подписи: start/end, размер, цвет, место, шрифт.
export const MIN_LEN = 0.1;            // короче клип не обрезать
export const IMAGE_LEN = 3;            // картинка по умолчанию, с
export const IMAGE_MAX = 600;          // картинку можно растянуть до 10 мин
export const SPEEDS = [0.25, 4];
export const TRANSITIONS = ['fade', 'slide'];
export const TRANS_MAX = 2;
export const ASPECTS = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [1080, 1080] };
export const TEXT_POS = ['top', 'center', 'bottom'];
export const FONTS = ['sans', 'serif', 'mono', 'round'];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const round3 = (v) => Math.round(v * 1000) / 1000;

export function newProject(aspect = '16:9') {
  return { v: 1, aspect: ASPECTS[aspect] ? aspect : '16:9', nextId: 1, video: [], audio: [], text: [] };
}

const withId = (p, item) => ({ project: { ...p, nextId: p.nextId + 1 }, item: { ...item, id: p.nextId } });

// ---------- длины и раскладка ----------
export const clipLen = (c) => (c.out - c.in) / c.speed;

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
  for (const a of p.audio) d = Math.max(d, a.start + (a.out - a.in));
  for (const x of p.text) d = Math.max(d, x.end);
  return d;
}

// Что видно в момент t: клип a (и клип b с долей mix во время перехода); srcT - время в исходнике
export function frameAt(p, t) {
  const l = layout(p);
  if (!l.length || t < 0 || t > l[l.length - 1].end) return null;
  let i = l.findIndex((x) => t < x.end);
  if (i < 0) i = l.length - 1;
  const src = (k, tt) => { const c = p.video[k]; return clamp(c.in + (tt - l[k].start) * c.speed, c.in, c.out); };
  const next = l[i + 1];
  if (next && next.overlap > 0 && t >= next.start) {
    return { a: p.video[i], aT: src(i, t), b: p.video[i + 1], bT: src(i + 1, t), mix: (t - next.start) / next.overlap, type: p.video[i + 1].trans.type };
  }
  return { a: p.video[i], aT: src(i, t), b: null, bT: 0, mix: 0, type: null };
}

export function textsAt(p, t) {
  return p.text.filter((x) => t >= x.start && t < x.end);
}

// ---------- видеодорожка ----------
export function addClip(p, { src, name = '', kind = 'video', dur, hasAudio = kind === 'video' }, index = p.video.length) {
  const image = kind === 'image';
  const full = image ? IMAGE_MAX : Math.max(MIN_LEN, num(dur, MIN_LEN));
  const len = image ? IMAGE_LEN : full;
  const { project, item } = withId(p, { src, name, kind, dur: full, in: 0, out: len, speed: 1, volume: 1, trans: null, hasAudio: !image && Boolean(hasAudio) });
  const video = [...p.video];
  video.splice(clamp(Math.round(index), 0, video.length), 0, item);
  return { ...project, video };
}

const mapClip = (p, id, fn) => {
  if (!p.video.some((c) => c.id === id)) return p;
  return { ...p, video: p.video.map((c) => (c.id === id ? fn(c) : c)) };
};

export function removeClip(p, id) {
  const video = p.video.filter((c) => c.id !== id);
  if (video.length === p.video.length) return p;
  // первому клипу переход не нужен
  if (video[0]?.trans) video[0] = { ...video[0], trans: null };
  return { ...p, video };
}

export function moveClip(p, id, to) {
  const from = p.video.findIndex((c) => c.id === id);
  if (from < 0) return p;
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
  const t = TRANSITIONS.includes(type) ? { type, dur: clamp(num(dur, 0.5), 0.1, TRANS_MAX) } : null;
  return mapClip(p, id, (c) => ({ ...c, trans: t }));
}

// Разрезать клип под отметкой t (время таймлайна): две половины по исходнику, переход остаётся у первой
export function splitAt(p, t) {
  const l = layout(p);
  const i = l.findIndex((x) => t > x.start + MIN_LEN / 2 && t < x.end - MIN_LEN / 2);
  if (i < 0) return p;
  const c = p.video[i];
  const cut = round3(c.in + (t - l[i].start) * c.speed);
  if (cut - c.in < MIN_LEN || c.out - cut < MIN_LEN) return p;
  const left = { ...c, out: cut };
  const right = { ...c, id: p.nextId, in: cut, trans: null };
  const video = [...p.video];
  video.splice(i, 1, left, right);
  const q = { ...p, nextId: p.nextId + 1, video };
  // половинки короче - переходы у краёв стали бы короче и сдвинули всё после: такой разрез не делаем
  return Math.abs(videoDuration(q) - videoDuration(p)) > 1e-6 ? p : q;
}

export function setAspect(p, aspect) {
  return ASPECTS[aspect] ? { ...p, aspect } : p;
}

// ---------- звук ----------
export function addAudio(p, { src, name = '', dur, start = 0 }) {
  const d = Math.max(MIN_LEN, num(dur, MIN_LEN));
  const { project, item } = withId(p, { src, name, dur: d, in: 0, out: d, start: Math.max(0, num(start, 0)), volume: 1, fadeIn: 0, fadeOut: 0 });
  return { ...project, audio: [...p.audio, item] };
}

export function updateAudio(p, id, patch) {
  if (!p.audio.some((a) => a.id === id)) return p;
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
      const len = n.out - n.in;
      // затухания вместе не длиннее самого куска
      n.fadeIn = clamp(num('fadeIn' in patch ? patch.fadeIn : n.fadeIn, 0), 0, len / 2);
      n.fadeOut = clamp(num('fadeOut' in patch ? patch.fadeOut : n.fadeOut, 0), 0, len / 2);
      return n;
    }),
  };
}

export function removeAudio(p, id) {
  const audio = p.audio.filter((a) => a.id !== id);
  return audio.length === p.audio.length ? p : { ...p, audio };
}

// Громкость дорожки звука в момент t своего куска (для предпросмотра и законов): затухание линейное
export function audioGain(a, t) {
  const len = a.out - a.in;
  const local = t - a.start;
  if (local < 0 || local > len) return 0;
  let g = a.volume;
  if (a.fadeIn > 0 && local < a.fadeIn) g *= local / a.fadeIn;
  if (a.fadeOut > 0 && local > len - a.fadeOut) g *= (len - local) / a.fadeOut;
  return g;
}

// ---------- подписи ----------
export function addText(p, { text = '', start = 0, end }) {
  const s = Math.max(0, num(start, 0));
  const e = Math.max(s + MIN_LEN, num(end, s + 3));
  const { project, item } = withId(p, { text: String(text), start: s, end: e, size: 48, color: '#ffffff', pos: 'bottom', font: 'sans' });
  return { ...project, text: [...p.text, item] };
}

export function updateText(p, id, patch) {
  if (!p.text.some((x) => x.id === id)) return p;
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
      if ('pos' in patch && TEXT_POS.includes(patch.pos)) n.pos = patch.pos;
      if ('font' in patch && FONTS.includes(patch.font)) n.font = patch.font;
      return n;
    }),
  };
}

export function removeText(p, id) {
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
  return JSON.stringify({ app: 'FormatBox', kind: 'video-project', ...p, video: p.video.map(strip), audio: p.audio.map(strip) });
}

export function loadProject(json) {
  let d;
  try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch { throw new Error('bad-project'); }
  if (!d || d.kind !== 'video-project' || d.v !== 1 || !Array.isArray(d.video) || !Array.isArray(d.audio) || !Array.isArray(d.text)) throw new Error('bad-project');
  let p = newProject(d.aspect);
  for (const c of d.video) {
    p = addClip(p, { src: null, name: String(c.name || ''), kind: c.kind === 'image' ? 'image' : 'video', dur: c.dur, hasAudio: c.hasAudio });
    const id = p.video[p.video.length - 1].id;
    p = trimClip(p, id, c.in, c.out);
    p = setSpeed(p, id, c.speed);
    p = setClipVolume(p, id, c.volume ?? 1);
    if (c.trans) p = setTransition(p, id, c.trans.type, c.trans.dur);
  }
  for (const a of d.audio) {
    p = addAudio(p, { src: null, name: String(a.name || ''), dur: a.dur, start: a.start });
    p = updateAudio(p, p.audio[p.audio.length - 1].id, a);
  }
  for (const x of d.text) {
    p = addText(p, x);
    p = updateText(p, p.text[p.text.length - 1].id, x);
  }
  return p;
}

// Клипы без файла (после открытия проекта): им надо подставить файл с тем же именем
export function missingSources(p) {
  return [...p.video, ...p.audio].filter((x) => !x.src).map((x) => x.name);
}

export function attachSource(p, name, src) {
  const fix = (x) => (!x.src && x.name === name ? { ...x, src } : x);
  return { ...p, video: p.video.map(fix), audio: p.audio.map(fix) };
}
