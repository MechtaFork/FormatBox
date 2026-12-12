// Мутанты стартового экрана, ленты-конвейера и справки «Как пользоваться» (заход 14, 18.11)
const conv = 'tests/core/conveyor.test.js';
const help = 'tests/core/help.test.js';
const app = 'tests/web/menu.spec.js';
export default [
  { name: 'menu: conveyor shows a fake conversion', file: 'web/core/conveyor.js', from: "  { from: '7z', to: 'zip' },", to: "  { from: 'mp3', to: 'stl' },", test: conv },
  { name: 'menu: conveyor cards touch', file: 'web/core/conveyor.js', from: '  if (!first || first.x - card / 2 >= gap + first.room) {', to: '  if (!first || first.x - card / 2 >= first.room) {', test: conv },
  { name: 'menu: conveyor format switches outside the box', file: 'web/core/conveyor.js', from: '  if (right > box - boxHalf && left < box + boxHalf) return', to: '  if (false) return', test: conv },
  { name: 'menu: conveyor cards never leave', file: 'web/core/conveyor.js', from: '  st.cards = st.cards.filter((c) => c.x - card / 2 <= 1);', to: '', test: conv },
  { name: 'menu: conveyor frame step not clamped', file: 'web/core/conveyor.js', from: 'Math.max(0, Math.min(dt, 0.25))', to: 'dt', test: conv },
  { name: 'menu: conveyor preset note lies', file: 'web/core/conveyor.js', from: "  { from: 'png', to: 'ico', note: 'icon' },", to: "  { from: 'png', to: 'ico', note: 'web' },", test: conv },
  { name: 'help: a format is not named', file: 'web/core/help.js', from: "'Читает MP3, WAV, FLAC, OGG, OPUS, M4A, AAC, AIFF, WMA.", to: "'Читает MP3, WAV, FLAC, OGG, OPUS, M4A, AAC, AIFF.", test: help },
  { name: 'help: a preset is not named', file: 'web/core/help.js', from: '«Звук NES» и «Звук Game Boy»', to: '«Звук Game Boy»', test: help },
  { name: 'help: en lacks a section', file: 'web/core/help.js', from: "  { id: 'faq', title: 'Questions', text: [", to: "  { id: 'qa', title: 'Questions', text: [", test: help },
  // 11.12: прежний образец (убрать «Текст в 3D» из одной строки справки) стал равносилен - с 18.11 раздел «Инструменты»
  // называет инструмент второй раз. Теперь как в жизни: у инструмента новое имя, а справка о нём молчит
  { name: 'help: a tool is not named', file: 'web/app/i18n.js', from: "'tool.text3d': 'Текст в 3D',", to: "'tool.text3d': 'Объёмный текст',", test: help },
  { name: 'menu: no start screen', file: 'web/app/main.js', from: "  if (params.get('menu') !== '0') openMenu();", to: '', app, grep: 'старт - стартовый экран' },
  { name: 'menu: start does not close', file: 'web/app/main.js', from: "  $('#menuStart').addEventListener('click', () => closeMenu('convert'));", to: "  $('#menuStart').addEventListener('click', () => {});", app, grep: 'старт - стартовый экран' },
  { name: 'menu: added files keep the menu open', file: 'web/app/main.js', from: "  if (list.length) closeMenu('convert');", to: '', app, grep: 'перетаскивание на стартовом' },
  { name: 'menu: theme not synced', file: 'web/app/main.js', from: "  $('#menuTheme').value = th;", to: '', app, grep: 'тема и язык на стартовом' },
  { name: 'menu: belt right under the card', file: 'web/app/menu.js', from: 'export const CALM = 64;', to: 'export const CALM = -40;', app, grep: 'лента целиком под карточкой' },
  { name: 'menu: machine under the card', file: 'web/app/menu.js', from: '    const top = (card ? card.bottom : h * 0.55) + calm;', to: '    const top = (card ? card.bottom : h * 0.55) + calm - 214;', app, grep: 'меню читается над живым фоном: glass, 1920' },
  { name: 'menu: drawing never stops', file: 'web/app/main.js', from: '  app.menu.stop();', to: '', app, grep: 'лента живая' },
  { name: 'menu: belt is frozen', file: 'web/app/menu.js', from: '    if (manual || reduced || scene.running) return;', to: '    return;', app, grep: 'лента живая' },
  { name: 'menu: pale start button (glass)', file: 'web/app.css', from: ':root:not([data-theme]) .menu-screen { --menu-grad: linear-gradient(135deg, #3d6fd6 0%, #7b44d6 100%); }', to: '', app, grep: 'читаются: тема glass' },
  { name: 'menu: dim text on the card', file: 'web/app.css', from: '.menu-card .dim { color: var(--text); }', to: '', app, grep: 'читаются: тема light' },
  { name: 'help: no F1', file: 'web/app/main.js', from: "    if (e.key === 'F1') { e.preventDefault(); openHelp(); return; }", to: '', app, grep: 'справка: из меню' },
  { name: 'help: a panel field is not named', file: 'web/core/help.js', from: ' (поле «Проценты»)', to: '', app, grep: 'каждое поле панели' },
  // 11.12: системных списков на виду нет с 18.11 (свои кнопки .dd-btn/.fmt-btn) - ломаем воздух у своей галочки
  { name: 'arrows: chevron glued to the edge', file: 'web/app.css', from: 'height: 34px; padding: 0 22px 0 12px; text-align: left;', to: 'height: 34px; padding: 0 14px 0 12px; text-align: left;', app, grep: 'стрелки с воздухом' },
  { name: 'arrows: number spinners back', file: 'web/app.css', from: 'input[type="number"] { width: 92px; -moz-appearance: textfield; appearance: textfield; }', to: 'input[type="number"] { width: 92px; }', app, grep: 'стрелки с воздухом' },
  { name: 'phone: help not full screen', file: 'web/app.css', from: '  dialog.help { width: 100vw; max-width: 100vw; height: 100dvh; max-height: 100dvh; border-radius: 0; margin: 0; }', to: '', app, grep: 'телефон 360x640 \\(glass\\)' },  // было '\(' - в JS-строке это просто «(», -g находил 0 тестов, а код 1 считался «убит»
  { name: 'menu: light theme flat grey again', file: 'web/app.css', from: ':root[data-theme="light"] .menu-screen {', to: ':root[data-theme="none"] .menu-screen {', app, grep: 'характером: light' },
  { name: 'help: sections cut silently on a phone', file: 'web/app/help.js', from: '  const update = () => { more.hidden = toc.scrollLeft + toc.clientWidth >= toc.scrollWidth - 1; };', to: '  const update = () => { more.hidden = true; };', app, grep: 'чипы справки на 360' },
];
