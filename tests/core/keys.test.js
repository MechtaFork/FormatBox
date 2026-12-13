// Законы этапа 4 редактора (ключевые кадры): значение между ключами, ключи прилипли к кадру исходника (обрезка, разрез,
// скорость, кривая, реверс не меняют движения), ромбик и удаление без скачка, файл проекта, план ffmpeg (ломаная =
// значение, выражение = ломаная, команды непрозрачности) и проверка настоящим ffmpeg (место в кадре и громкость)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as K from '../../web/core/tracks.js';
import * as F from '../../web/core/clipfx.js';
import * as KF from '../../web/core/keys.js';
import { exportPlan } from '../../web/core/editplan.js';
import { findFfmpeg, probe } from '../../electron/backend/ffmpeg.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} != ${b}`);

// случайный клип видео: обрезка, скорость, кривая, реверс
function clip(r, extra = {}) {
  const dur = 4 + r() * 10;
  const a = r() * 2;
  return { id: 1, kind: 'video', hasAudio: true, src: 'v', name: 'v.mp4', dur, in: a, out: Math.min(dur, a + 1 + r() * 6), speed: pick(r, [0.5, 1, 1, 1.5, 2, 3]), volume: 1, trans: null,
    ...(r() < 0.35 ? { curve: pick(r, Object.keys(F.CURVES)) } : {}), ...(r() < 0.3 ? { reverse: true } : {}), ...extra };
}
// случайные ключи свойства по исходнику [in, out] (и чуть за краями - так бывает после обрезки)
function keys(r, c, prop, n = 1 + Math.floor(r() * 5)) {
  const [lo, hi] = KF.RANGE[prop];
  const list = [];
  for (let i = 0; i < n; i++) list.push({ t: c.in - 0.5 + r() * (c.out - c.in + 1), v: prop === 'angle' ? r() * 720 - 360 : lo + r() * (hi - lo), e: pick(r, KF.EASES) });
  return KF.cleanKf({ [prop]: list.map((k) => ({ ...k, t: Math.max(0, k.t) })) })?.[prop] || [{ t: c.in, v: lo, e: 'linear' }];
}
function keyed(r, c, props = KF.KEY_PROPS) {
  const kf = {};
  for (const p of props) if (r() < 0.7) kf[p] = keys(r, c, p);
  if (!Object.keys(kf).length) kf.x = keys(r, c, 'x');
  return { ...c, kf };
}
function project(r) {
  let p = T.newProject(pick(r, ['16:9', '9:16', '1:1']));
  const n = 1 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    p = T.addClip(p, { src: `v${i}`, name: `v${i}.mp4`, dur: 4 + r() * 6 });
    const c = p.video.at(-1);
    p = T.trimClip(p, c.id, r() * 1.5, c.dur - r() * 1.5);
    if (r() < 0.4) p = T.setSpeed(p, c.id, pick(r, [0.5, 2]));
    if (r() < 0.3) p = K.setFx(p, 'video', c.id, { curve: pick(r, Object.keys(F.CURVES)) });
    if (r() < 0.3) p = K.setFx(p, 'video', c.id, { reverse: true });
    if (r() < 0.6) { const cc = p.video.at(-1); p = { ...p, video: p.video.map((v) => (v.id === cc.id ? keyed(r, cc) : v)) }; }
  }
  return p;
}

test('значение между ключами: в ключе - его число, между соседями - не выходит за них и идёт в одну сторону, до первого и после последнего - крайние', () => {
  const r = rng(401);
  for (let k = 0; k < 400; k++) {
    const c = { in: 0, out: 10 };
    const ks = keys(r, c, pick(r, KF.KEY_PROPS), 2 + Math.floor(r() * 5));
    for (const x of ks) assert.equal(KF.valueAt(ks, x.t), x.v);
    assert.equal(KF.valueAt(ks, ks[0].t - 1), ks[0].v);
    assert.equal(KF.valueAt(ks, ks.at(-1).t + 1), ks.at(-1).v);
    for (let i = 1; i < ks.length; i++) {
      const a = ks[i - 1], b = ks[i];
      let prev = a.v;
      for (let j = 1; j < 20; j++) {
        const v = KF.valueAt(ks, a.t + ((b.t - a.t) * j) / 20);
        assert.ok(v >= Math.min(a.v, b.v) - 1e-9 && v <= Math.max(a.v, b.v) + 1e-9, 'не выходит за соседей');
        assert.ok(b.v >= a.v ? v >= prev - 1e-9 : v <= prev + 1e-9, `в одну сторону (${a.e})`);
        if (a.e === 'hold') assert.equal(v, a.v, 'без перехода - держит');
        if (a.e === 'linear') near(v, a.v + ((b.v - a.v) * j) / 20, 1e-9, 'ровно');
        prev = v;
      }
    }
  }
  // плавности различаются: в первой четверти «медленный старт» ниже ровного, «медленный конец» - выше
  assert.ok(KF.ease('in', 0.25) < 0.25 && KF.ease('out', 0.25) > 0.25 && KF.ease('inOut', 0.25) < 0.25 && KF.ease('inOut', 0.75) > 0.75);
  for (const e of KF.EASES) if (e !== 'hold') { near(KF.ease(e, 0), 0, 1e-12, e); near(KF.ease(e, 1), 1, 1e-12, e); }
});

