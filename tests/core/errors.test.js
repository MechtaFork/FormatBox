// Ошибка словами: сообщения браузера и библиотек о битом файле - вид 'broken', прочее - 'failed'; пусто - 'failed'
import test from 'node:test';
import assert from 'node:assert/strict';
import { errorKind } from '../../web/core/errors.js';

test('битый файл по сообщению браузера/библиотеки - broken; прочее и пусто - failed', () => {
  for (const m of ['The source image could not be decoded.', 'Invalid PNG signature', 'unexpected end of file', 'zip: corrupt central directory', 'Truncated JPEG', 'Unsupported image type', 'not a valid STL'])
    assert.equal(errorKind(m), 'broken', m);
  for (const m of ['Out of memory', 'NetworkError when attempting to fetch resource.', '', null, undefined])
    assert.equal(errorKind(m), 'failed', String(m));
});

test('текст ошибки: свой код - перевод, сырое сообщение - вид, пусто - «не получилось»', async () => {
  const { errorText } = await import('../../web/core/errors.js');
  const T = { 'err.canceled': 'Отменено', 'err.broken': 'повреждён', 'err.failed': 'не получилось' };
  const t = (k) => T[k] || k;
  assert.equal(errorText(t, 'canceled'), 'Отменено');
  assert.equal(errorText(t, 'The source image could not be decoded.'), 'повреждён');
  assert.equal(errorText(t, 'Out of memory'), 'не получилось');
  assert.equal(errorText(t, ''), 'не получилось');
});
