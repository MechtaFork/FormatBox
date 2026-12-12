// Законы этапа 5 редактора (цвет): выражение ffmpeg = расчёт просмотра, кривая тона не идёт назад, ползунки
// действуют в свою сторону, наборы с силой, LUT .cube (разбор, трилинейно, сила), план и настоящий ffmpeg
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as K from '../../web/core/tracks.js';
import * as C from '../../web/core/color.js';
import { exportPlan } from '../../web/core/editplan.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];
const randColor = (r, p = 0.6) => { const o = {}; for (const k of C.ADJ) if (r() < p) o[k] = Math.round(r() * 200 - 100); return o; };
const eff = (o) => { const e = {}; for (const k of C.ADJ) e[k] = o[k] || 0; return e; };

// Вычислитель выражений lutrgb (то, что пишет toneExpr): числа, val, + - * /, скобки, st, ld, clip, floor, «;»
function evalExpr(src, vars) {
  let i = 0;
  const mem = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const peek = () => src[i];
  const eat = (ch) => { assert.equal(src[i], ch, `ожидалось ${ch} в ${i}`); i++; };
  function primary() {
    if (peek() === '(') { eat('('); const v = seq(); eat(')'); return v; }
    if (peek() === '-') { i++; return -primary(); }
    const m = /^[a-z]+/.exec(src.slice(i));
    if (m) {
      i += m[0].length;
      const fn = m[0];
      if (['st', 'ld', 'clip', 'floor'].includes(fn)) {
        eat('(');
        const args = [seq()];
        while (peek() === ',') { eat(','); args.push(seq()); }
        eat(')');
        if (fn === 'st') { mem[args[0]] = args[1]; return args[1]; }
        if (fn === 'ld') return mem[args[0]];
        if (fn === 'floor') return Math.floor(args[0]);
        return Math.min(args[2], Math.max(args[1], args[0]));
      }
      assert.ok(fn in vars, `переменная ${fn}`);
      return vars[fn];
    }
    const n = /^\d+(\.\d+)?/.exec(src.slice(i));
    assert.ok(n, `число в ${i}: ${src.slice(i, i + 20)}`);
    i += n[0].length;
    return +n[0];
  }
  function prod() { let v = primary(); while (peek() === '*' || peek() === '/') { const o = src[i++]; const w = primary(); v = o === '*' ? v * w : v / w; } return v; }
  function sum() { let v = prod(); while (peek() === '+' || peek() === '-') { const o = src[i++]; const w = prod(); v = o === '+' ? v + w : v - w; } return v; }
  function seq() { let v = sum(); while (peek() === ';') { i++; v = sum(); } return v; }
  const v = seq();
  assert.equal(i, src.length, 'выражение прочитано целиком');
  return v;
}

test('тон: выражение lutrgb даёт ровно то же, что расчёт просмотра (все 256 уровней, каждый канал)', () => {
  const r = rng(501);
  for (let k = 0; k < 120; k++) {
    const e = eff(randColor(r, 0.8));
    for (const ch of [0, 1, 2]) {
      const f = C.toneFn(e, ch);
      const ex = C.toneExpr(e, ch);
      for (let v = 0; v < 256; v++) assert.equal(evalExpr(ex, { val: v }), f(v), `канал ${ch}, уровень ${v}`);
    }
  }
});