test('время: шкала -> исходник -> шкала возвращает то же (кривая, реверс, стоп-кадр, кусок звука); вне обрезки - null', () => {
  const r = rng(402);
  for (let k = 0; k < 300; k++) {
    const c = pick(r, [clip(r), { kind: 'freeze', in: 0, out: 0.5 + r() * 3, speed: 1 }, { in: r() * 2, out: 3 + r() * 3, speed: pick(r, [0.5, 1, 2]) }]);
    const len = KF.itemLen(c);
    for (let j = 0; j <= 20; j++) {
      const l = (len * j) / 20;
      const s = KF.keyTime(c, l);
      assert.ok(s >= c.in - 1e-9 && s <= c.out + 1e-9);
      near(KF.localOf(c, s), l, 1e-6, 'туда и обратно');
    }
    assert.equal(KF.localOf(c, c.in - 0.1), null);
    assert.equal(KF.localOf(c, c.out + 0.1), null);
  }
});

test('поставить ключ: старый проект не меняется, ключи по порядку, рядом стоящий заменяется, число в границах; замок, чужое свойство и момент вне клипа - ничего', () => {
  const r = rng(403);
  for (let k = 0; k < 300; k++) {
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 6 });
    const id = p.video[0].id;
    const snap = JSON.stringify(p);
    const prop = pick(r, KF.KEY_PROPS);
    const local = r() * 6;
    const v = r() * 10000 - 5000;
    const q = KF.setKey(p, 'video', id, prop, local, v);
    assert.equal(JSON.stringify(p), snap, 'старый не меняется');
    const ks = q.video[0].kf[prop];
    assert.equal(ks.length, 1);
    assert.equal(ks[0].v, Math.min(KF.RANGE[prop][1], Math.max(KF.RANGE[prop][0], v)));
    near(KF.propAt('video', q.video[0], prop, local), ks[0].v, 1e-12, 'видно в этот момент');
    // ещё ключи: по порядку; тот же момент (ближе KEY_EPS) - замена
    let qq = q;
    const snapQ = JSON.stringify(q);
    for (let j = 0; j < 6; j++) qq = KF.setKey(qq, 'video', id, prop, r() * 6, KF.RANGE[prop][0]);
    assert.equal(JSON.stringify(q), snapQ, 'проект с ключами тоже не меняется');
    const n = qq.video[0].kf[prop].length;
    qq = KF.setKey(qq, 'video', id, prop, KF.localOf(qq.video[0], qq.video[0].kf[prop][0].t) + KF.KEY_EPS / 4, KF.RANGE[prop][1]);
    assert.equal(qq.video[0].kf[prop].length, n, 'рядом - замена, не новый');
    assert.equal(qq.video[0].kf[prop][0].v, KF.RANGE[prop][1]);
    const ts = qq.video[0].kf[prop].map((x) => x.t);
    assert.deepEqual(ts, [...ts].sort((a, b) => a - b));
    for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] >= KF.KEY_EPS - 1e-12, 'не теснее KEY_EPS');
    // запрещённое
    const locked = K.setTrack(p, 'main', { locked: true });
    assert.equal(KF.setKey(locked, 'video', id, prop, local, 0.5), locked, 'замок');
    assert.equal(KF.setKey(p, 'video', id, prop, 6.5, 0.5), p, 'вне клипа');
    assert.equal(KF.setKey(p, 'video', id, 'мусор', 1, 0.5), p);
    assert.equal(KF.setKey(p, 'video', 999, prop, 1, 0.5), p);
    assert.equal(KF.setKey(p, 'video', id, prop, 1, NaN), p);
  }
  // громкость - только у предмета со звуком; у куска звука - только громкость
  let p = T.addClip(T.newProject(), { src: 'i', name: 'i.png', kind: 'image' });
  assert.equal(KF.setKey(p, 'video', p.video[0].id, 'volume', 1, 1), p, 'у фото нет звука');
  p = T.addAudio(p, { src: 'a', name: 'a.wav', dur: 4 });
  assert.equal(KF.setKey(p, 'audio', p.audio[0].id, 'x', 1, 1), p, 'у звука нет места');
  assert.notEqual(KF.setKey(p, 'audio', p.audio[0].id, 'volume', 1, 0.2), p);
  assert.deepEqual(KF.propsOf('text', {}), []);
});

