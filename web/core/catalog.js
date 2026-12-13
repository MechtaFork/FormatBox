// Каталог форматов для выбора «во что» (сетка по видам с поиском) и строки «Конвертировать [из] в [в]».
// Только данные и правила, без окна: окно - app/picker.js.
import { FORMATS, targetsFor, kindOf } from './formats.js';

export const KINDS = ['video', 'audio', 'image', 'doc', 'archive', 'mesh'];

// Что можно получить из файла каждого вида (для строки «из любого файла в ...»): объединение целей
export function allTargets({ desktop = false } = {}) {
  const out = [];
  for (const ext of Object.keys(FORMATS)) for (const x of targetsFor(ext, { desktop })) if (!out.includes(x)) out.push(x);
  return out;
}

// Входные форматы по видам (для «из [формат]»)
export function allSources() {
  return Object.keys(FORMATS).filter((ext) => KINDS.includes(FORMATS[ext].kind));
}

// Сетка: [{ kind, list }] в порядке KINDS, пустые виды не показываются; порядок форматов внутри вида сохраняется
export function groupFormats(list) {
  const groups = [];
  for (const kind of KINDS) {
    const inKind = list.filter((x) => kindOf(x) === kind);
    if (inKind.length) groups.push({ kind, list: inKind });
  }
  return groups;
}

// Слова поиска: другие имена формата и вида (ru/en), чтобы «jpeg», «фото», «музыка», «3d» находили своё
const WORDS = {
  jpg: 'jpeg jpe фото photo', png: 'фото photo прозрачный transparent', webp: 'сайт web', heic: 'heif айфон iphone', tiff: 'tif',
  mp3: 'музыка music песня song', wav: 'cd wave', m4a: 'aac apple', ogg: 'vorbis', aiff: 'aif',
  mp4: 'h264 телефон phone', mkv: 'matroska', mov: 'quicktime apple', gif: 'анимация animation',
  pdf: 'документ печать print', docx: 'word ворд', odt: 'libreoffice', md: 'markdown', txt: 'текст text', html: 'сайт web',
  zip: 'архив archive', '7z': '7-zip', 'tar.gz': 'tgz gzip', stl: '3d печать print', '3mf': '3d печать print', obj: '3d', glb: 'gltf 3d', ply: '3d',
};
const KIND_WORDS = {
  video: 'видео video ролик', audio: 'звук audio музыка music', image: 'картинка картинки image фото photo',
  doc: 'документ документы doc docs', archive: 'архив архивы archive', mesh: '3d модель model печать',
};

export function matches(ext, query) {
  const q = String(query || '').trim().toLowerCase().replace(/^\./, '');
  if (!q) return true;
  const hay = `${ext} ${WORDS[ext] || ''} ${KIND_WORDS[kindOf(ext)] || ''}`.toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

export function searchFormats(list, query) {
  return list.filter((x) => matches(x, query));
}

// Строка «из [from] в [to]»: годится ли пара. from '' - «любой файл»
export function canConvert(from, to, { desktop = false } = {}) {
  if (!to) return false;
  if (!from) return allTargets({ desktop }).includes(to);
  return targetsFor(from, { desktop }).includes(to);
}

// Цель для нового файла: желанная из строки «в [формат]», если файлу она доступна, иначе обычная
export function targetFor(job, wanted, fallback, { desktop = false } = {}) {
  if (wanted && targetsFor(job.ext, { desktop }).includes(wanted)) return wanted;
  return fallback;
}

// Быстрые пары на главном экране (как у сайтов-конвертеров): только те, что программа умеет
export const POPULAR = [['mp4', 'mp3'], ['heic', 'jpg'], ['png', 'webp'], ['mov', 'mp4'], ['wav', 'mp3'], ['docx', 'pdf'], ['mp4', 'gif'], ['jpg', 'png'], ['stl', '3mf']];
export function popularPairs({ desktop = false } = {}) {
  return POPULAR.filter(([a, b]) => canConvert(a, b, { desktop }));
}

// Цель по умолчанию: полезная, не тот же формат (mp4 -> mp3, а не mp4 -> mp4), если есть другая
const PREF = { video: ['mp4', 'mp3', 'webm'], audio: ['mp3', 'wav'], image: ['png', 'webp', 'jpg'], doc: ['pdf', 'docx', 'txt'], archive: ['zip', '7z'], mesh: ['stl', '3mf'] };
export function defaultTargetFor(ext, { desktop = false } = {}) {
  const kind = kindOf(ext);
  if (kind === 'gcode') return 'gcode';
  const list = targetsFor(ext, { desktop });
  const other = list.filter((x) => x !== ext);
  return (PREF[kind] || []).find((x) => other.includes(x)) || other[0] || list[0] || null;
}

// Пустой конвертер (UI/UX П-677): что он умеет - по видам, первые SHOW форматов и сколько ещё
export const SHOW = 6;
export function kindsOverview() {
  return KINDS.map((kind) => {
    const all = Object.keys(FORMATS).filter((ext) => FORMATS[ext].kind === kind);
    return { kind, shown: all.slice(0, SHOW), more: Math.max(0, all.length - SHOW) };
  });
}
