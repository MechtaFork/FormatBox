// Видеоредактор, этап 7б: эффекты клипа (главного и «поверх»): размытие, свечение, зерно, виньетка, пиксели, VHS,
// тряска. Поле клипа effects = { id: сила 1..100 }. Числа считаются здесь - и для просмотра (окно рисует то же
// размытие, те же клетки, ту же тряску), и для плана ffmpeg (сегменты графа ниже). Размеры - в долях кадра.

export const EFFECTS = ['blur', 'glow', 'grain', 'vignette', 'pixelate', 'vhs', 'shake'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r3 = (v) => String(Math.round(v * 1000) / 1000);

export function cleanEffects(e) {
  const out = {};
  if (!e || typeof e !== 'object') return out;
  for (const id of EFFECTS) { const k = Math.round(+e[id]); if (Number.isFinite(k) && k > 0) out[id] = clamp(k, 1, 100); }
  return out;
}
export const effectsOf = (c) => cleanEffects(c && c.effects);
export const hasEffects = (c) => Object.keys(effectsOf(c)).length > 0;

// Числа эффекта для кадра высотой H (точки)
export const blurSigma = (k, H) => (k / 100) * (H / 36);                 // до 20 точек на 720
export const pixelCell = (k, H) => Math.max(2, Math.round(2 + (k / 100) * (H / 24)));
export const glowK = (k) => Math.max(30, k);                           // свечение - размытая копия не меньше 30
export const vignetteAngle = (k) => Math.PI / 8 + (k / 100) * (Math.PI / 3);
// множитель яркости виньетки на расстоянии d от центра (доля полудиагонали), как vf_vignette: cos^4, дальше 1 - 0
export const vignetteFactor = (k, d) => { if (d > 1) return 0; const c = Math.cos(vignetteAngle(k) * d); return c * c * c * c; };
export const grainAmp = (k) => Math.round(k * 0.4);
export const vhsNoise = (k) => Math.round(4 + k * 0.1);
export const vhsSat = (k) => 1 + k / 400;
export const vhsShift = (k, H) => Math.max(1, Math.round((k / 100) * (H / 90)));
// Тряска: кадр увеличен в z = 1 + 2*amp (края не видны), окно кадра ходит по синусам; сдвиг картинки (доли кадра)
// в момент t от начала клипа - обратный ходу окна
export const shakeAmp = (k) => (k / 100) * 0.04;
export const shakeAt = (k, t) => { const a = shakeAmp(k); return { dx: -a * Math.sin(t * 31), dy: -a * Math.cos(t * 27), z: 1 + 2 * a }; };

// Сегменты графа ffmpeg для клипа главной дорожки: вход метка inL - кадр w x h, выход outL - тот же размер (дальше
// склейка); без эффектов - null. У «поверх» эффектов пока нет (у слоя своя прозрачность и свой размер)
export function effectSegs(c, inL, outL, tag, w, h) {
  const e = effectsOf(c);
  const ids = EFFECTS.filter((id) => e[id]);
  if (!ids.length) return null;
  const segs = [];
  let cur = inL;
  ids.forEach((id, i) => {
    const k = e[id];
    const nx = i === ids.length - 1 ? outL : `${tag}e${i}`;
    if (id === 'blur') segs.push(`[${cur}]gblur=sigma=${r3(blurSigma(k, h))}[${nx}]`);
    else if (id === 'glow') {
      // «экран» считается в RGB (в YUV цветовые плоскости смешались бы не так, как в просмотре)
      segs.push(`[${cur}]format=gbrp,split[${tag}g${i}a][${tag}g${i}b]`);
      segs.push(`[${tag}g${i}b]gblur=sigma=${r3(blurSigma(glowK(k), h))}[${tag}g${i}c]`);
      segs.push(`[${tag}g${i}a][${tag}g${i}c]blend=all_mode=screen:all_opacity=${r3(k / 100)},format=yuv420p[${nx}]`);
    } else if (id === 'grain') segs.push(`[${cur}]noise=alls=${grainAmp(k)}:allf=t+u[${nx}]`);
    // виньетка в RGB - множитель на сами цвета, как в просмотре (в YUV узкого диапазона темнело бы сильнее)
    else if (id === 'vignette') segs.push(`[${cur}]format=rgb24,vignette=angle=${r3(vignetteAngle(k))}:dither=0,format=yuv420p[${nx}]`);
    else if (id === 'pixelate') {
      const n = pixelCell(k, h);
      segs.push(`[${cur}]scale=${Math.max(2, Math.round(w / n))}:${Math.max(2, Math.round(h / n))}:flags=neighbor,scale=${w}:${h}:flags=neighbor[${nx}]`);
    }
    else if (id === 'vhs') { const d = vhsShift(k, h); segs.push(`[${cur}]format=gbrp,rgbashift=rh=${-d}:bh=${d},format=yuv420p,noise=alls=${vhsNoise(k)}:allf=t,eq=saturation=${r3(vhsSat(k))}[${nx}]`); }
    else if (id === 'shake') {
      const a = shakeAmp(k), z = 1 + 2 * a;
      segs.push(`[${cur}]scale=${Math.round(w * z / 2) * 2}:${Math.round(h * z / 2) * 2},crop=${w}:${h}:x='(iw-${w})/2+${r3(a * w)}*sin(t*31)':y='(ih-${h})/2+${r3(a * h)}*cos(t*27)'[${nx}]`);
    }
    cur = nx;
  });
  return segs;
}

// Зерно для просмотра: как noise у ffmpeg на YUV - равномерный шум ±s/2 в яркости и в обеих цветовых плоскостях,
// переведённый в RGB так, как его покажет проигрыватель (BT.601, узкий диапазон). rnd - 0..1. Меняет RGBA на месте
export function addNoise(d, s, rnd = Math.random) {
  if (!(s > 0)) return;
  for (let i = 0; i < d.length; i += 4) {
    const y = (rnd() - 0.5) * s, u = (rnd() - 0.5) * s, v = (rnd() - 0.5) * s;
    d[i] += 1.164 * y + 1.596 * v; d[i + 1] += 1.164 * y - 0.392 * u - 0.813 * v; d[i + 2] += 1.164 * y + 2.017 * u;
  }
}
// Насыщенность для просмотра VHS (как eq=saturation: цветовые плоскости вокруг серого, яркость BT.601 та же)
export function saturate(d, s) {
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    for (let c = 0; c < 3; c++) d[i + c] = y + (d[i + c] - y) * s;
  }
}
// Сдвиг каналов VHS для просмотра (rgbashift rh=-n bh=n, края тянутся): красный берётся правее на n, синий - левее
export function shiftRB(d, W, H, n) {
  const src = d.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    d[o] = src[(y * W + Math.min(W - 1, x + n)) * 4];
    d[o + 2] = src[(y * W + Math.max(0, x - n)) * 4 + 2];
  }
}

// Правка (новый проект): эффект id силой k у клипа главной дорожки; k <= 0 - убрать; замок - ничего
export function setEffect(p, cid, id, k) {
  if (!EFFECTS.includes(id) || p.tracks?.find((t) => t.id === 'main')?.locked) return p;
  const c = p.video.find((x) => x.id === cid);
  if (!c) return p;
  const e = { ...effectsOf(c) };
  const v = Math.round(+k);
  if (Number.isFinite(v) && v > 0) e[id] = clamp(v, 1, 100); else delete e[id];
  const n = { ...c, effects: e };
  if (!Object.keys(e).length) delete n.effects;
  return { ...p, video: p.video.map((x) => (x.id === cid ? n : x)) };
}