test('ключи прилипли к кадру: обрезка, скорость, разрез, повтор не меняют значение у того же кадра исходника', () => {
  const r = rng(404);
  for (let k = 0; k < 250; k++) {
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 10 });
    p = T.addClip(p, { src: 'w', name: 'w.mp4', dur: 5 });
    const id = p.video[0].id;
    p = T.trimClip(p, id, 1 + r(), 7 + r() * 2);
    if (r() < 0.4) p = K.setFx(p, 'video', id, { curve: pick(r, Object.keys(F.CURVES)) });
    if (r() < 0.3) p = K.setFx(p, 'video', id, { reverse: true });
    p = { ...p, video: p.video.map((v) => (v.id === id ? keyed(r, v) : v)) };
    const c0 = p.video[0];
    const check = (c, msg) => {
      for (let j = 0; j <= 12; j++) {
        const s = c.in + ((c.out - c.in) * j) / 12;
        for (const prop of KF.KEY_PROPS) near(KF.propAt('video', c, prop, KF.localOf(c, s)), KF.propAt('video', c0, prop, KF.localOf(c0, s)), 1e-6, `${msg} ${prop}`);
      }
    };
    check(T.trimClip(p, id, c0.in + 0.5, c0.out - 0.5).video[0], 'обрезка');
    check(T.setSpeed(p, id, pick(r, [0.5, 2, 3])).video[0], 'скорость');
    check(K.duplicate(p, 'video', id).video[1], 'повтор');
    // разрез: у каждой половины кадр исходника - то же значение; без кривой - и каждый момент шкалы тот же
    const lay = T.layout(p);
    const cut = lay[0].start + 0.3 + r() * (lay[0].len - 0.6);
    const q = T.splitAt(p, cut);
    if (q === p) continue;
    check(q.video[0], 'левая половина');
    check(q.video[1], 'правая половина');
    if (F.fx(c0).curve) continue;
    const ql = T.layout(q);
    for (let j = 0; j <= 30; j++) {
      const t = (lay[0].len * j) / 30;
      const i = ql.findIndex((x) => t < x.end - 1e-9);
      const ii = i < 0 ? 1 : Math.min(1, i);
      for (const prop of KF.KEY_PROPS) near(KF.propAt('video', q.video[ii], prop, t - ql[ii].start), KF.propAt('video', c0, prop, t), (KF.RANGE[prop][1] - KF.RANGE[prop][0]) * 0.01, `разрез ${prop} t=${t}`);
    }
  }
});

test('ромбик: поставить и снять - всё как было; снять последний видимый ключ - свойство без ключей с тем же значением (без скачка)', () => {
  const r = rng(405);
  for (let k = 0; k < 250; k++) {
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 8 });
    const id = p.video[0].id;
    p = K.setFx(p, 'video', id, { x: r(), y: r(), scale: 0.2 + r(), opacity: r(), angle: r() * 90 });
    p = { ...p, video: p.video.map((v) => ({ ...v, volume: r() * 2 })) };
    const local = r() * 8;
    const on = KF.toggleKey(p, 'video', id, local);
    assert.ok(KF.hasKeyAt(on.video[0], local), 'ключ стоит');
    assert.equal(on.video[0].kf ? Object.keys(on.video[0].kf).length : 0, KF.propsOf('video', p.video[0]).length, 'все свойства');
    for (const prop of KF.KEY_PROPS) near(KF.propAt('video', on.video[0], prop, r() * 8), KF.propAt('video', p.video[0], prop, 0), 1e-9, 'один ключ - то же число');
    const off = KF.toggleKey(on, 'video', id, local);
    assert.equal(off.video[0].kf, undefined, 'ключей нет');
    for (const prop of KF.KEY_PROPS) near(KF.propAt('video', off.video[0], prop, local), KF.propAt('video', p.video[0], prop, local), 1e-9, prop);
    // несколько ключей, снимаем по одному: в момент снятия значение не прыгает
    let q = on;
    const times = [local];
    for (let j = 0; j < 3; j++) {
      const t = r() * 8;
      times.push(t);
      q = KF.setKey(q, 'video', id, pick(r, ['x', 'scale', 'opacity']), t, r());
    }
    for (const t of times) {
      const was = KF.KEY_PROPS.map((prop) => KF.propAt('video', q.video[0], prop, t));
      const had = KF.hasKeyAt(q.video[0], t);
      const q2 = KF.removeKeyAt(q, 'video', id, t);
      if (!had) { assert.equal(q2, q); continue; }
      assert.ok(!KF.hasKeyAt(q2.video[0], t));
      for (const prop of KF.KEY_PROPS) if (!KF.isKeyed(q2.video[0], prop)) near(KF.propAt('video', q2.video[0], prop, t), was[KF.KEY_PROPS.indexOf(prop)], 1e-9, `без скачка ${prop}`);
      q = q2;
    }
    // сброс анимации: ключей нет, значения - в момент сброса
    const cl = KF.clearKeys(on, 'video', id, local);
    assert.equal(cl.video[0].kf, undefined);
    assert.equal(KF.clearKeys(cl, 'video', id), cl);
    assert.equal(KF.toggleKey(K.setTrack(on, 'main', { locked: true }), 'video', id, local).video[0].kf !== undefined, true, 'замок - ключи остаются');
  }
});

