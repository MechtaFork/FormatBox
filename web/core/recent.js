// Видеоредактор, этап 11: автосохранение и недавние проекты. Ядро без окна: список недавних - чистая функция,
// окно хранит его в localStorage (fb.recent) и автосохранение - в fb.autosave. Файлы клипов в проект не входят
// (как и в .fbproj): при открытии пропавшие узнаются по имени, стикеры рисуются заново.

export const RECENT_MAX = 8;
export const RECENT_BYTES = 1500000;            // проект больше (LUT и т.п.) в недавние не кладётся - место localStorage
export const AUTOSAVE_DELAY = 1200;             // мс тишины после правки

const isItem = (e) => e && typeof e.id === 'string' && typeof e.json === 'string' && Number.isFinite(e.savedAt);
// Новый список: запись наверх, тот же id - заменяется, не больше RECENT_MAX, слишком большие и битые - выпадают
export function addRecent(list, entry) {
  const prev = Array.isArray(list) ? list.filter(isItem) : [];
  if (!isItem(entry) || entry.json.length > RECENT_BYTES) return prev.slice(0, RECENT_MAX);
  return [entry, ...prev.filter((e) => e.id !== entry.id)].slice(0, RECENT_MAX);
}
export const removeRecent = (list, id) => (Array.isArray(list) ? list.filter((e) => isItem(e) && e.id !== id) : []);
// Есть ли что сохранять: хоть один клип, звук, подпись или «поверх»
export const hasContent = (p) => p.video.length + (p.overlay || []).length + p.audio.length + p.text.length > 0;
// Название проекта: имя первого клипа (или звука, или текст подписи) без расширения
export function projectTitle(p) {
  const n = p.video[0]?.name || (p.overlay || [])[0]?.name || p.audio[0]?.name || p.text[0]?.text || '';
  return String(n).replace(/\.[a-z0-9]{1,5}$/i, '').slice(0, 60);
}
export const newProjectId = (rnd = Math.random) => `p${Date.now().toString(36)}${Math.floor(rnd() * 1e6).toString(36)}`;