test('тон: светлее на входе - не темнее на выходе; ползунки - в свою сторону; всё по нулям - ничего не меняется', () => {
  const r = rng(502);
  const zero = eff({});
  for (const ch of [0, 1, 2]) for (let v = 0; v < 256; v++) assert.equal(C.toneFn(zero, ch)(v), v);
  assert.deepEqual(C.satMatrix(zero), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  for (let k = 0; k < 300; k++) {
    const e = eff(randColor(r));
    for (const k2 of C.ADJ) if (r() < 0.2) e[k2] = pick(r, [-200, 200]);
    for (const ch of [0, 1, 2]) {
      const f = C.toneFn(e, ch);
      for (let v = 1; v < 256; v++) assert.ok(f(v) >= f(v - 1), `канал ${ch}: ${v}`);
    }
    // каждый ползунок вверх: яркость, тени, света - не темнее; температура - красный не меньше, синий не больше
    const up = (key, d) => ({ ...e, [key]: Math.min(200, e[key] + d) });
    const d = 10 + Math.round(r() * 60);
    for (const key of ['bright', 'shadows', 'highlights']) for (const ch of [0, 1, 2]) for (let v = 0; v < 256; v += 5) assert.ok(C.toneFn(up(key, d), ch)(v) >= C.toneFn(e, ch)(v), `${key} ${ch} ${v}`);
    for (let v = 0; v < 256; v += 5) {
      assert.ok(C.toneFn(up('temp', d), 0)(v) >= C.toneFn(e, 0)(v), 'тепло - красный');
      assert.ok(C.toneFn(up('temp', d), 2)(v) <= C.toneFn(e, 2)(v), 'тепло - синий');
      assert.ok(C.toneFn(up('tint', d), 1)(v) <= C.toneFn(e, 1)(v), 'оттенок - зелёный');
    }
    // контраст вверх: тёмное не светлеет, светлое не темнеет (у чистого контраста)
    const c0 = { ...zero, contrast: e.contrast }, c1 = { ...zero, contrast: Math.min(200, e.contrast + d) };
    for (let v = 0; v < 256; v++) { const a = C.toneFn(c0, 1)(v), b = C.toneFn(c1, 1)(v); if (v < 127) assert.ok(b <= a); if (v > 128) assert.ok(b >= a); }
  }
  // и правда двигают (не просто «не в другую сторону»): оттенок +50 убавляет зелёный, контраст +50 разводит тёмное и светлое
  assert.ok(C.toneFn({ ...zero, tint: 50 }, 1)(128) < 128 - 3, 'оттенок не трогает зелёный');
  assert.ok(C.toneFn({ ...zero, contrast: 50 }, 1)(40) < 40 - 5 && C.toneFn({ ...zero, contrast: 50 }, 1)(215) > 215 + 5, 'контраст не работает');
});

test('насыщенность: -100 - серое (r = g = b), 0 - как было, сумма строк матрицы 1 (серое остаётся серым)', () => {
  const r = rng(503);
  const p = T.newProject();
  for (let k = 0; k < 300; k++) {
    const c = { color: { sat: -100 } };
    const fn = C.pixelFn(p, c);
    const [a, b, d] = fn(Math.floor(r() * 256), Math.floor(r() * 256), Math.floor(r() * 256));
    assert.ok(Math.abs(a - b) <= 1 && Math.abs(b - d) <= 1, `${a} ${b} ${d}`);
    const s = Math.round(r() * 400 - 200);
    for (const row of C.satMatrix(eff({ sat: s }))) assert.ok(Math.abs(row.reduce((x, y) => x + y, 0) - 1) < 1e-5);
    const g = Math.floor(r() * 256);
    const out = C.pixelFn(p, { color: { sat: Math.max(-100, Math.min(100, s)) } })(g, g, g);
    for (const v of out) assert.ok(Math.abs(v - g) <= 1, 'серое серым');
  }
  // серое из чистого цвета - его яркость по BT.601 (как у ffmpeg), а не среднее каналов
  const gray = C.pixelFn(p, { color: { sat: -100 } });
  assert.ok(Math.abs(gray(255, 0, 0)[0] - 76) <= 1 && Math.abs(gray(0, 255, 0)[0] - 150) <= 1 && Math.abs(gray(0, 0, 255)[0] - 29) <= 1);
});

test('наборы: сила 0 - ничего, 100 - числа набора, ручные складываются с набором; границы', () => {
  const r = rng(504);
  for (const id of Object.keys(C.PRESETS)) {
    assert.ok(C.isPlainColor(null, { filter: { id, k: 0 } }), `${id} сила 0`);
    const e = C.effective({ filter: { id, k: 100 } });
    for (const k of C.ADJ) assert.equal(e[k], C.PRESETS[id][k] || 0);
    const u = randColor(r);
    const h = C.effective({ color: u, filter: { id, k: 50 } });
    for (const k of C.ADJ) assert.equal(h[k], Math.max(-200, Math.min(200, (u[k] || 0) + (C.PRESETS[id][k] || 0) / 2)));
  }
  assert.ok(Object.keys(C.PRESETS).length >= 12);
  assert.deepEqual(C.cleanColor({ bright: 500, contrast: -7.4, sat: 'x', temp: 0, мусор: 5 }), { bright: 100, contrast: -7 });
});

// LUT: «ничего не меняет» размера n и случайный гладкий
function idCube(n) { const l = [`LUT_3D_SIZE ${n}`]; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) l.push(`${r / (n - 1)} ${g / (n - 1)} ${b / (n - 1)}`); return l.join('\n'); }
function randCube(r, n) { const l = ['TITLE "x"', '# коммент', `LUT_3D_SIZE ${n}`]; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let rr = 0; rr < n; rr++) l.push(`${r().toFixed(4)} ${r().toFixed(4)} ${r().toFixed(4)}`); return l.join('\r\n'); }
const invCube = () => { const n = 2, l = [`LUT_3D_SIZE ${n}`]; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) l.push(`${1 - r} ${1 - g} ${1 - b}`); return l.join('\n'); };