test('правка из окна: свойство с ключами - ключ в этот момент, без ключей - обычное поле; снять последний видимый ключ при ключах за обрезкой - анимации нет; сброс - числа момента сброса', () => {
  const r = rng(411);
  for (let k = 0; k < 200; k++) {
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 8 });
    const id = p.video[0].id;
    p = KF.setKey(p, 'video', id, 'x', 1, 0.2);
    p = KF.setKey(p, 'video', id, 'x', 5, 0.8);
    const l = 0.5 + r() * 6;
    const vx = r(), vs = 0.1 + r() * 3;
    const q = KF.setProps(p, 'video', id, { x: vx, scale: vs, мусор: 1 }, l);
    near(KF.propAt('video', q.video[0], 'x', l), vx, KF.hasKeyAt(p.video[0], l) ? 0.005 : 1e-9, 'x в этот момент (рядом с ключом - его заменили)');
    assert.equal(q.video[0].kf.x.length, KF.hasKeyAt(p.video[0], l) ? 2 : 3, 'x - ключом');
    assert.equal(q.video[0].kf.scale, undefined, 'размер без ключей - обычным полем');
    near(F.fx(q.video[0]).scale, vs, 1e-9, 'размер');
    for (let j = 0; j <= 8; j++) near(KF.propAt('video', q.video[0], 'scale', j), vs, 1e-9, 'размер везде один');
    assert.equal(KF.setProps(K.setTrack(p, 'main', { locked: true }), 'video', id, { x: 0.5 }, l).video[0].kf.x.length, 2, 'замок');
    // ключи за обрезкой: клип обрезан так, что виден только ключ в 5 с
    let t2 = T.trimClip(p, id, 3, 7);
    const c2 = t2.video[0];
    assert.deepEqual(KF.keyLocals(c2).map((x) => Math.round(x * 1000)), [2000]);
    const was = KF.propAt('video', c2, 'x', 2);
    t2 = KF.removeKeyAt(t2, 'video', id, 2);
    assert.equal(t2.video[0].kf, undefined, 'невидимые ключи не держат анимацию');
    near(F.fx(t2.video[0]).x, was, 1e-9, 'без скачка');
    // сброс между ключами: числа - в момент сброса
    const m = 1 + r() * 4;
    const cl = KF.clearKeys(p, 'video', id, m);
    near(F.fx(cl.video[0]).x, KF.propAt('video', p.video[0], 'x', m), 1e-9, 'сброс');
  }
});

test('плавность ключа и переходы: ставится всем свойствам в этот момент; следующий / предыдущий ключ - по порядку', () => {
  const r = rng(406);
  for (let k = 0; k < 150; k++) {
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 8 });
    const id = p.video[0].id;
    const ts = [0.5, 2 + r(), 4 + r(), 7];
    for (const t of ts) p = KF.toggleKey(p, 'video', id, t);
    const e = pick(r, KF.EASES);
    const q = KF.setEaseAt(p, 'video', id, ts[1], e);
    assert.equal(KF.easeAt(q.video[0], ts[1]), e);
    for (const prop of Object.keys(q.video[0].kf)) assert.equal(q.video[0].kf[prop][1].e, e);
    assert.equal(KF.setEaseAt(p, 'video', id, ts[1], 'мусор'), p);
    assert.equal(KF.setEaseAt(p, 'video', id, 1.3, 'in'), p, 'ключа нет');
    assert.equal(KF.easeAt(p.video[0], 1.3), null);
    const c = p.video[0];
    near(KF.nextKey(c, 0, 1), ts[0], 1e-6, 'вперёд');
    near(KF.nextKey(c, ts[1], 1), ts[2], 1e-6, 'вперёд от ключа');
    near(KF.nextKey(c, ts[2], -1), ts[1], 1e-6, 'назад');
    assert.equal(KF.nextKey(c, 7.5, 1), null);
    assert.equal(KF.nextKey(c, 0.2, -1), null);
    assert.deepEqual(KF.keyLocals(c).map((x) => Math.round(x * 1000)), ts.map((x) => Math.round(x * 1000)));
  }
});

