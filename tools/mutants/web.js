// Мутанты окна: ловятся тестами Playwright (веб-версия, невидимый Chromium)
const app = 'tests/web/ui.spec.js';
const conv = 'tests/web/convert.spec.js';
export default [
  { name: 'web: warm theme white text on ochre', file: 'web/app.css', from: ':root[data-theme="warm"] { --on-accent: #1d1610; }', to: '', app, grep: 'тема warm' },
  // 11.12: три мутанта били по мёртвым правилам (.work, .top z-index, #panelBody вне .job-settings) - правила удалены,
  // мутанты переведены на живые правила тех же законов
  { name: 'web: narrow window keeps four job columns', file: 'web/app.css', from: '  .job { grid-template-columns: 40px minmax(0, 1fr) auto; padding: 14px; gap: 10px 12px; }\n', to: '', app, grep: 'узкое окно 380 px \\(glass\\)' },
  { name: 'web: narrow window format button beside the name', file: 'web/app.css', from: '  .job .j-conv { grid-column: 1 / -1; grid-row: 2; }', to: '  .job .j-conv { grid-column: 1 / 3; grid-row: 2; }', app, grep: 'узкое окно 380 px \\(glass\\)' },
  { name: 'web: downloads repeat a name', file: 'web/app/platform.js', from: '      produced.add(name);', to: '', app: conv, grep: 'имена не повторяются' },
  { name: 'web: ffmpeg takes the cached source bytes', file: 'web/app/ffmpeg-web.js', from: '  await inst.writeFile(input, bytes.slice());\n  try {\n    const res', to: '  await inst.writeFile(input, bytes);\n  try {\n    const res', app: conv, grep: 'имена не повторяются' },
  { name: 'web: cancel does not stop ffmpeg', file: 'web/app/ffmpeg-web.js', from: "  const stop = () => killFfmpeg();", to: '  const stop = () => {};', app: conv, grep: 'отмена идущего' },
  { name: 'web: language not remembered', file: 'web/app/main.js', from: "  store.set('fb.lang', code);", to: '', app, grep: 'переключение темы' },
  { name: 'web: object URLs never revoked', file: 'web/app/main.js', from: '  app.platform.revoke(app.jobs[i].result);', to: '', app, grep: '20 прогонов' },
  { name: 'web: open list under the start screen', file: 'web/app.css', from: '.pop { position: fixed; z-index: 90;', to: '.pop { position: fixed;', app: 'tests/web/menu.spec.js', grep: 'открытый список поверх всего' },
  { name: 'web: lithophane target not switched to STL', file: 'web/app/panel.js', from: "j.to = v ? (MESH_TARGETS.includes(j.to) ? j.to : 'stl')", to: "j.to = v ? j.to", app: 'tests/web/mesh.spec.js', grep: 'литофания' },
  { name: 'web: panel rows without a gap', file: 'web/app.css', from: '.job-settings #panelBody { display: flex; flex-direction: column; gap: 16px; }', to: '.job-settings #panelBody { display: block; }', app, grep: 'поля панели не налезают' },
];
