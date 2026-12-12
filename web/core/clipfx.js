// Видеоредактор, этап 3 (клип), ядро без окна и без импорта других модулей редактора: реверс, кривые скорости,
// поворот / отражение / кадрирование, место и размер в кадре, прозрачность, режим наложения, хромакей, стоп-кадр.
// Всё - поля клипа; fx(c) даёт полный набор с умолчаниями, cleanFx - границы (и для открытия проекта из файла).

export const ROTS = [0, 90, 180, 270];
export const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'add'];
export const CROP_MAX = 0.45;               // с каждой стороны не больше 45 % - кадр не исчезает
export const FREEZE_LEN = 2;
// Кривые скорости (как наборы в CapCut): множители скорости на равных кусках исходника
export const CURVES = {
  montage: [1.6, 1.6, 0.5, 0.5, 0.5, 0.5, 1.6, 1.6],
  hero: [1.8, 1.8, 0.3, 0.3, 0.3, 1.8, 1.8, 1.8],
  bullet: [2, 2, 0.25, 0.25, 0.25, 0.25, 2, 2],
  jump: [1, 1, 1, 3, 3, 1, 1, 1],
  flashIn: [3, 2.5, 2, 1.5, 1, 1, 1, 1],
  flashOut: [1, 1, 1, 1, 1.5, 2, 2.5, 3],
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);

export const DEFAULT_FX = { reverse: false, stab: false, curve: null, rot: 0, flipH: false, flipV: false, crop: { l: 0, t: 0, r: 0, b: 0 }, x: 0.5, y: 0.5, scale: 1, angle: 0, opacity: 1, blend: 'normal', key: null };

// Границы для любых входных данных (правка из окна или файл проекта)
export function cleanFx(c, patch = {}) {
  const f = { ...DEFAULT_FX, ...pickFx(c) };
  const n = { ...f };
  if ('reverse' in patch) n.reverse = Boolean(patch.reverse);
  if ('stab' in patch) n.stab = Boolean(patch.stab);
  if ('curve' in patch) n.curve = CURVES[patch.curve] ? patch.curve : null;
  if ('rot' in patch) { const r = ((Math.round(num(patch.rot, 0) / 90) * 90) % 360 + 360) % 360; n.rot = r; }
  if ('flipH' in patch) n.flipH = Boolean(patch.flipH);
  if ('flipV' in patch) n.flipV = Boolean(patch.flipV);
  if ('crop' in patch && patch.crop) {
    const cr = { ...f.crop };
    for (const k of ['l', 't', 'r', 'b']) if (k in patch.crop) cr[k] = clamp(num(patch.crop[k], 0), 0, CROP_MAX);
    n.crop = cr;
  }
  // центр клипа может уйти за край кадра (клип «заполнить» в вертикальном кадре едет за человеком - 12.12): -1..2
  if ('x' in patch) n.x = clamp(num(patch.x, f.x), -1, 2);
  if ('y' in patch) n.y = clamp(num(patch.y, f.y), -1, 2);
  if ('scale' in patch) n.scale = clamp(num(patch.scale, f.scale), 0.05, 4);
  if ('angle' in patch) n.angle = clamp(Math.round(num(patch.angle, f.angle) * 100) / 100, -3600, 3600);
  if ('opacity' in patch) n.opacity = clamp(num(patch.opacity, f.opacity), 0, 1);
  if ('blend' in patch) n.blend = BLENDS.includes(patch.blend) ? patch.blend : 'normal';
  if ('key' in patch) {
    const k = patch.key;
    n.key = k && /^#[0-9a-f]{6}$/i.test(k.color || '') ? { color: k.color.toLowerCase(), sim: clamp(num(k.sim, 0.3), 0.01, 1), soft: clamp(num(k.soft, 0.1), 0, 1) } : null;
  }
  return n;
}
const pickFx = (c) => { const o = {}; for (const k of Object.keys(DEFAULT_FX)) if (c && k in c) o[k] = c[k]; return o; };
export const fx = (c) => ({ ...DEFAULT_FX, ...pickFx(c) });
export const isPlainFx = (c) => { const f = fx(c); return f.rot === 0 && !f.flipH && !f.flipV && !f.crop.l && !f.crop.t && !f.crop.r && !f.crop.b && f.x === 0.5 && f.y === 0.5 && f.scale === 1 && f.angle === 0; };