test('файл проекта: ключи главной, «поверх» и звука сохраняются и открываются те же; битые ключи - в границах, по порядку, без двойников', () => {
  const r = rng(407);
  for (let k = 0; k < 120; k++) {
    let p = project(r);
    p = K.addOverlay(p, { src: 'o', name: 'o.mp4', dur: 5 }, { start: r() * 3 });
    p = T.addAudio(p, { src: 'a', name: 'a.wav', dur: 5, start: r() * 2 });
    p = KF.setKey(p, 'overlay', p.overlay[0].id, 'x', 1, r());
    p = KF.setKey(p, 'overlay', p.overlay[0].id, 'x', 3, r(), 'out');
    p = KF.setKey(p, 'audio', p.audio[0].id, 'volume', 0.5, r());
    p = KF.setKey(p, 'audio', p.audio[0].id, 'volume', 2, r(), 'hold');
    const q = T.loadProject(T.saveProject(p));
    for (const items of ['video', 'overlay', 'audio']) {
      p[items].forEach((c, i) => {
        const d = q[items][i];
        assert.deepEqual(d.kf, c.kf, `${items} ${i}`);
        for (let j = 0; j <= 8; j++) { const l = (KF.itemLen(c) * j) / 8; for (const prop of KF.propsOf(items, c)) near(KF.propAt(items, d, prop, l), KF.propAt(items, c, prop, l), 1e-9, prop); }
      });
    }
  }
  const junk = { x: [{ t: 3, v: 5, e: 'zz' }, { t: 1, v: -2 }, { t: 1.001, v: 0.5 }, { t: 'a', v: 1 }, null, { t: -1, v: 0.2 }, { t: 2, v: NaN }], volume: 'нет', мусор: [{ t: 1, v: 1 }], angle: [{ t: 0, v: 99999 }] };
  const c = KF.cleanKf(junk);
  assert.deepEqual(Object.keys(c).sort(), ['angle', 'x']);
  assert.deepEqual(c.x, [{ t: 1.001, v: 0.5, e: 'linear' }, { t: 3, v: KF.RANGE.x[1], e: 'linear' }]);
  assert.equal(c.angle[0].v, 3600);
  assert.equal(KF.cleanKf(null), undefined);
  assert.equal(KF.cleanKf({ x: [] }), undefined);
  const big = KF.cleanKf({ x: Array.from({ length: 5000 }, (_, i) => ({ t: i, v: 0.5 })) });
  assert.equal(big.x.length, KF.KEYS_MAX);
  // проект из файла с ключами: у фото громкости нет, мусор не проходит
  const file = { kind: 'video-project', v: 2, aspect: '16:9', video: [{ name: 'i.png', kind: 'image', dur: 600, in: 0, out: 3, speed: 1, kf: { volume: [{ t: 0, v: 1 }], x: [{ t: 0, v: 9 }] } }], overlay: [], audio: [], text: [], tracks: [] };
  const lp = T.loadProject(JSON.stringify(file));
  assert.deepEqual(lp.video[0].kf, { x: [{ t: 0, v: KF.RANGE.x[1], e: 'linear' }] });
});

test('отделить звук: ключи громкости уходят с ним (та же громкость в каждый момент); стоп-кадр берёт место и размер этого момента', () => {
  const r = rng(408);
  for (let k = 0; k < 150; k++) {
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 8 });
    const id = p.video[0].id;
    p = T.trimClip(p, id, r(), 6 + r());
    p = T.setSpeed(p, id, pick(r, [0.5, 1, 2]));
    p = KF.setKey(p, 'video', id, 'volume', 0.2, r() * 2);
    p = KF.setKey(p, 'video', id, 'volume', 2.5, r() * 2, pick(r, KF.EASES));
    p = KF.setKey(p, 'video', id, 'x', 0.1, r());
    p = KF.setKey(p, 'video', id, 'x', 2, r());
    p = KF.setKey(p, 'video', id, 'scale', 1, 0.2 + r());
    const q = K.detachAudio(p, 'video', id);
    const a = q.audio.at(-1);
    for (let j = 0; j <= 20; j++) { const l = (KF.itemLen(a) * j) / 20; near(KF.propAt('audio', a, 'volume', l), KF.propAt('video', p.video[0], 'volume', l), 1e-6, 'громкость'); }
    const t = 0.3 + r() * 2;
    const fz = K.freezeAt(p, t);
    const frz = fz.video.find((c) => c.kind === 'freeze');
    near(F.fx(frz).x, KF.propAt('video', p.video[0], 'x', t), 1e-9, 'x стоп-кадра');
    near(F.fx(frz).scale, KF.propAt('video', p.video[0], 'scale', t), 1e-9, 'размер стоп-кадра');
    assert.equal(frz.kf, undefined, 'у стоп-кадра своих ключей нет');
  }
});

// Вычислитель выражений плана (то подмножество, что пишет pwlExpr): числа, t, in, + - * /, скобки, if, lt
function evalExpr(src, vars) {
  let i = 0;
  const peek = () => src[i];
  const eat = (ch) => { assert.equal(src[i], ch, `ожидалось ${ch} в ${i}`); i++; };
  function primary() {
    if (peek() === '(') { eat('('); const v = sum(); eat(')'); return v; }
    if (peek() === '-') { i++; return -primary(); }
    const m = /^[a-z]+/.exec(src.slice(i));
    if (m) {
      i += m[0].length;
      if (m[0] === 'if' || m[0] === 'lt') {
        eat('('); const a = sum(); eat(','); const b = sum();
        if (m[0] === 'lt') { eat(')'); return a < b ? 1 : 0; }
        eat(','); const c = sum(); eat(')'); return a ? b : c;
      }
      assert.ok(m[0] in vars, `переменная ${m[0]}`);
      return vars[m[0]];
    }
    const n = /^\d+(\.\d+)?/.exec(src.slice(i));
    assert.ok(n, `число в ${i}: ${src.slice(i, i + 20)}`);
    i += n[0].length;
    return +n[0];
  }
  function prod() { let v = primary(); while (peek() === '*' || peek() === '/') { const o = src[i++]; const w = primary(); v = o === '*' ? v * w : v / w; } return v; }
  function sum() { let v = prod(); while (peek() === '+' || peek() === '-') { const o = src[i++]; const w = prod(); v = o === '+' ? v + w : v - w; } return v; }
  const v = sum();
  assert.equal(i, src.length, 'выражение прочитано целиком');
  return v;
}