test('LUT .cube: «ничего не меняет» ничего не меняет, трилинейно не выходит за углы ячейки, сила 0 / 100, запись и чтение - то же; битые - ошибка', () => {
  const r = rng(505);
  for (let k = 0; k < 60; k++) {
    const n = 2 + Math.floor(r() * 16);
    const id = C.parseCube(idCube(n));
    assert.equal(id.size, n);
    for (let j = 0; j < 30; j++) { const x = [r(), r(), r()]; const o = C.lutAt(id, ...x); for (let i = 0; i < 3; i++) assert.ok(Math.abs(o[i] - x[i]) < 1e-5); }
    const text = randCube(r, 2 + Math.floor(r() * 6));
    const lut = C.parseCube(text);
    for (let j = 0; j < 30; j++) {
      const x = [r(), r(), r()];
      const o = C.lutAt(lut, ...x);
      for (const v of o) assert.ok(v >= -1e-6 && v <= 1 + 1e-6);
      const z = C.lutAt(C.lutTable(text, 0), ...x);
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(z[i] - x[i]) < 1e-5, 'сила 0');
      const h = C.lutAt(C.lutTable(text, 50), ...x);
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(h[i] - (x[i] + o[i]) / 2) < 1e-5, 'сила 50 - посередине');
    }
    const back = C.parseCube(C.cubeText(lut));
    for (let i = 0; i < lut.table.length; i++) assert.ok(Math.abs(back.table[i] - lut.table[i]) < 1e-6);
    // угол ячейки: точно значение таблицы
    const s = lut.size - 1;
    const [a, b, c] = [Math.floor(r() * lut.size), Math.floor(r() * lut.size), Math.floor(r() * lut.size)];
    const at = C.lutAt(lut, a / s, b / s, c / s);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(at[i] - lut.table[((c * lut.size + b) * lut.size + a) * 3 + i]) < 1e-6);
  }
  const dom = C.parseCube('DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2\nLUT_3D_SIZE 2\n0 0 0\n2 0 0\n0 2 0\n2 2 0\n0 0 2\n2 0 2\n0 2 2\n2 2 2');
  assert.ok(Math.abs(C.lutAt(dom, 0.5, 0.25, 1)[0] - 0.5) < 1e-6, 'область 0..2 приводится к 0..1');
  const mid = C.parseCube(`DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2\nLUT_3D_SIZE 2\n${'1 1 1\n'.repeat(8)}`);
  assert.ok(Math.abs(C.lutAt(mid, 0.3, 0.6, 0.9)[1] - 0.5) < 1e-6, 'в области 0..2 значение 1 - это середина');
  for (const bad of ['', 'LUT_3D_SIZE 2\n0 0 0', 'LUT_1D_SIZE 4\n0 0 0', 'LUT_3D_SIZE 1\n0 0 0', 'LUT_3D_SIZE 99', `LUT_3D_SIZE 2\n${'0 0 x\n'.repeat(8)}`, '1 2 3', `LUT_3D_SIZE 2\n${'0 0 0\n'.repeat(9)}`, `LUT_1D_SIZE 4\nLUT_3D_SIZE 2\n${'0 0 0\n'.repeat(8)}`, 42]) {
    assert.throws(() => C.parseCube(bad), /bad-lut/, JSON.stringify(bad).slice(0, 40));
  }
});

