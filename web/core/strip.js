// Видеоредактор, этап 1 (шкала), ядро без окна: миниатюры кадров (сколько и с каких мест исходника), волна звука
// (пики), J/K/L (скорость просмотра), клавиши одной таблицей, удаление выделенного на всех дорожках.
import { removeAudio, removeText } from './timeline.js';
import { removeClips } from './snap.js';
import { removeOverlay } from './tracks.js';

// ---------- миниатюры ----------
// Время исходника для каждой миниатюры клипа шириной widthPx при ширине миниатюры thumbW: середина ячейки,
// округлённая до step (кэш по src+время не разрастается при каждом сдвиге масштаба). Всегда в [in, out).
export const THUMB_STEP = 0.1;
export function thumbTimes(clip, widthPx, thumbW, step = THUMB_STEP) {
  if (!(widthPx > 0) || !(thumbW > 0)) return [];
  const n = Math.max(1, Math.ceil(widthPx / thumbW));
  const span = clip.out - clip.in;
  const last = Math.max(clip.in, clip.out - 0.01);
  const out = [];
  for (let i = 0; i < n; i++) {
    const mid = Math.min(widthPx, (i + 0.5) * thumbW) / widthPx;
    const t = Math.round(Math.round((clip.in + span * mid) / step) * step * 1000) / 1000;
    out.push(Math.min(last, Math.max(clip.in, t)));
  }
  return out;
}

// ---------- волна ----------
// Пики: на каждый из buckets кусков - наибольшая громкость |x| по всем каналам (0..1).
export function peaks(channels, buckets) {
  const n = Math.max(0, Math.floor(buckets));
  const out = new Float32Array(n);
  const len = channels.length ? channels[0].length : 0;
  if (!n || !len) return out;
  for (const ch of channels) {
    for (let b = 0; b < n; b++) {
      const a = Math.floor((b * len) / n), z = Math.max(a + 1, Math.floor(((b + 1) * len) / n));
      let m = out[b];
      for (let i = a; i < z && i < len; i++) { const v = Math.abs(ch[i]); if (v > m) m = v; }
      out[b] = Math.min(1, m);
    }
  }
  return out;
}

// Кусок волны [from, to) секунд исходника в cols столбцов (пики идут с частотой rate в секунду): каждый столбец -
// наибольший пик своего отрезка, так узкая громкая щёлочка не пропадает при мелком масштабе.
export function peakSlice(pk, rate, from, to, cols) {
  const n = Math.max(0, Math.floor(cols));
  const out = new Float32Array(n);
  if (!n || !pk.length || !(to > from)) return out;
  for (let c = 0; c < n; c++) {
    const a = Math.max(0, Math.floor((from + ((to - from) * c) / n) * rate));
    const z = Math.min(pk.length, Math.max(a + 1, Math.ceil((from + ((to - from) * (c + 1)) / n) * rate)));
    let m = 0;
    for (let i = a; i < z; i++) if (pk[i] > m) m = pk[i];
    out[c] = m;
  }
  return out;
}

// Высота столбца волны 0..1 по громкости в децибелах (как в CapCut): тихая речь -30 дБ видна, а не ниточкой;
// ниже WAVE_FLOOR дБ - ноль, 0 дБ - вся высота, по возрастанию.
export const WAVE_FLOOR = -54;
export function waveHeight(v) {
  if (!(v > 0)) return 0;
  const db = 20 * Math.log10(Math.min(1, v));
  return Math.max(0, Math.min(1, (db - WAVE_FLOOR) / -WAVE_FLOOR));
}

// ---------- J/K/L ----------
// L - вперёд (каждое следующее нажатие вдвое быстрее), J - так же назад, K - стоп. Как в CapCut и Premiere.
export const SHUTTLE_MAX = 8;
export function shuttle(rate, key) {
  if (key === 'k') return 0;
  if (key === 'l') return rate <= 0 ? 1 : Math.min(SHUTTLE_MAX, rate * 2);
  if (key === 'j') return rate >= 0 ? -1 : Math.max(-SHUTTLE_MAX, rate * 2);
  return rate;
}

// ---------- клавиши ----------
// Одна таблица на всё окно (и на справку): клавиша, Ctrl, Shift -> действие. Ctrl+S не режет (это «сохранить»).
export const KEYS = [
  { key: ' ', act: 'play' },
  { key: 'j', act: 'shuttle-j' }, { key: 'k', act: 'shuttle-k' }, { key: 'l', act: 'shuttle-l' },
  { key: 's', act: 'split' },
  { key: 'delete', act: 'delete' }, { key: 'backspace', act: 'delete' },
  { key: 'z', ctrl: true, act: 'undo' },
  { key: 'z', ctrl: true, shift: true, act: 'redo' }, { key: 'y', ctrl: true, act: 'redo' },
  { key: 'a', ctrl: true, act: 'select-all' },
  { key: 'escape', act: 'select-none' },
  { key: 'n', act: 'magnet' },
  { key: 'arrowleft', act: 'step-back' }, { key: 'arrowright', act: 'step-fwd' },
  { key: 'arrowleft', shift: true, act: 'jump-back' }, { key: 'arrowright', shift: true, act: 'jump-fwd' },
  { key: 'home', act: 'start' }, { key: 'end', act: 'end' },
  { key: '=', ctrl: true, act: 'zoom-in' }, { key: '+', ctrl: true, act: 'zoom-in' }, { key: '-', ctrl: true, act: 'zoom-out' },
  { key: 's', ctrl: true, act: 'save' },
  { key: '+', ctrl: true, shift: true, act: 'zoom-in' },
];

// Буква берётся по месту клавиши (code), если раскладка не латинская: S в русской раскладке - «ы», а резать надо.
export function keyAction({ key = '', code = '', ctrlKey = false, metaKey = false, shiftKey = false, altKey = false } = {}) {
  if (altKey) return null;
  let k = key === 'Spacebar' ? ' ' : key.toLowerCase();
  if (k.length === 1 && !/[a-z0-9 =+\-]/.test(k) && /^Key[A-Z]$/.test(code)) k = code.slice(3).toLowerCase();
  const ctrl = ctrlKey || metaKey;
  const hit = KEYS.find((x) => x.key === k && Boolean(x.ctrl) === ctrl && Boolean(x.shift) === shiftKey);
  return hit ? hit.act : null;
}

// ---------- выделение ----------
// Удалить всё выделенное (список { track, id }): видео - со сдвигом (ripple), звук и подписи - сами по себе.
export function removeSelection(p, sel, { ripple = true } = {}) {
  const ids = (track) => sel.filter((s) => s.track === track).map((s) => s.id);
  let q = removeClips(p, ids('video'), { ripple });
  for (const id of ids('audio')) q = removeAudio(q, id);
  for (const id of ids('text')) q = removeText(q, id);
  for (const id of ids('overlay')) q = removeOverlay(q, id);
  return q;
}

// Щелчок по клипу: без Ctrl/Shift - только он; с Ctrl/Shift - добавить или убрать из выделения
export function toggleSelect(sel, item, add) {
  const same = (s) => s.track === item.track && s.id === item.id;
  if (!add) return [item];
  return sel.some(same) ? sel.filter((s) => !same(s)) : [...sel, item];
}
