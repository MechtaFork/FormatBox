// Мутанты П-705, заход 10: рабочее место редакторов во всё окно, граница просмотра и дорожек, масштаб фото (13.12)
const app = 'tests/web/workspace.spec.js';
const core = 'tests/core/split.test.js';
const F = 'web/core/split.js';
export default [
  // ядро
  { name: 'ws: preview may shrink below TOP_MIN', file: F, from: '  const hi = Math.floor(Math.max(TL_MIN, t - TOP_MIN));', to: '  const hi = Math.floor(Math.max(TL_MIN, t));', test: core },
  { name: 'ws: stored share ignores the range', file: F, from: '  return Math.round(clamp(s * (num(total) || 0), lo, hi));', to: '  return Math.round(s * (num(total) || 0));', test: core },
  { name: 'ws: garbage share is used', file: F, from: '  if (!(s > 0 && s <= 1)) return tlDefault(total);', to: '  if (!(s > 0)) return tlDefault(total);', test: core },
  { name: 'ws: drag goes the wrong way', file: F, from: 'return Math.round(clamp((num(h0) || 0) - (num(dy) || 0), lo, hi)); };', to: 'return Math.round(clamp((num(h0) || 0) + (num(dy) || 0), lo, hi)); };', test: core },
  { name: 'ws: shift step not tripled', file: F, from: 'step = KEY_STEP * (shift ? 3 : 1);', to: 'step = KEY_STEP;', test: core },
  { name: 'ws: Home goes to the bottom', file: F, from: "    case 'Home': return hi;", to: "    case 'Home': return lo;", test: core },
  { name: 'ws: zoom not clamped', file: F, from: '  const zz = clamp(num(z) || 1, ZOOM_MIN, ZOOM_MAX);', to: '  const zz = num(z) || 1;', test: core },
  { name: 'ws: empty band when zoomed', file: F, from: '  const lim = (img, box) => Math.max(0, (img - box) / 2);', to: '  const lim = (img, box) => Math.max(0, (img - box) / 2) + 40;', test: core },
  { name: 'ws: small photo can leave the center', file: F, from: '  const lim = (img, box) => Math.max(0, (img - box) / 2);', to: '  const lim = (img, box) => Math.abs(img - box) / 2;', test: core },
  { name: 'ws: zoom anchors at the corner', file: F, from: '  const p = [ax - u * w1 - (cw - w1) / 2, ay - v * h1 - (ch - h1) / 2];', to: '  const p = [v0.pan[0], v0.pan[1]];', test: core },
  { name: 'ws: actual size off', file: F, from: 'export const zoomActual = (cw, ch, iw, ih) => clamp(1 / Math.min(cw / iw, ch / ih), ZOOM_MIN, ZOOM_MAX);', to: 'export const zoomActual = (cw, ch, iw, ih) => clamp(1 / Math.max(cw / iw, ch / ih), ZOOM_MIN, ZOOM_MAX);', test: core },
  // окно: рабочее место
  { name: 'ws win: page scrolls in the editor', file: 'web/modes.css', from: '  body.ws { height: 100vh; height: 100dvh; min-height: 0; overflow: hidden; }', to: '', app, grep: 'видеоредактор 1440x900' },
  { name: 'ws win: workspace stays 1240 wide', file: 'web/modes.css', from: '  body.ws .top, body.ws #viewEditor, body.ws #viewPhoto { width: 100%; max-width: 1920px; }', to: '', app, grep: 'видеоредактор 1920x1080' },
  { name: 'ws win: frame stretched', file: 'web/modes.css', from: 'width: min(100cqw, 100cqh * var(--ar, 1.7778)); height: auto;', to: 'width: 100cqw; height: 100cqh;', app, grep: 'видеоредактор 1280x720' },
  { name: 'ws win: frame aspect not passed to CSS', file: 'web/app/editor.js', from: "    root.querySelector('.ed-screen').style.setProperty('--ar', String(w / hh));", to: '', app, grep: 'кадр 9:16' },
  { name: 'ws win: no class for the workspace', file: 'web/app/main.js', from: "  document.body.classList.toggle('ws', v === 'editor' || v === 'photo');", to: '', app, grep: 'фоторедактор во всё окно' },
  { name: 'ws win: border height not saved', file: 'web/app/editor.js', from: "      if (save) { try { localStorage.setItem('fb.tlh',", to: "      if (false) { try { localStorage.setItem('fb.tlh',", app, grep: 'граница просмотра и дорожек' },
  { name: 'ws win: border keys reach the editor', file: 'web/app/editor.js', from: '      e.preventDefault(); e.stopPropagation();\n      set(n, true);', to: '      set(n, true);', app, grep: 'граница просмотра и дорожек' },
  { name: 'ws win: window resize ignores the range', file: 'web/app/editor.js', from: '    new ResizeObserver(fromStore).observe(root);', to: '', app, grep: 'окно меньше' },
  { name: 'ws win: labels scroll apart from lanes', file: 'web/modes.css', from: '.ed-vscroll { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; }', to: '.ed-vscroll { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; }\n#edLabels { position: sticky; top: 0; }', app, grep: 'много дорожек' },
  { name: 'ws win: tracks not scrollable inside', file: 'web/modes.css', from: '  body.ws .ed-vscroll { min-height: 0; overflow: hidden auto;', to: '  body.ws .ed-vscroll { min-height: 0; overflow: hidden;', app, grep: 'много дорожек' },
  { name: 'ws win: border shown on small screens', file: 'web/modes.css', from: '.ed-divider { display: none; }', to: '.ed-divider { display: flex; height: 14px; }', app, grep: 'маленькое окно' },
  // окно: масштаб фото
  { name: 'ws win: zoom label not updated', file: 'web/app/photo.js', from: "    $('#phZoomFit').textContent = SPL.zoomLabel(k * (prev.width / src.width));", to: '', app, grep: 'масштаб фото' },
  { name: 'ws win: 1:1 ignores the preview copy', file: 'web/app/photo.js', from: ' * (src.width / prev.width));', to: ');', app, grep: 'масштаб фото' },
  { name: 'ws win: ctrl+0 does nothing', file: 'web/app/photo.js', from: "(e.code === 'Digit0' || e.code === 'Numpad0')) { e.preventDefault(); zoomFit(); return; }", to: "(e.code === 'Digit0' || e.code === 'Numpad0')) { e.preventDefault(); return; }", app, grep: 'масштаб фото' },
  { name: 'ws win: wheel zooms at the center', file: 'web/app/photo.js', from: 'zoomBy(e.deltaY < 0 ? SPL.ZOOM_STEP : 1 / SPL.ZOOM_STEP, ...at(e)); return; }', to: 'zoomBy(e.deltaY < 0 ? SPL.ZOOM_STEP : 1 / SPL.ZOOM_STEP); return; }', app, grep: 'колёсико с Ctrl' },
  { name: 'ws win: space pan off', file: 'web/app/photo.js', from: "    if (!src || !(e.button === 1 || (e.button === 0 && space))) return;", to: "    if (!src || !(e.button === 1)) return;", app, grep: 'колёсико с Ctrl' },
  { name: 'ws win: space steals buttons', file: 'web/app/photo.js', from: "    if (e.code === 'Space' && src && (overCanvas || e.target === document.body || e.target === canvas)) {", to: "    if (e.code === 'Space' && src) {", app, grep: 'пробел на кнопке' },
  { name: 'ws win: zoom buttons live without a photo', file: 'web/app/photo.js', from: "    for (const id of ['#phZoomIn', '#phZoomOut', '#phZoomFit', '#phZoom1']) $(id).disabled = !src;\n", to: '', app, grep: 'без фото кнопки масштаба' },
  // повторы
  { name: 'ws win: divider takes the Cut button id', file: 'web/app/editor.js', from: '<div class="ed-divider" id="edDivider" role="separator"', to: '<div class="ed-divider" id="edSplit" role="separator"', app, grep: 'id на странице не повторяются' },
  { name: 'ws: duplicate tooltip key', file: 'web/app/i18n-ui.js', from: "  'ed.dividerTip': 'Граница просмотра", to: "  'ed.splitTip': 'Граница просмотра", test: 'tests/core/i18n-keys.test.js' },
  // «Медиа»
  { name: 'bin: repeated key shown twice', file: 'web/core/mediabin.js', from: "    if (!m || !m.key || seen.has(m.key)) continue;\n    seen.add(m.key);\n    if (k !== 'all'", to: "    if (!m || !m.key) continue;\n    if (k !== 'all'", test: 'tests/core/mediabin.test.js' },
  { name: 'bin: uses ignore overlays', file: 'web/core/mediabin.js', from: '...(p?.overlay || []), ...(p?.audio || [])]', to: '...(p?.audio || [])]', test: 'tests/core/mediabin.test.js' },
  { name: 'bin: search case-sensitive', file: 'web/core/mediabin.js', from: "const norm = (s) => String(s ?? '').toLocaleLowerCase('ru').normalize('NFC').trim();", to: "const norm = (s) => String(s ?? '').trim();", test: 'tests/core/mediabin.test.js' },
  { name: 'bin: audio drop goes to the main track', file: 'web/core/mediabin.js', from: "  if (kind === 'audio') return { action: 'audio', start: at };", to: '', test: 'tests/core/mediabin.test.js' },
  { name: 'bin: overlay drop lands at zero', file: 'web/core/mediabin.js', from: "  if (laneKind === 'overlay') return { action: 'overlay', start: at };", to: "  if (laneKind === 'overlay') return { action: 'overlay', start: 0 };", test: 'tests/core/mediabin.test.js' },
  { name: 'bin: hours lost', file: 'web/core/mediabin.js', from: '  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;', to: '  return `${m}:${two(sec)}`;', test: 'tests/core/mediabin.test.js' },
  { name: 'bin win: import goes to the timeline', file: 'web/app/editor.js', from: "  $('#edBinFile').addEventListener('change', (e) => { importToBin([...e.target.files]); e.target.value = ''; });", to: "  $('#edBinFile').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });", app, grep: 'импорт кладёт файлы только' },
  { name: 'bin win: plus button does nothing', file: 'web/app/editor.js', from: "      add.addEventListener('click', (e) => { e.stopPropagation(); addFromBin(it.key); });", to: '', app, grep: 'импорт кладёт файлы только' },
  { name: 'bin win: audio by plus lands at zero', file: 'web/app/editor.js', from: 'start: laneKind ? d.start : time, track:', to: 'start: laneKind ? d.start : 0, track:', app, grep: 'импорт кладёт файлы только' },
  { name: 'bin win: no used mark', file: 'web/app/editor.js', from: "      if (it.uses) { const u = document.createElement('span');", to: "      if (false) { const u = document.createElement('span');", app, grep: 'импорт кладёт файлы только' },
  { name: 'bin win: tile not refreshed after add', file: 'web/app/editor.js', from: '    renderInspector();\n    renderBin();\n    draw();', to: '    renderInspector();\n    draw();', app, grep: 'импорт кладёт файлы только' },
  { name: 'bin win: drop ignores the lane', file: 'web/app/editor.js', from: '      if (lane) addFromBin(key, lane.dataset.kind, e.clientX - lane.getBoundingClientRect().left, lane.dataset.tid);', to: '      if (lane) addFromBin(key);', app, grep: 'перетащить на дорожку' },
  { name: 'bin win: kind filter stuck', file: 'web/app/editor.js', from: "b.addEventListener('click', () => { binKind = b.dataset.kind; renderBin(true); });", to: "b.addEventListener('click', () => { renderBin(true); });", app, grep: 'отбор по виду' },
  { name: 'bin win: files dropped on the panel go to the timeline', file: 'web/app/editor.js', from: "    e.preventDefault(); e.stopPropagation();\n    importToBin([...e.dataTransfer.files]);", to: '    return;', app, grep: 'отбор по виду' },
];
