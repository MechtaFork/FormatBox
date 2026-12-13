// Медиа видеоредактора (П-705, планка Алексея: «полноценный видеоредактор», как CapCut): все открытые файлы - плитками
// слева от просмотра; импорт кладёт файл сюда, на дорожку - щелчком «+» или перетаскиванием на нужную дорожку и время.
// Здесь только счёт, без DOM: список плиток, счётчики по видам, сколько раз файл стоит на дорожках, куда ляжет брошенный.

export const KINDS = ['all', 'video', 'image', 'audio'];

const norm = (s) => String(s ?? '').toLocaleLowerCase('ru').normalize('NFC').trim();

/** Сколько раз каждый источник стоит в проекте (главная дорожка, поверх, звук): Map src -> число. */
export function usesOf(p) {
  const out = new Map();
  for (const x of [...(p?.video || []), ...(p?.overlay || []), ...(p?.audio || [])]) if (x && x.src) out.set(x.src, (out.get(x.src) || 0) + 1);
  return out;
}

/**
 * Плитки: meta - [{ key, name, kind, dur }] в порядке импорта (повтор ключа - один раз, первая запись). Отбор по виду
 * (KINDS; чужой вид - как all) и строке поиска (без регистра, по имени). К каждой плитке - uses (сколько раз на дорожках).
 */
export function binItems(p, meta, { kind = 'all', query = '' } = {}) {
  const uses = usesOf(p), k = KINDS.includes(kind) ? kind : 'all', q = norm(query), seen = new Set(), out = [];
  for (const m of meta || []) {
    if (!m || !m.key || seen.has(m.key)) continue;
    seen.add(m.key);
    if (k !== 'all' && m.kind !== k) continue;
    if (q && !norm(m.name).includes(q)) continue;
    out.push({ ...m, uses: uses.get(m.key) || 0 });
  }
  return out;
}

/** Счётчики на кнопках отбора: { all, video, image, audio } (повторы ключей - один раз). */
export function kindCounts(meta) {
  const c = { all: 0, video: 0, image: 0, audio: 0 }, seen = new Set();
  for (const m of meta || []) {
    if (!m || !m.key || seen.has(m.key)) continue;
    seen.add(m.key);
    c.all += 1;
    if (m.kind in c && m.kind !== 'all') c[m.kind] += 1;
  }
  return c;
}

/**
 * Куда ляжет файл вида kind, брошенный на дорожку laneKind ('main' | 'overlay' | 'audio' | 'text' | null - мимо дорожек)
 * в точке x px при pxPerSec: { action: 'clip' | 'overlay' | 'audio', start }. Звук - всегда на дорожку звука (на неё -
 * в точку броска, на другую - тоже в точку). Видео и фото: на дорожку «поверх» - поверх в точку броска; иначе - в конец
 * главной дорожки (start = null: место решает главная дорожка, клипы на ней идут встык).
 */
export function dropTarget(laneKind, x, pxPerSec, kind) {
  const pps = pxPerSec > 0 && Number.isFinite(pxPerSec) ? pxPerSec : 1;
  const at = Math.max(0, (Number.isFinite(x) ? x : 0) / pps);
  if (kind === 'audio') return { action: 'audio', start: at };
  if (laneKind === 'overlay') return { action: 'overlay', start: at };
  return { action: 'clip', start: null };
}

/** Длительность на плитке: «0:07», «1:05», «1:02:03»; не число или < 0 - «0:00». */
export function fmtDur(s) {
  const t = Number.isFinite(s) && s > 0 ? Math.round(s) : 0;
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  const two = (v) => String(v).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}
