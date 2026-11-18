// Законы справки «Как пользоваться»: новая функция без справки - красный
import test from 'node:test';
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
    const keys = Object.keys(d).filter((k) => /^to3d\.(?!none)/.test(k) || /^tool\./.test(k));
    keys.push('add', 'start', 'startAll', 'cancelAll', 'clearDone', 'remove', 'save', 'show', 'out.pick', 'out.reset', 'presets', 'queue',
      'opt.to', 'archive.list', 'archive.extract', 'tools', 'office.get', 'office.recheck', 'preview10', 'preview', 'before');
    for (const k of keys) assert.ok(text.includes(d[k]), `${lang}: нет «${d[k]}» (${k})`);
    for (const th of ['glass', 'formal', 'light', 'night', 'warm']) assert.ok(text.includes(d[`theme.${th}`]), `${lang}: тема ${th}`);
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
