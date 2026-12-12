// Мутанты UI/UX П-677, заход 2 (пустой конвертер, «Инструменты», подсказка МБ) - законы tests/web/ux2.spec.js и
// tests/core/catalog.test.js
export default [
  { name: 'ux2: overview cut short', file: 'web/core/catalog.js', from: '    return { kind, shown: all.slice(0, SHOW), more: Math.max(0, all.length - SHOW) };', to: '    return { kind, shown: all.slice(0, SHOW), more: 0 };', test: 'tests/core/catalog.test.js' },
];
const app = 'tests/web/ux2.spec.js';
export const windowMutants = [
  { name: 'ux2 win: home stays with files', file: 'web/app/main.js', from: "  $('#convertHome').hidden = has;", to: '', app, grep: 'пустой конвертер' },
  { name: 'ux2 win: kind card no filter', file: 'web/app/main.js', from: "    b.addEventListener('click', () => { setFileAccept({ accept: KIND_ACCEPT[k.kind] }); pickFiles(); });", to: "    b.addEventListener('click', () => { pickFiles(); });", app, grep: 'пустой конвертер' },
  { name: 'ux2 win: chips raw kind color', file: 'web/app.css', from: 'color: color-mix(in srgb, var(--k) 42%, var(--text));', to: 'color: var(--k);', app, grep: 'тема light' },
  { name: 'ux2 win: photo card dead', file: 'web/app/tools.js', from: "title: 'tool.photo', line: 'tool.photo.line', view: 'photo' },", to: "title: 'tool.photo', line: 'tool.photo.line', view: 'convert' },", app, grep: 'Инструменты' },
  { name: 'ux2 win: subs card no panel', file: 'web/app/tools.js', from: "view: 'editor', onOpen: (app) => app.editor.openAi() },", to: "view: 'editor' },", app, grep: 'Инструменты' },
  { name: 'ux2 win: six in one row', file: 'web/app.css', from: '@media (min-width: 761px) { .tool-grid.six { grid-template-columns: repeat(3, minmax(0, 1fr)); } }', to: '', app, grep: 'Инструменты' },
  { name: 'ux2 win: placeholder cut', file: 'web/app.css', from: '#opt-maxMb { width: 118px; }', to: '', app, grep: 'подсказка «Не больше, МБ»' },
];
