// Законы самой проверки проверок (tools/mutate.js), закон семьи веб-проектов 18.11 (грабля Sandbox2D):
// мутант, который заведомо ломает правило, считается убитым; безвредный - живым; закона нет (файл или имя
// устарели) - не «убит», хотя Playwright без найденных тестов и node --test без файла выходят с кодом 1.
// Образцы пишутся с \n, а рабочая копия бывает в CRLF - образец обязан найтись.
// Мутанты здесь - на маленьком проекте во временной папке: настоящие исходники не трогаются.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyMutant, judge, loadMutants } from '../../tools/mutate.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('mutate: образец с переводом строки находится и в CRLF, и в LF', () => {
  const m = { from: 'a;\n  b;\n', to: 'b;\n' };
  for (const eol of ['\n', '\r\n']) {
    const text = ['x;', '  a;', '  b;', 'c;', ''].join(eol);
    const r = applyMutant(text, m);
    assert.equal(r.n, 1, 'eol ' + JSON.stringify(eol));
    assert.equal(r.text.replace(/\r\n/g, '\n'), 'x;\n  b;\nc;\n');
  }
  assert.equal(applyMutant('a;\r\n', { from: 'zz', to: '' }).n, 0);
  assert.equal(applyMutant('a = 1;\n', { from: 'a = 1;', to: "a = '$&';" }).text, "a = '$&';\n", '$ в замене - буквально');
});

test('mutate: каждый мутант списка находится в исходниках ровно один раз', async () => {
  const list = await loadMutants();
  assert.ok(list.length > 100);
  for (const m of list) {
    const text = fs.readFileSync(path.join(ROOT, m.file), 'utf8');
    assert.equal(applyMutant(text, m).n, 1, m.name);
  }
});

// маленький проект в CRLF: правило и закон к нему
function tiny() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'formatbox-mutself-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\r\n');
  fs.writeFileSync(path.join(dir, 'rule.js'), ['export function clamp(v) {', '  if (v > 10) return 10;', '  return v;', '}', ''].join('\r\n'));
  fs.writeFileSync(path.join(dir, 'rule.test.js'), ["import test from 'node:test';", "import assert from 'node:assert/strict';", "import { clamp } from './rule.js';", "test('clamp keeps 10', () => assert.equal(clamp(99), 10));", ''].join('\r\n'));
  return dir;
}

test('mutate: заведомо убиваемый мутант (многострочный образец, CRLF) считается убитым, безвредный - живым', () => {
  const dir = tiny();
  try {
    const file = path.join(dir, 'rule.js');
    const orig = fs.readFileSync(file, 'utf8');
    const kill = { from: '  if (v > 10) return 10;\n  return v;', to: '  return v;', test: 'rule.test.js' };
    const a = applyMutant(orig, kill);
    assert.equal(a.n, 1);
    fs.writeFileSync(file, a.text);
    const r = judge(kill, dir);
    assert.ok(r.ran > 0, 'закон запускался');
    assert.equal(r.killed, true);
    fs.writeFileSync(file, orig);
    const ok = judge({ test: 'rule.test.js' }, dir);
    assert.ok(ok.ran > 0);
    assert.equal(ok.killed, false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('mutate: закона нет - мутант не убит (нет файла законов, нет теста окна по имени)', () => {
  const u = judge({ test: 'tests/core/zzqq-no-such.test.js' });
  assert.equal(u.ran, 0);
  assert.equal(u.killed, false);
  const w = judge({ app: 'tests/web/menu.spec.js', grep: 'zzqq_no_such_law' });
  assert.equal(w.ran, 0, 'Playwright без найденных тестов выходит с кодом 1 - это не «убит»');
  assert.equal(w.killed, false);
});
