// Мутанты П-705: 10 тем Paint, режимы на стартовом экране, шапка режима, полоса дорожек (заход 9, 13.12)
const app = 'tests/web/themes10.spec.js';
const hbar = 'tests/core/hbar.test.js';
export default [
  // ядро полосы дорожек
  { name: 'hbar: thumb can shrink to nothing', file: 'web/core/hbar.js', from: '  const width = clamp((clientWidth / scrollWidth) * b, Math.min(MIN_THUMB, b), b);', to: '  const width = clamp((clientWidth / scrollWidth) * b, 0, b);', test: hbar },
  { name: 'hbar: thumb ignores scroll position', file: 'web/core/hbar.js', from: '  const left = room * clamp(scrollLeft / maxScroll, 0, 1);', to: '  const left = room * clamp(scrollLeft / maxScroll, 0, 2);', test: hbar },
  { name: 'hbar: rounding pixel is not "all visible"', file: 'web/core/hbar.js', from: '  if (!(scrollWidth - clientWidth > 1) || b <= 0) return', to: '  if (!(scrollWidth - clientWidth > 0) || b <= 0) return', test: hbar },
  // темы
  { name: 'themes: old glass goes to the wrong theme', file: 'web/theme.js', from: "{ glass: 'emerald-glass', formal:", to: "{ glass: 'brand-dark', formal:", app, grep: 'старая тема «glass»' },
  { name: 'themes: current card without check', file: 'web/app/picker.js', from: ' aria-selected="${th.id === value}" title=', to: ' aria-selected="false" title=', app, grep: 'выбор темы - карточки' },
  { name: 'themes: card preview in the page colors', file: 'web/app/picker.js', from: '  const [bg, text, accent] = th.sw;\n  return `<span class="tprev"', to: "  const [bg, text, accent] = ['var(--app-base)', 'var(--text)', 'var(--accent)'];\n  return `<span class=\"tprev\"", app, grep: 'выбор темы - карточки' },
  { name: 'themes: dim converter hints', file: 'web/modes.css', from: '.kind-card small, .kind-card .fmt-more { color: color-mix(in srgb, var(--text) 92%, var(--app-base)); }', to: '.kind-card small, .kind-card .fmt-more { color: color-mix(in srgb, var(--text) 40%, var(--app-base)); }', app, grep: 'читается: тема cotton' },
  { name: 'themes: snow over the panels', file: 'web/modes.css', from: '#fx-layer.fx-snow, #fx-layer.fx-frost { z-index: 0; }', to: '#fx-layer.fx-snow, #fx-layer.fx-frost { z-index: 5; }', app, grep: 'эффекты: снег' },
  { name: 'themes: effects over the video preview', file: 'web/app/main.js', from: "'.tools-page', '.ed-screen', '.ed-scroll',", to: "'.tools-page', '.ed-scroll',", app, grep: 'эффекты: снег' },
  { name: 'themes: effects switch does nothing', file: 'web/theme.js', from: "    doc.documentElement.classList.toggle('no-fx', !on);", to: '', app, grep: 'эффекты: снег' },
  // режимы и шапка
  { name: 'modes: unequal mode cards', file: 'web/modes.css', from: '#menu .modes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }', to: '#menu .modes { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 14px; }', app, grep: 'равными карточками \\(1440' },
  { name: 'modes: video dropped on the editor card goes to the queue', file: 'web/app/main.js', from: "      if (mode === 'editor') app.editor.addFiles(files);", to: "      if (mode === 'editor') addFiles(files);", app, grep: 'брошенный на карточку' },
  { name: 'modes: window title without the mode', file: 'web/app/main.js', from: "  document.title = $('#menu').hidden ? `${t(`mode.${v}`)} - FormatBox` : 'FormatBox';", to: "  document.title = 'FormatBox';", app, grep: 'шапка режима' },
  // полоса дорожек в окне
  { name: 'hbar win: system scrollbar back', file: 'web/modes.css', from: '.ed-scroll { scrollbar-width: none; padding-bottom: 0; }', to: '.ed-scroll { padding-bottom: 0; }', app, grep: 'полоса дорожек: своя' },
  { name: 'hbar win: 95 thumb blends with the track', file: 'web/presentation.css', from: 'html[data-style="win95"] .ed-hthumb { background: #000080 !important;', to: 'html[data-style="win95"] .ed-hthumb { background: #c0c0c0 !important;', app, grep: 'полоса дорожек видна в теме retro95' },
];
