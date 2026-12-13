// Закон: в словаре подписей нет повторённых ключей. Повтор в объекте JS молча побеждает последний (13.12: новая подсказка
// границы дорожек получила ключ 'ed.splitTip', уже занятый кнопкой «Разрезать», - одна из подсказок пропала без ошибки).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILES = ['web/app/i18n.js', 'web/app/i18n-ui.js'];

// ключи объектов-словарей: 'ключ': или "ключ": в начале строки или после запятой; объект - от «= {» до строки «};»
export function dupKeys(src) {
  const out = [];
  const re = /^(?:export )?const ([A-Z]\w*) = \{([\s\S]*?)\n\};/gm;
  let m;
  while ((m = re.exec(src))) {
    const seen = new Map();
    for (const k of m[2].matchAll(/(?:^|[,{]\s*)\s*'([a-zA-Z0-9_.-]+)'\s*:/gm)) seen.set(k[1], (seen.get(k[1]) || 0) + 1);
    for (const [k, n] of seen) if (n > 1) out.push(`${m[1]}.${k} x${n}`);
  }
  return out;
}

test('словари подписей без повторённых ключей (и словари действительно найдены)', () => {
  for (const f of FILES) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const names = [...src.matchAll(/^(?:export )?const ([A-Z]\w*) = \{/gm)].map((m) => m[1]);
    assert.ok(names.filter((n) => /^(RU|EN)2?$/.test(n)).length === 2, `${f}: ${names}`);
    assert.deepEqual(dupKeys(src), [], f);
  }
});

test('проверка повторов сама ловит повтор и не ловит разные ключи', () => {
  assert.deepEqual(dupKeys("export const RU = {\n  'a.b': 'x', 'a.c': 'y',\n  'a.b': 'z',\n};"), ['RU.a.b x2']);
  assert.deepEqual(dupKeys("export const RU = {\n  'a.b': 'x', 'a.bc': 'y',\n};"), []);
});
