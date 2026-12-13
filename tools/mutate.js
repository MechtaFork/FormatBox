// Проверка проверок: нарочно ломаем код в одном месте и ждём, что упадёт нужный тест.
// Мутант, после которого тесты зелёные, - дыра в законах. Файл всегда возвращается назад.
//   node tools/mutate.js          все мутанты
//   node tools/mutate.js audio    только те, где в имени есть «audio»
// Списки мутантов - tools/mutants/*.js (у каждой части свой). Мутант с полем app проверяется
// тестом окна (Playwright) с отбором -g grep, остальные - node --test одним файлом.
// Законы самого скрипта - tests/tools/mutate.test.js (импорт не запускает мутанты).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'tools', 'mutants');

export async function loadMutants() {
  const list = [];
  for (const f of fs.readdirSync(DIR).filter((n) => n.endsWith('.js')).sort()) {
    const mod = await import(pathToFileURL(path.join(DIR, f)).href);
    list.push(...mod.default, ...(mod.windowMutants || []));
  }
  return list;
}

// Образец ищется в тексте с LF: рабочая копия бывает в CRLF (6 файлов 18.11 - python без newline=''), а образцы
// пишутся с \n - иначе многострочный мутант «не найден» (грабля Sandbox2D 18.11). Замена - функцией: $ в to буквально.
export function applyMutant(text, m) {
  const t = text.replace(/\r\n/g, '\n');
  const n = t.split(m.from).length - 1;
  return { n, text: n === 1 ? t.replace(m.from, () => m.to) : text };
}

// Убит - только если закон действительно запускался и упал. Закона нет: Playwright без найденных тестов выходит
// с кодом 1 («No tests found»), node --test с несуществующим файлом - тоже с 1; это не «убит».
export function judge(m, root = ROOT) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;   // из-под node --test дочерний node --test пишет отчёт не текстом
  let r, ran;
  if (m.app) {
    const args = [path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js'), 'test', `--config=${m.config || 'playwright.web.config.js'}`, '--workers=1', '--retries=0', '--reporter=line', m.app, '-g', m.grep];
    r = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 900000 });
    const k = /Running (\d+) tests?/.exec((r.stdout || '') + (r.stderr || ''));
    ran = k ? +k[1] : 0;
  } else {
    r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-reporter=tap', m.test], { cwd: root, env, encoding: 'utf8', timeout: 900000 });
    ran = (r.stdout || '').split(/\r?\n/).filter((l) => /^\s*(not )?ok \d+ - /.test(l)).length;
  }
  return { killed: r.status !== 0 && ran > 0, ran, status: r.status };
}

async function main() {
  const MUTANTS = await loadMutants();
  const filter = process.argv[2] || '';
  let caught = 0, total = 0;
  const missed = [];
  for (const m of MUTANTS) {
    if (filter && !m.name.includes(filter)) continue;
    total += 1;
    const file = path.join(ROOT, m.file);
    const orig = fs.readFileSync(file, 'utf8');
    const a = applyMutant(orig, m);
    if (a.n !== 1) { console.log(`??  ${m.name}: pattern found ${a.n} times - fix the mutant`); missed.push(m.name); continue; }
    try {
      fs.writeFileSync(file, a.text);
      const r = judge(m);
      if (r.killed) { caught += 1; console.log(`ok  ${m.name}`); }
      else if (!r.ran) { console.log(`!!  ${m.name}: no test found (${m.app ? m.grep : m.test})`); missed.push(m.name); }
      else { console.log(`!!  ${m.name}: tests stayed green`); missed.push(m.name); }
    } finally {
      fs.writeFileSync(file, orig);
    }
  }
  console.log(`${caught}/${total} mutants caught`);
  process.exit(caught === total ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