// ---------- время ----------
// Во сколько раз кривая удлиняет клип: среднее 1 / множитель (куски исходника равные)
export function curveFactor(curve) {
  const m = CURVES[curve];
  return m ? m.reduce((s, v) => s + 1 / v, 0) / m.length : 1;
}

// Куски клипа для экспорта: [{ from, to, speed }] по исходнику (to > from), без кривой - один кусок
export function speedSegments(c) {
  const m = CURVES[fx(c).curve];
  if (!m) return [{ from: c.in, to: c.out, speed: c.speed }];
  const step = (c.out - c.in) / m.length;
  return m.map((k, i) => ({ from: c.in + i * step, to: i === m.length - 1 ? c.out : c.in + (i + 1) * step, speed: c.speed * k }));
}

// Время исходника в момент local (секунды от начала клипа на шкале): кривая и реверс; всегда в [in, out]
export function srcAt(c, local) {
  if (c.kind === 'freeze') return c.at ?? c.in;
  const segs = speedSegments(c);
  let t = Math.max(0, local);
  let src = c.out;
  for (const s of segs) {
    const len = (s.to - s.from) / s.speed;
    if (t <= len) { src = s.from + t * s.speed; break; }
    t -= len;
  }
  src = clamp(src, c.in, c.out);
  return fx(c).reverse ? c.in + c.out - src : src;
}

// ---------- прямоугольник в кадре ----------
// Исходник iw x ih после кадрирования и поворота вписывается в W x H, потом scale, центр в (x, y)
export function frameRect(c, iw, ih, W, H) {
  const f = fx(c);
  let cw = iw * (1 - f.crop.l - f.crop.r), ch = ih * (1 - f.crop.t - f.crop.b);
  if (f.rot === 90 || f.rot === 270) [cw, ch] = [ch, cw];
  const k = Math.min(W / cw, H / ch) * f.scale;
  const w = cw * k, h = ch * k;
  return { x: f.x * W - w / 2, y: f.y * H - h / 2, w, h };
}

// ---------- ffmpeg ----------
const r3 = (v) => String(Math.round(v * 1000) / 1000);
// Кадрирование, отражения, поворот - цепочка фильтров видео (пусто, если ничего нет)
// trf - файл движения vidstabdetect (ПК, первый проход): тогда стабилизация vidstab (дрожание -80 %), иначе deshake
// (браузер, клип «назад» - кадры в другом порядке): -25 %
export function stabFilter(trf) {
  return trf ? `vidstabtransform=input=${trf}:smoothing=30:optzoom=1` : 'deshake=rx=32:ry=32:edge=3';
}
export const usesVidstab = (c) => c.kind === 'video' && fx(c).stab && !fx(c).reverse;
export function geomFilters(c, trf = null) {
  const f = fx(c);
  const out = [];
  // стабилизация (п. 12): первой в цепочке, только видео; края - зеркалом / лёгким увеличением, не чёрные
  if (f.stab && c.kind === 'video') out.push(stabFilter(usesVidstab(c) ? trf : null));
  const { l, t, r, b } = f.crop;
  if (l || t || r || b) out.push(`crop=iw*${r3(1 - l - r)}:ih*${r3(1 - t - b)}:iw*${r3(l)}:ih*${r3(t)}`);
  if (f.flipH) out.push('hflip');
  if (f.flipV) out.push('vflip');
  if (f.rot === 90) out.push('transpose=1');
  else if (f.rot === 180) out.push('hflip,vflip');
  else if (f.rot === 270) out.push('transpose=2');
  return out;
}

// Цвет хромакея для ffmpeg: 0xRRGGBB
export const keyColor = (k) => `0x${k.color.slice(1)}`;