test('правки: цвет, набор, LUT, сброс - новый проект; замок и чужой LUT - ничего; тот же LUT - тот же id; повтор, разрез и стоп-кадр берут цвет', () => {
  const r = rng(506);
  for (let k = 0; k < 100; k++) {
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 6 });
    const id = p.video[0].id;
    const snap = JSON.stringify(p);
    const u = randColor(r, 0.9);
    let q = C.setColor(p, 'video', id, u);
    assert.equal(JSON.stringify(p), snap);
    assert.deepEqual(q.video[0].color || {}, C.cleanColor(u));
    q = C.setFilter(q, 'video', id, pick(r, Object.keys(C.PRESETS)), Math.round(r() * 150 - 20));
    assert.ok(q.video[0].filter.k >= 0 && q.video[0].filter.k <= 100);
    assert.equal(C.setFilter(q, 'video', id, 'мусор').video[0].filter, undefined, 'нет такого набора - без набора');
    const text = randCube(r, 3);
    const a = C.addLut(q, 'my.cube', text);
    const b = C.addLut(a.project, 'again.cube', text);
    assert.equal(b.id, a.id); assert.equal(b.project, a.project);
    q = C.setLut(a.project, 'video', id, a.id, 70);
    assert.deepEqual(q.video[0].lut, { id: a.id, k: 70 });
    assert.equal(C.setLut(q, 'video', id, 'lut99'), q, 'чужой LUT');
    const locked = K.setTrack(q, 'main', { locked: true });
    assert.equal(C.setColor(locked, 'video', id, { bright: 50 }), locked);
    assert.equal(C.resetColor(locked, 'video', id), locked);
    const z = C.resetColor(q, 'video', id);
    assert.ok(C.isPlainColor(z, z.video[0]) && !z.video[0].color && !z.video[0].lut && !z.video[0].filter);
    const d = K.duplicate(q, 'video', id);
    assert.deepEqual([d.video[1].color, d.video[1].filter, d.video[1].lut], [q.video[0].color, q.video[0].filter, q.video[0].lut]);
    const f = K.freezeAt(q, 1 + r() * 3);
    const frz = f.video.find((x) => x.kind === 'freeze');
    assert.deepEqual([frz.color, frz.filter, frz.lut], [q.video[0].color, q.video[0].filter, q.video[0].lut], 'стоп-кадр того же цвета');
  }
  assert.throws(() => C.addLut(T.newProject(), 'x', 'не LUT'), /bad-lut/);
});

test('файл проекта: цвет, наборы и LUT сохраняются и открываются те же; битый LUT и ссылки на него выпадают', () => {
  const r = rng(507);
  for (let k = 0; k < 40; k++) {
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 6 });
    p = K.addOverlay(p, { src: 'o', name: 'o.png', kind: 'image' });
    const a = C.addLut(p, 'a.cube', randCube(r, 2 + Math.floor(r() * 4)));
    p = a.project;
    for (const [items, c] of [['video', p.video[0]], ['overlay', p.overlay[0]]]) {
      p = C.setColor(p, items, c.id, randColor(r));
      if (r() < 0.7) p = C.setFilter(p, items, c.id, pick(r, Object.keys(C.PRESETS)), Math.round(r() * 100));
      if (r() < 0.7) p = C.setLut(p, items, c.id, a.id, Math.round(r() * 100));
    }
    const q = T.loadProject(T.saveProject(p));
    assert.deepEqual(q.luts, p.luts);
    for (const items of ['video', 'overlay']) for (const key of ['color', 'filter', 'lut']) assert.deepEqual(q[items][0][key], p[items][0][key], `${items}.${key}`);
    assert.deepEqual(C.lutFiles(q), C.lutFiles(p));
  }
  const file = { kind: 'video-project', v: 2, aspect: '16:9', luts: { lut1: { name: 'bad', text: 'LUT_3D_SIZE 2\n0 0 0' }, lut2: { name: 'ok', text: invCube() }, zzz: { text: invCube() } },
    video: [{ name: 'v.mp4', dur: 3, in: 0, out: 3, speed: 1, lut: { id: 'lut1', k: 50 }, color: { bright: 999 }, filter: { id: 'noir', k: 'x' } }, { name: 'w.mp4', dur: 3, in: 0, out: 3, speed: 1, lut: { id: 'lut2', k: 30 } }], overlay: [], audio: [], text: [], tracks: [] };
  const lp = T.loadProject(JSON.stringify(file));
  assert.deepEqual(Object.keys(lp.luts), ['lut2']);
  assert.equal(lp.video[0].lut, undefined);
  assert.deepEqual(lp.video[0].color, { bright: 100 });
  assert.deepEqual(lp.video[0].filter, { id: 'noir', k: 100 });
  assert.deepEqual(lp.video[1].lut, { id: 'lut2', k: 30 });
});

