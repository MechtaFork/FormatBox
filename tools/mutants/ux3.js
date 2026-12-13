// Мутанты UI/UX П-677, заход 3 (шапка в среднем и узком окне, очередь панелью, поля обрезки в ряд) - законы tests/web/ux3.spec.js
const app = 'tests/web/ux3.spec.js';
export default [
  { name: 'ux3: broken never found', file: 'web/core/errors.js', from: "export const errorKind = (msg) => (BROKEN.test(String(msg || '')) ? 'broken' : 'failed');", to: "export const errorKind = () => 'failed';", test: 'tests/core/errors.test.js' },
  { name: 'ux3: own code ignored', file: 'web/core/errors.js', from: '  return raw && t(`err.${raw}`) !== `err.${raw}` ? t(`err.${raw}`) : t(`err.${errorKind(raw)}`);', to: '  return t(`err.${errorKind(raw)}`);', test: 'tests/core/errors.test.js' },
];
export const windowMutants = [
  { name: 'ux3 win: tabs stay in header row', file: 'web/app.css', from: '@media (max-width: 1040px) {\n  .tabs { order: 5; width: 100%; }', to: '@media (max-width: 1px) {\n  .tabs { order: 5; width: 100%; }', app, grep: 'шапка 900 px \\(ru\\)' },
  { name: 'ux3 win: phone tabs one row', file: 'web/app.css', from: '  .tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }', to: '', app, grep: 'шапка 380 px \\(ru\\)' },
  { name: 'ux3 win: queue invisible', file: 'web/index.html', from: '<section class="queue surface glass" id="queueBox">', to: '<section class="queue surface" id="queueBox">', app, grep: 'очередь 1400' },
  { name: 'ux3 win: crop auto-fit wraps', file: 'web/app.css', from: 'grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }', to: 'grid-template-columns: repeat(auto-fit, minmax(76px, 1fr)); gap: 10px; }', app, grep: '«Обрезать края» 1400' },
  { name: 'ux3 win: phone crop four in row', file: 'web/app.css', from: '@media (max-width: 480px) { .group.g-crop > .row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }', to: '', app, grep: '«Обрезать края» 380' },
  // 12.12: мутант «flex-direction: row» равносилен - поле во всю ширину ячейки всё равно переносится под подпись
  { name: 'ux3 win: wide labels spill', file: 'web/app.css', from: '.job-settings .group.g-trim .field > label { min-width: 0;', to: '.job-settings .group.g-trim .field > label { min-width: 190px;', app, grep: '«Обрезать края» 1400' },
  { name: 'ux3 win: group class lost', file: 'web/app/panel.js', from: "class: `group g-${g.split('.').pop()}`", to: "class: 'group'", app, grep: '«Обрезать края» 1400' },
  { name: 'ux3 win: system scrollbars', file: 'web/app.css', from: "* { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--text) 28%, transparent) transparent; }", to: '', app, grep: 'полосы прокрутки в цвет темы glass' },
  { name: 'ux3 win: dark theme light scheme', file: 'web/app.css', from: ':root { color-scheme: dark; }', to: '', app, grep: 'полосы прокрутки в цвет темы night' },
  { name: 'ux3 win: raw error in queue', file: 'web/app/main.js', from: "  if (job.state === 'failed') parts.push(errorText(t, job.error));", to: "  if (job.state === 'failed') parts.push(job.error);", app, grep: 'ошибка в очереди' },
  { name: 'ux3 win: raw error no tooltip', file: 'web/app/main.js', from: "    size.title = job.state === 'failed' ? String(job.error || '') : '';", to: '', app, grep: 'ошибка в очереди' },
  { name: 'ux3 win: phone job column', file: 'web/app.css', from: '  .job .acts { grid-column: 1 / -1; grid-row: 3; flex-direction: row; align-items: center; flex-wrap: wrap; }', to: '', app, grep: 'телефон 380: в строке' },
  { name: 'ux3 win: no settings blank', file: 'web/app/main.js', from: "    if (!right.children.length) right.append(", to: "    if (false) right.append(", app, grep: 'настройки без полей' },
  { name: 'ux3 win: no settings narrow', file: 'web/app.css', from: '.no-settings { margin: 0; grid-column: 1 / -1; }', to: '.no-settings { margin: 0; }', app, grep: 'настройки без полей' },
];
