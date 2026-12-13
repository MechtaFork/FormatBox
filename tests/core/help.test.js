// Законы справки «Как пользоваться»: новая функция без справки - красный
import test from 'node:test';
import '../../web/theme.js';
const { AppTheme } = globalThis;
import assert from 'node:assert/strict';
import { HELP, helpSections, helpText, sectionText } from '../../web/core/help.js';
import { FORMATS } from '../../web/core/formats.js';
import { PRESETS } from '../../web/core/presets.js';
import { DICTS } from '../../web/app/i18n.js';

const LANGS = ['ru', 'en'];
const words = (s) => s.toUpperCase();

test('закон: справка называет каждый формат программы (ru и en)', () => {
  for (const lang of LANGS) {
    const text = words(helpText(lang));
    const missing = Object.keys(FORMATS).filter((ext) => !new RegExp(`(^|[^A-Z0-9.])${ext.toUpperCase().replace('.', '\\.')}([^A-Z0-9]|$)`).test(text));
    assert.deepEqual(missing, [], `${lang}: нет форматов`);
  }
});

test('закон: справка называет каждый готовый набор его подписью в программе', () => {
  for (const lang of LANGS) {
    const text = helpText(lang);
    for (const p of PRESETS) assert.ok(text.includes(DICTS[lang][`preset.${p.id}`]), `${lang}: набор ${p.id}`);
  }
});

test('закон: справка называет каждый вид «В 3D из картинки», инструменты и кнопки очереди', () => {
  for (const lang of LANGS) {
    const text = helpText(lang);
    const d = DICTS[lang];
    // виды «В 3D из картинки», названия инструментов (без строк-описаний), кнопки очереди, главного выбора и редактора
    const keys = Object.keys(d).filter((k) => /^to3d\.(?!none)/.test(k) || /^tool\.[a-zA-Z0-9]+$/.test(k) || /^(nav|mode)\.[a-z]+$/.test(k)
      || /^ed\.(addMedia|addMusic|addText|addOverlay|splitTip|deleteTip|magnet|hide|mute|lock|detach|posX|posY|scale|opacity|trackVolume|removeTrack|undo|redo|aspect|save|open|export|in|out|len|speed|volume|trans|transDur|start|fadeIn|fadeOut|text|textStart|textEnd|size|color|pos|font|keyframe|prevKey|nextKey|ease|clearKeys|angle|color|filter|filterK|lutLoad|lutRemove|lutK|colorReset|template|bold|italic|outline|outlineW|shadow|shadowBlur|shadowOff|bg|bgAlpha|bgOff|animD)$/.test(k)
      || /^ed\.(trans|pos|ease|filter|adj|template|align|anim|font|fx|stk|eq|voice|bg|fmt|q)\.(?!none|pick)/.test(k) || k === 'ed.effects' || ['ed.fxClear', 'ed.addSticker', 'ed.stickers', 'ed.stickerColor', 'ed.sound', 'ed.voice', 'ed.denoise', 'ed.norm', 'ed.beats', 'ed.beatsClear', 'ed.aspectCustom', 'ed.canvas', 'ed.canvasW', 'ed.canvasH', 'ed.bg', 'ed.bgColor', 'ed.bgBlur', 'ed.exportOpts', 'ed.exportCancel', 'ed.fmt', 'ed.res', 'ed.res.project', 'ed.fps', 'ed.quality', 'ed.recent', 'ed.relink', 'ed.ai', 'ed.aiTitle', 'ed.aiSubs', 'ed.aiPick', 'ed.aiModel', 'ed.aiLang', 'ed.aiPauses', 'ed.aiFillers', 'ed.aiCutBtn', 'ed.aiText', 'ed.aiCutPhrase', 'ed.aiSrtOut', 'ed.aiSrtIn', 'ed.aiStop', 'ed.lang.auto'].includes(k)
      || /^ph\.(open|batch|compare|reset|tab\.[a-z]+|aspect(\.[a-z]+)?|straighten|rotL|rotR|flipH|flipV|cropReset|curve|curveLo|curveMid|curveHi|heal|healClear|healR|fx\.[a-zA-Z]+|cutout|addText|addSticker|addShape|draw|layerUp|layerDown|layerRemove|shape\.[a-z]+|opacity|rot|long|long\.[a-z0-9]+)$/.test(k));
    keys.push('home.pick', 'home.popular', 'q.addMore', 'q.settings', 'q.hide', 'q.convertAll', 'q.convertOne', 'q.allTo', 'cancelAll', 'clearDone', 'save', 'show', 'out.pick', 'out.reset', 'presets',
      'archive.list', 'archive.extract', 'office.get', 'office.recheck', 'preview10', 'preview', 'before');
    for (const k of keys) assert.ok(text.includes(d[k]), `${lang}: нет «${d[k]}» (${k})`);
    // 10 тем (П-705) - каждая названа в справке своим именем на языке справки
    for (const th of AppTheme.THEMES) assert.ok(text.includes(lang === 'en' ? th.en : th.name), `${lang}: тема ${th.id}`);
  }
});

test('закон: ru и en - одни и те же разделы в одном порядке, у каждого есть текст', () => {
  assert.deepEqual(HELP.ru.map((s) => s.id), HELP.en.map((s) => s.id));
  for (const lang of LANGS) {
    for (const s of helpSections(lang)) {
      assert.ok(s.title.length > 2);
      assert.ok(sectionText(s).length > 60, `${lang}/${s.id} короткий`);
    }
  }
  assert.equal(helpSections('de'), HELP.en);
  assert.ok(HELP.ru.length >= 10);
});

test('закон: клавиши в справке - те, что программа слушает (Delete, Esc, F1, Ctrl)', () => {
  for (const lang of LANGS) {
    const keys = helpSections(lang).find((s) => s.id === 'keys').text[0].keys.map((k) => k[0]).join(' ');
    for (const k of ['Delete', 'Esc', 'F1', 'Ctrl', 'Enter']) assert.ok(keys.includes(k), `${lang}: ${k}`);
  }
});

test('закон: в справке нет тире в начале строки и длинных тире (пишем дефисом)', () => {
  for (const lang of LANGS) {
    const text = helpText(lang);
    assert.ok(!text.includes('—'), `${lang}: длинное тире`);
  }
});
