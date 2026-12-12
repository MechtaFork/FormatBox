// Мутанты нового вида 18.11 (как у сайтов-конвертеров): отступы окон, свои элементы, раскладка, выбор формата,
// редактор; ядро редактора (таймлайн, план ffmpeg) и каталог форматов
const look = 'tests/web/look.spec.js';
const lay = 'tests/web/layout.spec.js';
const tl = 'tests/core/timeline.test.js';
const cat = 'tests/core/catalog.test.js';
export default [
  { name: 'ui: dialog padding back to 16 px', file: 'web/app.css', from: 'dialog { color: var(--text); background: var(--app-base); padding: 24px; }', to: 'dialog { color: var(--text); background: var(--app-base); padding: 14px 16px; }', app: lay, grep: 'окна с воздухом.*glass 1920' },
  { name: 'ui: panels padding 12 px', file: 'web/app.css', from: '.surface { padding: 22px; }', to: '.surface { padding: 12px; }', app: lay, grep: 'панели с воздухом.*glass 1920' },
  { name: 'ui: system checkbox', file: 'web/app.css', from: '-webkit-appearance: none; appearance: none; flex: none; width: 20px;', to: 'flex: none; width: 20px;', app: look, grep: 'нет системных элементов.*glass' },
  { name: 'ui: group as fieldset', file: 'web/app/panel.js', from: "const fs = el('div', { class: `group g-${g.split('.').pop()}`, role: 'group', 'aria-label': t(g) }, el('h4', { text: t(g) }));", to: "const fs = el('fieldset', {}, el('legend', { text: t(g) }));", app: look, grep: 'нет системных элементов.*light' },
  { name: 'ui: video preview with system controls', file: 'web/app/panel.js', from: "preload: 'metadata', id: 'videoPreview', playsinline: true });", to: "preload: 'metadata', id: 'videoPreview', playsinline: true, controls: true });", app: look, grep: 'нет системных элементов.*glass' },
  { name: 'ui: empty number without hint', file: 'web/app/panel.js', from: ", placeholder: t(f.ph || (f.group === 'opt.crop' ? 'ph.zero' : 'ph.auto')) });", to: ' });', app: look, grep: 'подсказка' },
  { name: 'ui: preview above fields', file: 'web/app.css', from: '.job-settings .settings-grid { display: grid; grid-template-columns: minmax(260px, 420px) minmax(0, 1fr);', to: '.job-settings .settings-grid { display: grid; grid-template-columns: minmax(0, 1fr);', app: look, grep: '1920: предпросмотр' },
  { name: 'ui: popup past the page edge', file: 'web/app/picker.js', from: '  const hi = Math.min(innerWidth - M, host ? host.right : innerWidth - M);', to: '  const hi = innerWidth;', app: look, grep: 'список форматов.*700' },
  { name: 'ui: remove button floats mid row', file: 'web/app.css', from: '  .job .acts .job-remove { position: absolute; top: 12px; right: 12px; }', to: '', app: look, grep: '360: строка файла' },
  { name: 'ui: tall tool cards on phone', file: 'web/app.css', from: '  .tool-card { display: grid; grid-template-columns: 52px 1fr;', to: '  .tool-card { display: flex; grid-template-columns: 52px 1fr;', app: look, grep: '360: карточка' },
  { name: 'ui: zoom does nothing', file: 'web/app/editor.js', from: "  $('#edZoomIn').addEventListener('click', () => setZoom(zoom * 1.6));", to: "  $('#edZoomIn').addEventListener('click', () => {});", app: look, grep: 'редактор 1920' },
  { name: 'ui: ruler labels crowd', file: 'web/app/editor.js', from: '.find((x) => x * k >= 64) || 600;', to: '.find((x) => x * k >= 8) || 600;', app: look, grep: 'редактор 1920' },
  { name: 'ui: «to» word alone on phone', file: 'web/app.css', from: '.nowrap { white-space: nowrap; display: inline-flex;', to: '.nowrap { display: contents;', app: look, grep: '360 главный' },
  { name: 'ui: light inputs grey as panel', file: 'web/app.css', from: '  background-color: #ffffff; border-color: rgba(27, 32, 48, 0.3);', to: '', app: look, grep: 'светлая тема: поля' },
  { name: 'ui: settings wiped by progress redraw', file: 'web/app/main.js', from: '      let box = keep;', to: '      let box = null;', app: 'tests/web/review.spec.js', grep: 'ревью №3' },
  { name: 'tl: transition overlap not clamped', file: 'web/core/timeline.js', from: '  return Math.min(c.trans.dur, clipLen(c) / 2, clipLen(video[i - 1]) / 2);', to: '  return c.trans.dur;', test: tl },
  { name: 'tl: trim past the clip end', file: 'web/core/timeline.js', from: '    let b = clamp(num(outS, c.out), 0, c.dur);', to: '    let b = num(outS, c.out);', test: tl },
  { name: 'tl: new edit keeps redo', file: 'web/core/timeline.js', from: '  return { ...h, past, present: next, future: [] };', to: '  return { ...h, past, present: next, future: h.future };', test: tl },
  { name: 'tl: split shortens the film', file: 'web/core/timeline.js', from: '  return Math.abs(videoDuration(q) - videoDuration(p)) > 1e-6 ? p : q;', to: '  return q;', test: tl },
  { name: 'tl: fades longer than the piece', file: 'web/core/timeline.js', from: "      n.fadeOut = clamp(num('fadeOut' in patch ? patch.fadeOut : n.fadeOut, 0), 0, len / 2);", to: "      n.fadeOut = clamp(num('fadeOut' in patch ? patch.fadeOut : n.fadeOut, 0), 0, len);", test: tl },
  { name: 'plan: transitions start at zero', file: 'web/core/editplan.js', from: ':offset=${r3(lay[k].start)}', to: ':offset=0', test: tl },
  { name: 'plan: speed ignored in sound', file: 'web/core/editplan.js', from: '  while (s > 2 + 1e-9) { parts.push(2); s /= 2; }', to: '', test: tl },
  { name: 'cat: default is the same format', file: 'web/core/catalog.js', from: '  const other = list.filter((x) => x !== ext);', to: '  const other = list;', test: cat },
  { name: 'cat: search ignores synonyms', file: 'web/core/catalog.js', from: "  const hay = `${ext} ${WORDS[ext] || ''} ${KIND_WORDS[kindOf(ext)] || ''}`.toLowerCase();", to: '  const hay = ext;', test: cat },
  { name: 'serve: foreign server taken for ours', file: 'tools/check-serve.mjs', from: '  if (who === name) return { port: preferred, reused: true, server: null };', to: '  if (who !== null) return { port: preferred, reused: true, server: null };', test: 'tests/tools/check-serve.test.js' },
  { name: 'help: editor section only in ru', file: 'web/core/help.js', from: "  { id: 'editor', title: 'Video editor', text: [", to: "  { id: 'editor2', title: 'Video editor', text: [", test: 'tests/core/help.test.js' },
];