function graphLabels(g) {
  const made = new Set();
  for (const seg of g.split(';')) {
    const ins = [...seg.match(/^(\[[^\]]+\])*/)[0].matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
    for (const x of ins) if (!/^\d+:/.test(x)) assert.ok(made.has(x), `метка ${x} читается раньше, чем создана`);
    for (const m of seg.match(/(\[[^\]]+\])+$/)[0].matchAll(/\[([^\]]+)\]/g)) made.add(m[1]);
  }
}
const segments = (g) => { const out = []; let q = false, cur = ''; for (const ch of g) { if (ch === "'") q = !q; if (ch === ';' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const filesOf = (p) => ({ video: p.video.map((c, i) => `v${i}.mp4`), overlay: p.overlay.map((o, i) => `o${i}.mp4`), audio: p.audio.map((a, i) => `a${i}.wav`), text: p.text.map((x, i) => `t${i}.png`) });

test('план: у клипа с цветом - насыщенность, тон и LUT своим файлом (имена = lutFiles), без цвета - ничего; у «поверх» цвет после хромакея', () => {
  const r = rng(508);
  for (let k = 0; k < 150; k++) {
    let p = T.newProject(pick(r, ['16:9', '9:16']));
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) p = T.addClip(p, { src: `v${i}`, name: `v${i}.mp4`, dur: 3 });
    p = K.addOverlay(p, { src: 'o', name: 'o.mp4', dur: 2 });
    const a = C.addLut(p, 'l.cube', randCube(r, 3));
    p = a.project;
    for (const [items, c] of [...p.video.map((c) => ['video', c]), ['overlay', p.overlay[0]]]) {
      if (r() < 0.5) p = C.setColor(p, items, c.id, randColor(r));
      if (r() < 0.3) p = C.setFilter(p, items, c.id, pick(r, Object.keys(C.PRESETS)), Math.round(r() * 100));
      if (r() < 0.4) p = C.setLut(p, items, c.id, a.id, Math.round(r() * 100));
    }
    if (r() < 0.5) p = K.setFx(p, 'overlay', p.overlay[0].id, { key: { color: '#00ff00', sim: 0.3, soft: 0.1 } });
    const plan = exportPlan(p, filesOf(p));
    const g = plan.args[plan.args.indexOf('-filter_complex') + 1];
    const segs = segments(g);
    graphLabels(segs.join(';').replace(/'[^']*'/g, "''"));
    const names = C.lutFiles(p).map((f) => f.name);
    const used = [...g.matchAll(/lut3d=file=([\w.]+)/g)].map((m) => m[1]);
    assert.deepEqual(used.sort(), [...names].sort(), 'LUT в плане = файлы LUT');
    assert.equal(new Set(names).size, names.length, 'у каждого клипа свой файл LUT');
    p.video.forEach((c, i) => {
      const seg = segs.find((x) => x.endsWith(`[vc${i}]`)) || '';
      const e = C.effective(c);
      assert.equal(Boolean(seg), !C.isPlainColor(p, c), `клип ${i}: цвет`);
      assert.equal(/colorchannelmixer=rr/.test(seg), e.sat !== 0, `клип ${i}: насыщенность`);
      assert.equal(/lutrgb=/.test(seg), !C.isPlainTone({ ...e, sat: 0 }), `клип ${i}: тон`);
      assert.equal(/lut3d=/.test(seg), Boolean(c.lut && c.lut.k > 0), `клип ${i}: LUT`);
    });
    const o = p.overlay[0];
    const oseg = segs.find((x) => x.endsWith('[o0]')) || '';
    if (o.key && !C.isPlainColor(p, o)) assert.ok(oseg.indexOf('chromakey') < oseg.indexOf('format=rgba'), 'сначала хромакей');
    assert.equal(/format=rgba/.test(oseg), !C.isPlainColor(p, o), '«поверх»: цвет');
    for (const f of C.lutFiles(p)) assert.doesNotThrow(() => C.parseCube(f.text));
  }
});

const ff = await findFfmpeg();
test('настоящий ffmpeg: цветные плашки с насыщенностью, тоном и LUT - в готовом видео те же цвета, что считает просмотр', { skip: ff ? false : 'ffmpeg not installed', timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-col-'));
  try {
    const cols = ['0xd03020', '0x20a040', '0x3050d0', '0xe0c040', '0x808080', '0x302018'];
    const src = cols.map((c, i) => `color=c=${c}:s=160x240[c${i}]`).join(';') + `;${cols.map((_, i) => `[c${i}]`).join('')}hstack=inputs=${cols.length}`;
    assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-filter_complex', src, '-frames:v', '1', path.join(dir, 'v0.png')]).status, 0);
    // точные цвета плашек - как их прочитал ffmpeg из PNG
    const read = (file, w, h) => spawnSync(ff.bin, ['-hide_banner', '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=neighbor`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 }).stdout;
    const inp = read(path.join(dir, 'v0.png'), 960, 240);
    const r = rng(509);
    for (const variant of [{ color: { sat: 40, bright: 10, contrast: 25, temp: 30, shadows: 20, highlights: -30, tint: 10 } }, { filter: { id: 'sepia', k: 80 } }, { color: { sat: -60 }, lut: 1 }]) {
      let p = T.newProject('16:9');
      p = T.addClip(p, { src: 'v', name: 'v0.png', kind: 'image' });
      p = T.trimClip(p, p.video[0].id, 0, 1);
      const id = p.video[0].id;
      if (variant.color) p = C.setColor(p, 'video', id, variant.color);
      if (variant.filter) p = C.setFilter(p, 'video', id, variant.filter.id, variant.filter.k);
      if (variant.lut) { const a = C.addLut(p, 'r.cube', randCube(r, 5)); p = C.setLut(a.project, 'video', id, a.id, 75); }
      for (const f of C.lutFiles(p)) fs.writeFileSync(path.join(dir, f.name), f.text);
      const plan = exportPlan(p, { video: ['v0.png'], overlay: [], audio: [], text: [] }, { output: 'out.mp4', crf: 4 });
      const res = spawnSync(ff.bin, plan.args, { cwd: dir, encoding: 'utf8' });
      assert.equal(res.status, 0, res.stderr.split('\n').slice(-12).join('\n'));
      // кадр 1280x720: картинка 960x240 вписана по ширине (1280x320), плашка i - центр x = (i + 0.5) / 6 * 1280
      const out = read(path.join(dir, 'out.mp4'), 1280, 720);
      const fn = C.pixelFn(p, p.video[0]);
      cols.forEach((_, i) => {
        const ix = Math.round((i + 0.5) * 160), o = (120 * 960 + ix) * 3;
        const want = fn(inp[o], inp[o + 1], inp[o + 2]);
        const ox = Math.round(((i + 0.5) / 6) * 1280), q = (360 * 1280 + ox) * 3;
        const got = [out[q], out[q + 1], out[q + 2]];
        for (let c = 0; c < 3; c++) assert.ok(Math.abs(got[c] - want[c]) <= 12, `${JSON.stringify(variant)} плашка ${i}: ${got} != ${want}`);
      });
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