test('план: ломаная повторяет значение (плавности, «без перехода», кривая, реверс), выражение ffmpeg = ломаная, команды непрозрачности по кадрам', () => {
  const r = rng(409);
  for (let k = 0; k < 250; k++) {
    const c = keyed(r, pick(r, [clip(r), { ...clip(r), kind: 'freeze', in: 0, out: 1 + r() * 3, speed: 1, curve: undefined, reverse: undefined }]));
    const len = KF.itemLen(c);
    for (const prop of KF.KEY_PROPS) {
      const pts = KF.propCurve('video', c, prop, len);
      for (let i = 1; i < pts.length; i++) assert.ok(pts[i][0] > pts[i - 1][0] - 1e-12, 'время идёт вперёд');
      const steps = KF.keyLocals(c);
      const span = KF.RANGE[prop][1] - KF.RANGE[prop][0];
      for (let j = 0; j <= 60; j++) {
        const t = (len * j) / 60;
        if (steps.some((s) => Math.abs(s - t) < 1e-6)) continue;
        near(KF.evalPwl(pts, t), KF.propAt('video', c, prop, t), span * 0.004 + 1e-9, `ломаная ${prop}`);
        near(evalExpr(KF.pwlExpr(pts, 't'), { t }), KF.evalPwl(pts, t), span * 1e-6 + 1e-6, `выражение ${prop}`);
      }
      near(evalExpr(KF.pwlExpr(pts, '(in/30)'), { in: 0 }), KF.evalPwl(pts, 0), 1e-6, 'выражение от номера кадра');
    }
    // непрозрачность: после команд с временем <= кадра - значение этого кадра (с точностью 0,001)
    const pts = KF.propCurve('video', c, 'opacity', len);
    const fps = pick(r, [24, 30, 60]);
    const cmds = KF.opacityCmds(pts, len, fps, 'colorchannelmixer@x').split(';').map((l) => l.split(' '));
    assert.equal(+cmds[0][0], 0, 'с первого кадра');
    for (let i = 1; i < cmds.length; i++) { assert.ok(+cmds[i][0] > +cmds[i - 1][0]); assert.notEqual(cmds[i][3], cmds[i - 1][3], 'строка только при смене'); }
    for (let f = 0; f <= Math.ceil(len * fps - 1e-9); f++) {
      const t = f / fps;
      const cur = cmds.filter((x) => +x[0] <= t + 1e-9).at(-1);
      assert.equal(cur[1], 'colorchannelmixer@x');
      near(+cur[3], KF.evalPwl(pts, t), 0.0006, `кадр ${f}`);
    }
  }
  assert.equal(KF.pwlExpr([[0, -0.5]]), '(-0.5)');
  assert.deepEqual(KF.propCurve('video', { kind: 'video', in: 0, out: 2, speed: 1, x: 0.3 }, 'x'), [[0, 0.3]]);
});

