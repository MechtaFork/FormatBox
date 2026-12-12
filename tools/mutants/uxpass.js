// Мутанты UI/UX FormatBox (задание 79, П-677) - законы окна tests/web/uxpass.spec.js
const app = 'tests/web/uxpass.spec.js';
export default [];
export const windowMutants = [
  { name: 'ux win: reduced motion ignored', file: 'web/app.css', from: '@media (prefers-reduced-motion: reduce) {', to: '@media (prefers-reduced-motion: no-such) {', app, grep: 'меньше движения' },
  { name: 'ux win: buttons without transition', file: 'web/app.css', from: 'button { cursor: pointer; transition: background-color .15s ease,', to: 'button { cursor: pointer; transition-x: background-color .15s ease,', app, grep: 'меньше движения' },
  { name: 'ux win: Esc ignored', file: 'web/app/editor.js', from: "    if (e.key !== 'Escape') return;\n    for (const [box, btn] of", to: "    if (e.key !== 'NoSuchKey') return;\n    for (const [box, btn] of", app, grep: 'Esc' },
  { name: 'ux win: focus not returned', file: 'web/app/editor.js', from: "$(btn).setAttribute('aria-expanded', 'false'); $(btn).focus(); e.stopPropagation();", to: "$(btn).setAttribute('aria-expanded', 'false'); e.stopPropagation();", app, grep: 'Esc' },
  { name: 'ux win: narrow inspector unbounded', file: 'web/app.css', from: '  .ed-insp { height: auto; min-height: 0; max-height: 46vh; }', to: '  .ed-insp { height: auto; min-height: 0; max-height: none; }', app, grep: 'узкое окно' },
  { name: 'ux win: old editor card text', file: 'web/app/i18n-ui.js', from: "'mode.editor.line': 'Монтаж как в CapCut: ключевые кадры, цвет, 24 перехода, эффекты, текст, звук - и видео до 4K'", to: "'mode.editor.line': 'Склейка, обрезка, музыка, подписи, переходы - и готовое видео MP4'", app, grep: 'главная' },
  { name: 'ux win: no keys hint', file: 'web/app/editor.js', from: '<span class="dim ed-keys-hint" id="edKeysHint" data-t="ed.keysHint"></span>', to: '', app, grep: 'первое открытие' },
];