const filesOf = (p) => ({ video: p.video.map((c, i) => `v${i}.mp4`), overlay: p.overlay.map((o, i) => `o${i}.mp4`), audio: p.audio.map((a, i) => `a${i}.wav`), text: p.text.map((x, i) => `t${i}.png`) });
function graphLabels(g) {
  const made = new Set();
  for (const seg of g.split(';').filter((x) => /^\[|^[a-z]/.test(x) && /\]$/.test(x))) {
    const ins = [...seg.match(/^(\[[^\]]+\])*/)[0].matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
    for (const x of ins) if (!/^\d+:/.test(x)) assert.ok(made.has(x), `метка ${x} читается раньше, чем создана`);
    for (const m of seg.match(/(\[[^\]]+\])+$/)[0].matchAll(/\[([^\]]+)\]/g)) made.add(m[1]);
  }
}
// куски графа на верхнем уровне (точка с запятой внутри кавычек - часть выражения или команд)
const segments = (g) => { const out = []; let q = false, cur = ''; for (const ch of g) { if (ch === "'") q = !q; if (ch === ';' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };

test('план: предмет с ключами на картинке или наклоном - слой perspective с eval=frame (свой у каждого), без них - прежний путь; громкость с ключами - выражение; метки по порядку', () => {
  const r = rng(410);
  for (let k = 0; k < 200; k++) {
    let p = project(r);
    if (r() < 0.6) {
      p = K.addOverlay(p, { src: 'o', name: 'o.mp4', dur: 4 }, { start: r() * 2 });
      const o = p.overlay[0];
      if (r() < 0.5) p = { ...p, overlay: [keyed(r, { ...o, hasAudio: true })] };
      if (r() < 0.3) p = K.setFx(p, 'overlay', o.id, { blend: pick(r, F.BLENDS) });
      if (r() < 0.5) p = K.updateOverlay(p, o.id, { opacity: 0.3 + r() * 0.6 });
    }
    if (r() < 0.5) {
      p = T.addAudio(p, { src: 'a', name: 'a.wav', dur: 3 });
      p = T.updateAudio(p, p.audio[0].id, { volume: 0.05 + r() });
      p = K.setTrack(p, p.audio[0].track, { volume: 0.3 + r() });
      if (r() < 0.6) p = KF.setKey(KF.setKey(p, 'audio', p.audio[0].id, 'volume', 0, 0), 'audio', p.audio[0].id, 'volume', 2, 1);
    }
    const plan = exportPlan(p, filesOf(p));
    const g = plan.args[plan.args.indexOf('-filter_complex') + 1];
    const segs = segments(g);
    graphLabels(segs.join(';').replace(/'[^']*'/g, "''"));
    p.video.forEach((c, i) => {
      const seg = segs.find((x) => x.endsWith(`[vf${i}]`) || x.endsWith(`[v${i}]`) && x.startsWith(`[vs${i}]`)) || '';
      const moving = KF.isMoving('video', c);
      assert.equal(/perspective=/.test(seg), moving, `клип ${i}: perspective`);
      if (moving) { assert.match(seg, /sense=destination:eval=frame/); assert.equal(/sendcmd=/.test(seg), KF.isKeyed(c, 'opacity'), `клип ${i}: sendcmd`); }
      const aseg = segs.find((x) => x.endsWith(`[a${i}]`)) || '';
      if (/\[\d+:a\]/.test(aseg)) assert.equal(/eval=frame/.test(aseg), KF.isKeyed(c, 'volume'), `клип ${i}: громкость`);
    });
    p.overlay.forEach((o, i) => {
      const seg = segs.find((x) => x.endsWith(`[o${i}]`)) || '';
      assert.equal(/perspective=/.test(seg), KF.isMoving('overlay', o), `поверх ${i}`);
      // наложение у подвижного: непрозрачность уже в слое, blend - полный (иначе прозрачность дважды)
      const bl = segs.find((x) => x.endsWith(`[vo${i}]`) && /blend=/.test(x));
      if (bl) assert.equal(/all_opacity=1,/.test(bl), KF.isMoving('overlay', o) || o.opacity === 1, `поверх ${i}: all_opacity`);
    });
    p.audio.forEach((a, i) => {
      const seg = segs.find((x) => x.endsWith(`[m${i}]`)) || '';
      assert.equal(/volume=volume='/.test(seg), KF.isKeyed(a, 'volume'), `звук ${i}`);
      // с ключами громкость куска - из ключей, обычное поле не множится (только громкость дорожки)
      const tv = K.trackOf(p, a.track).volume;
      if (KF.isKeyed(a, 'volume')) assert.ok(seg.includes(`volume=volume='${Math.round(tv * 1000) / 1000}*(`), `звук ${i}: множитель - дорожка`);
    });
    // имена слоёв непрозрачности не повторяются
    const names = [...g.matchAll(/colorchannelmixer@(\w+)=/g)].map((m) => m[1]);
    assert.equal(new Set(names).size, names.length);
    assert.ok(Math.abs(plan.duration - T.duration(p)) < 1e-6);
  }
});

const ff = await findFfmpeg();
// кадр out.mp4 в момент t -> серые точки w x h
function frameGray(bin, file, t, w, h) {
  const r = spawnSync(bin, ['-hide_banner', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
  return r.stdout;
}
test('настоящий ffmpeg: белая полоса с ключами места, размера и наклона стоит в кадре там, где её рисует просмотр, наклон в ту же сторону; непрозрачность с ключами гасит её', { skip: ff ? false : 'ffmpeg not installed', timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-kf-'));
  try {
    assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'color=c=white:s=320x80', '-frames:v', '1', path.join(dir, 'v0.png')]).status, 0);
    let p = T.newProject('16:9');
    p = T.addClip(p, { src: 'w', name: 'v0.png', kind: 'image' });
    const id = p.video[0].id;
    p = KF.setKey(p, 'video', id, 'x', 0, 0.2);
    p = KF.setKey(p, 'video', id, 'x', 2, 0.8, 'inOut');
    p = KF.setKey(p, 'video', id, 'y', 0, 0.3);
    p = KF.setKey(p, 'video', id, 'y', 2, 0.7);
    p = KF.setKey(p, 'video', id, 'scale', 0, 0.2);
    p = KF.setKey(p, 'video', id, 'scale', 2, 0.3);
    p = KF.setKey(p, 'video', id, 'angle', 0, 0);
    p = KF.setKey(p, 'video', id, 'angle', 3, 45);
    p = KF.setKey(p, 'video', id, 'opacity', 0, 1);
    p = KF.setKey(p, 'video', id, 'opacity', 2, 1);
    p = KF.setKey(p, 'video', id, 'opacity', 2.6, 0, 'hold');
    p = KF.setKey(p, 'video', id, 'opacity', 2.7, 0);
    const plan = exportPlan(p, { video: ['v0.png'], overlay: [], audio: [], text: [] }, { output: 'out.mp4' });
    const r = spawnSync(ff.bin, plan.args, { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr.split('\n').slice(-15).join('\n'));
    const W = 128, H = 72;
    for (const t of [0.3, 1, 1.6]) {
      const g = frameGray(ff.bin, path.join(dir, 'out.mp4'), t, W, H);
      let s = 0, sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0;
      const pts = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g[y * W + x]; if (v > 128) { s += 1; sx += x + 0.5; sy += y + 0.5; pts.push([x + 0.5, y + 0.5]); } }
      assert.ok(s > 10, `полоса видна в ${t}`);
      for (const [x, y] of pts) { sxy += (x - sx / s) * (y - sy / s); sxx += (x - sx / s) ** 2; syy += (y - sy / s) ** 2; }
      // кадр видео - ровная сетка 1/30 с: ждём то место, что в ближайшем кадре
      const tt = Math.round(t * 30) / 30;
      const c = p.video[0];
      near(sx / s / W, KF.propAt('video', c, 'x', tt), 0.03, `x в ${t}`);
      near(sy / s / H, KF.propAt('video', c, 'y', tt), 0.04, `y в ${t}`);
      // размер: полоса 320x80 вписана в 1280 по ширине -> 1280 x 320 на scale 1, площадь поворотом не меняется
      const k = KF.propAt('video', c, 'scale', tt);
      const area = (k * 1280 * k * 320) / (1280 * 720);
      near(s / (W * H), area, area * 0.15, `размер в ${t}`);
      // наклон по часовой (ось y вниз, как в просмотре canvas.rotate): главная ось полосы - под тем же углом
      const ang = KF.propAt('video', c, 'angle', tt);
      const axis = (0.5 * Math.atan2(2 * sxy, sxx - syy) * 180) / Math.PI;
      near(axis, ang, 4, `наклон в ${t}`);
    }
    const dark = frameGray(ff.bin, path.join(dir, 'out.mp4'), 2.85, W, H);
    assert.ok(Math.max(...dark) < 40, 'непрозрачность 0 - квадрата нет');
    const info = await probe(ff.bin, path.join(dir, 'out.mp4'));
    assert.ok(Math.abs(info.duration - T.duration(p)) < 0.15);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('настоящий ffmpeg: громкость звука с ключами 0 -> 1 - в начале тихо, в конце громко; «поверх» с движением и наложением собирается', { skip: ff ? false : 'ffmpeg not installed', timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-kfa-'));
  try {
    const fix = (f) => path.join(import.meta.dirname, '..', 'fixtures', f);
    for (const [from, to] of [['clip.mp4', 'v0.mp4'], ['photo.jpg', 'o0.jpg'], ['tone.wav', 'a0.wav']]) fs.copyFileSync(fix(from), path.join(dir, to));
    let p = T.newProject('16:9');
    p = T.addClip(p, { src: 'v', name: 'clip.mp4', dur: 3 });
    p = K.setTrack(p, 'main', { muted: true });
    p = T.addAudio(p, { src: 'a', name: 'tone.wav', dur: 2 });
    const aid = p.audio[0].id;
    p = KF.setKey(p, 'audio', aid, 'volume', 0, 0);
    p = KF.setKey(p, 'audio', aid, 'volume', 0.6, 0, 'linear');
    p = KF.setKey(p, 'audio', aid, 'volume', 1.2, 1);
    p = K.addOverlay(p, { src: 'o', name: 'photo.jpg', kind: 'image' }, { start: 0.5 });
    const oid = p.overlay[0].id;
    p = K.setFx(p, 'overlay', oid, { blend: 'screen' });
    p = KF.setKey(p, 'overlay', oid, 'x', 0, 0.3);
    p = KF.setKey(p, 'overlay', oid, 'x', 2, 0.7);
    p = KF.setKey(p, 'overlay', oid, 'opacity', 0, 0.2);
    p = KF.setKey(p, 'overlay', oid, 'opacity', 2, 1);
    const plan = exportPlan(p, { video: ['v0.mp4'], overlay: ['o0.jpg'], audio: ['a0.wav'], text: [] }, { output: 'out.mp4' });
    const r = spawnSync(ff.bin, plan.args, { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr.split('\n').slice(-15).join('\n'));
    const level = (a, b) => {
      const x = spawnSync(ff.bin, ['-hide_banner', '-i', path.join(dir, 'out.mp4'), '-af', `atrim=${a}:${b},volumedetect`, '-f', 'null', '-'], { encoding: 'utf8' });
      return +/mean_volume: (-?[\d.]+) dB/.exec(x.stderr)[1];
    };
    const quiet = level(0.05, 0.5), loud = level(1.3, 1.9);
    assert.ok(quiet < -60, `в начале тихо: ${quiet} дБ`);
    assert.ok(loud > -40, `в конце громко: ${loud} дБ`);
    const info = await probe(ff.bin, path.join(dir, 'out.mp4'));
    assert.ok(Math.abs(info.duration - T.duration(p)) < 0.15);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
