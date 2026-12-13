// Законы этапа 3 редактора (клип): реверс, кривые скорости, поворот / отражение / кадрирование, место и размер,
// прозрачность, режим наложения, хромакей, повтор, стоп-кадр; план ffmpeg и проверка настоящим ffmpeg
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
import { exportPlan } from '../../web/core/editplan.js';
import { findFfmpeg, probe } from '../../electron/backend/ffmpeg.js';

const EPS = 1e-6;
const pick = (r, a) => a[Math.floor(r() * a.length)];

test('кривая скорости: длина = сумма кусков, время исходника идёт от in до out без пропусков и назад не идёт', () => {
  const r = rng(51);
  for (let k = 0; k < 300; k++) {
    const c = { kind: 'video', in: r() * 3, out: 0, speed: 0.25 + r() * 3, curve: pick(r, [null, ...Object.keys(F.CURVES)]), reverse: r() < 0.3 };
    c.out = c.in + 0.2 + r() * 8;
    const segs = F.speedSegments(c);
    const len = segs.reduce((s, g) => s + (g.to - g.from) / g.speed, 0);
    assert.ok(Math.abs(len - T.clipLen(c)) < 1e-6, 'длина на шкале = сумма кусков');
    assert.ok(Math.abs(segs[0].from - c.in) < EPS && Math.abs(segs.at(-1).to - c.out) < EPS);
    for (let i = 1; i < segs.length; i++) assert.ok(Math.abs(segs[i].from - segs[i - 1].to) < EPS, 'встык');
    let prev = null;
    for (let s = 0; s <= 40; s++) {
      const t = (T.clipLen(c) * s) / 40;
      const v = F.srcAt(c, t);
      assert.ok(v >= c.in - EPS && v <= c.out + EPS);
      if (prev !== null) assert.ok(c.reverse ? v <= prev + EPS : v >= prev - EPS, 'монотонно');
      prev = v;
    }
    const a = F.srcAt(c, 0), z = F.srcAt(c, T.clipLen(c));
    assert.ok(Math.abs(a - (c.reverse ? c.out : c.in)) < 1e-6 && Math.abs(z - (c.reverse ? c.in : c.out)) < 1e-6, 'с края до края');
  }
  assert.equal(F.curveFactor('нет'), 1);
});

test('границы клипа: поворот кратен 90, кадрирование до 45 % с края, место -1..2 (центр может уйти за край), размер 0,05..4, режим и хромакей из списка', () => {
  const r = rng(52);
  for (let k = 0; k < 400; k++) {
    const f = F.cleanFx({}, { rot: r() * 1000 - 500, crop: { l: r() - 0.3, t: r(), r: r() * 2, b: 'x' }, x: r() * 6 - 2.5, y: r() * 6 - 2.5, scale: r() * 10 - 2, opacity: r() * 3 - 1, blend: pick(r, [...F.BLENDS, 'мусор']), key: r() < 0.5 ? { color: pick(r, ['#00ff00', '#00FF00', 'зелёный']), sim: r() * 3, soft: r() * 3 - 1 } : null, curve: pick(r, ['hero', 'x', null]), flipH: 1, reverse: 0 });
    assert.ok(F.ROTS.includes(f.rot));
    for (const v of Object.values(f.crop)) assert.ok(v >= 0 && v <= F.CROP_MAX);
    assert.ok(f.x >= -1 && f.x <= 2 && f.y >= -1 && f.y <= 2 && f.scale >= 0.05 && f.scale <= 4 && f.opacity >= 0 && f.opacity <= 1);
    assert.ok(F.BLENDS.includes(f.blend));
    if (f.key) assert.ok(/^#[0-9a-f]{6}$/.test(f.key.color) && f.key.sim > 0 && f.key.sim <= 1 && f.key.soft >= 0 && f.key.soft <= 1);
    assert.ok(f.curve === null || F.CURVES[f.curve]);
    assert.equal(f.flipH, true); assert.equal(f.reverse, false);
  }
  assert.equal(F.cleanFx({}, { rot: -90 }).rot, 270);
});

test('прямоугольник в кадре: поворот на 90 меняет стороны, кадрирование - пропорции, центр в x, y, scale 1 - вписан', () => {
  const r = rng(53);
  for (let k = 0; k < 300; k++) {
    const c = F.cleanFx({}, { rot: pick(r, F.ROTS), crop: { l: r() * 0.4, t: r() * 0.4, r: r() * 0.4, b: r() * 0.4 }, x: r(), y: r(), scale: 1 });
    const iw = 100 + r() * 3000, ih = 100 + r() * 3000, W = 720 + r() * 1200, H = 720 + r() * 1200;
    const b = F.frameRect(c, iw, ih, W, H);
    let cw = iw * (1 - c.crop.l - c.crop.r), ch = ih * (1 - c.crop.t - c.crop.b);
    if (c.rot % 180) [cw, ch] = [ch, cw];
    assert.ok(Math.abs(b.w / b.h - cw / ch) < 1e-6, 'пропорции после кадрирования и поворота');
    assert.ok(b.w <= W + 1e-6 && b.h <= H + 1e-6 && (Math.abs(b.w - W) < 1e-6 || Math.abs(b.h - H) < 1e-6));
    assert.ok(Math.abs(b.x + b.w / 2 - c.x * W) < 1e-6 && Math.abs(b.y + b.h / 2 - c.y * H) < 1e-6);
  }
});

function project(r) {
  let p = T.newProject();
  for (let i = 0; i < 2 + Math.floor(r() * 3); i++) p = T.addClip(p, { src: `v${i}`, name: `v${i}.mp4`, kind: r() < 0.2 ? 'image' : 'video', dur: 1 + r() * 6 });
  if (r() < 0.6) p = K.addOverlay(p, { src: 'o', name: 'o.mp4', dur: 1 + r() * 3 }, { start: r() * 3 });
  if (r() < 0.6) p = T.addAudio(p, { src: 'a', name: 'a.wav', dur: 2, start: r() * 3 });
  if (r() < 0.6) p = T.addText(p, { text: 'x', start: r() * 2, end: 3 });
  return p;
}

test('свойства клипа: реверс и кривая только у видео, длина шкалы с кривой, замок - ничего, отделить звук у реверса нельзя', () => {
  const r = rng(54);
  for (let k = 0; k < 200; k++) {
    const p = project(r);
    const c = pick(r, p.video);
    const q = K.setFx(p, 'video', c.id, { reverse: true, curve: 'hero', rot: 90 });
    const n = q.video.find((x) => x.id === c.id);
    assert.equal(n.rot, 90);
    if (c.kind === 'video') {
      assert.ok(n.reverse && n.curve === 'hero');
      assert.ok(Math.abs(T.clipLen(n) - ((c.out - c.in) / c.speed) * F.curveFactor('hero')) < EPS);
      assert.equal(K.detachAudio(q, 'video', c.id), q);
    } else assert.ok(!n.reverse && !n.curve);
    const locked = K.setTrack(p, K.MAIN, { locked: true });
    assert.equal(K.setFx(locked, 'video', c.id, { rot: 180 }), locked);
    assert.equal(K.setFx(p, 'audio', 1, { rot: 90 }), p);
    assert.equal(K.setFx(p, 'video', 9999, { rot: 90 }), p);
  }
});

test('повтор: копия рядом, та же длина и свойства, новый id; на главной - следующим клипом, длина видео + длина клипа', () => {
  const r = rng(55);
  for (let k = 0; k < 200; k++) {
    let p = project(r);
    const items = pick(r, ['video', 'video', ...(p.overlay.length ? ['overlay'] : []), ...(p.audio.length ? ['audio'] : []), ...(p.text.length ? ['text'] : [])]);
    const c = pick(r, p[items]);
    if (items === 'video') p = K.setFx(p, 'video', c.id, { rot: 180, flipH: true });
    const c2 = p[items].find((x) => x.id === c.id);
    const q = K.duplicate(p, items, c.id);
    assert.equal(q[items].length, p[items].length + 1);
    const copy = q[items].find((x) => !p[items].some((y) => y.id === x.id));
    assert.ok(copy && copy.id !== c.id);
    const { id: _a, start: _s, end: _e, trans: _t, ...rest } = copy;
    const { id: _b, start: _s2, end: _e2, trans: _t2, ...orig } = c2;
    assert.deepEqual(rest, orig, 'те же свойства');
    if (items === 'video') {
      assert.equal(q.video[q.video.findIndex((x) => x.id === c.id) + 1].id, copy.id);
      assert.ok(T.videoDuration(q) >= T.videoDuration(p) + T.clipLen(c2) - 2 * T.TRANS_MAX - EPS);
      if (!p.video.some((x) => x.trans)) assert.ok(Math.abs(T.videoDuration(q) - T.videoDuration(p) - T.clipLen(c2)) < EPS);
    } else if (items === 'text') assert.ok(Math.abs(copy.start - c2.end) < EPS && Math.abs(copy.end - copy.start - (c2.end - c2.start)) < EPS);
    else assert.ok(copy.start > c2.start);
    assert.equal(T.undo(T.commit(T.createHistory(p), q)).present, p);
  }
});

test('стоп-кадр: кадр под отметкой встаёт с отметки на len секунд, видео длиннее ровно на len, после - то же, что было', () => {
  const r = rng(56);
  for (let k = 0; k < 300; k++) {
    let p = T.newProject();
    for (let i = 0; i < 1 + Math.floor(r() * 3); i++) p = T.addClip(p, { src: `v${i}`, name: `v${i}.mp4`, dur: 1 + r() * 5 });
    const d0 = T.videoDuration(p);
    const t = r() * d0 * 0.98;
    const len = 0.5 + r() * 3;
    const f0 = T.frameAt(p, t);
    const q = K.freezeAt(p, t, len);
    assert.ok(Math.abs(T.videoDuration(q) - d0 - len) < 1e-6, 'длиннее ровно на len');
    const frz = q.video.find((c) => c.kind === 'freeze');
    assert.ok(frz && !frz.hasAudio);
    const at = T.layout(q).find((x) => x.id === frz.id).start;
    assert.ok(Math.abs(at - t) <= T.MIN_LEN / 2 + EPS, 'с отметки');
    assert.ok(Math.abs(frz.at - f0.aT) < 2e-3, 'тот самый кадр');
    const mid = T.frameAt(q, at + len / 2);
    assert.equal(mid.a.id, frz.id);
    assert.ok(Math.abs(mid.aT - frz.at) < EPS, 'кадр стоит');
    // после стоп-кадра - то же, что было в t + s
    const s = r() * (d0 - t) * 0.9;
    const after = T.frameAt(q, at + len + s + 1e-4), before = T.frameAt(p, at + s + 1e-4);
    assert.equal(after.a.src, before.a.src);
    assert.ok(Math.abs(after.aT - before.aT) < 2e-3);
  }
  let p = T.addClip(T.newProject(), { src: 'i', kind: 'image' });
  assert.equal(K.freezeAt(p, 1), p, 'у фото стоп-кадра нет');
  p = T.addClip(T.newProject(), { src: 'v', dur: 3 });
  assert.equal(K.freezeAt(p, 5), p, 'за концом - ничего');
});

test('сохранить и открыть: свойства клипа, стоп-кадр и поверх с хромакеем возвращаются, мусор в файле - в границы', () => {
  const r = rng(57);
  for (let k = 0; k < 100; k++) {
    let p = project(r);
    const c = p.video.find((x) => x.kind === 'video');
    if (c) p = K.setFx(p, 'video', c.id, { reverse: r() < 0.5, curve: pick(r, [null, 'montage']), rot: 270, flipV: true, crop: { l: 0.1 }, x: 0.3, scale: 0.7, opacity: 0.5 });
    if (c && r() < 0.5) p = K.freezeAt(p, r() * 2, 1.5);
    if (p.overlay.length) p = K.setFx(p, 'overlay', p.overlay[0].id, { key: { color: '#00ff00', sim: 0.2, soft: 0.05 }, blend: 'screen', rot: 90 });
    const q = T.loadProject(T.saveProject(p));
    const strip = (x) => { const { id, src, track, ...o } = x; return JSON.parse(JSON.stringify({ ...o, ...F.fx(o) })); };
    assert.deepEqual(q.video.map(strip), p.video.map(strip));
    assert.deepEqual(q.overlay.map(strip), p.overlay.map(strip));
    assert.ok(Math.abs(T.duration(q) - T.duration(p)) < EPS);
  }
  const bad = JSON.parse(T.saveProject(T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 3 })));
  bad.video[0].rot = 30; bad.video[0].scale = 99; bad.video[0].crop = { l: 3 }; bad.video[0].blend = 'zzz';
  const q = T.loadProject(bad);
  assert.equal(q.video[0].rot ?? 0, 0); assert.equal(q.video[0].scale, 4); assert.equal(q.video[0].crop.l, F.CROP_MAX);
});

test('план: реверс - reverse и areverse, кривая - куски с concat, поворот и кадрирование - фильтры, режим наложения - blend, хромакей', () => {
  const r = rng(58);
  for (let k = 0; k < 200; k++) {
    let p = project(r);
    const c = pick(r, p.video);
    const patch = { reverse: r() < 0.5, curve: pick(r, [null, 'bullet']), rot: pick(r, F.ROTS), flipH: r() < 0.5, crop: { t: r() < 0.5 ? 0.1 : 0 }, scale: r() < 0.5 ? 1 : 0.6 };
    p = K.setFx(p, 'video', c.id, patch);
    if (p.overlay.length) p = K.setFx(p, 'overlay', p.overlay[0].id, { blend: pick(r, F.BLENDS), key: r() < 0.5 ? { color: '#00ff00' } : null });
    const n = p.video.find((x) => x.id === c.id);
    const files = { video: p.video.map((_, i) => `v${i}.mp4`), overlay: p.overlay.map((_, i) => `o${i}.mp4`), audio: p.audio.map((_, i) => `a${i}.wav`), text: p.text.map((_, i) => `t${i}.png`) };
    const plan = exportPlan(p, files);
    const g = plan.args[plan.args.indexOf('-filter_complex') + 1];
    const mine = g.split(';').filter((s) => s.includes(`vs${p.video.indexOf(n)}`)).join(';');
    if (n.kind === 'video') {
      assert.equal(/,reverse/.test(mine), Boolean(n.reverse));
      assert.equal((mine.match(/concat=n=8:v=1/g) || []).length, n.curve ? 1 : 0);
    }
    assert.equal(/transpose=1/.test(mine), n.rot === 90); assert.equal(/transpose=2/.test(mine), n.rot === 270);
    assert.equal(/hflip/.test(mine), Boolean(n.flipH) || n.rot === 180);
    assert.equal(/crop=/.test(mine), n.crop.t > 0);
    if (p.overlay.length) {
      const o = p.overlay[0];
      assert.equal(/blend=all_mode=/.test(g), o.blend !== 'normal');
      assert.equal(/chromakey=0x00ff00/.test(g), Boolean(o.key));
    }
    assert.ok(Math.abs(plan.duration - T.duration(p)) < EPS);
    // каждая метка, которую читают, создана раньше
    const made = new Set();
    for (const seg of g.split(';')) {
      for (const x of [...seg.match(/^(\[[^\]]+\])*/)[0].matchAll(/\[([^\]]+)\]/g)].map((m) => m[1])) if (!/^\d+:/.test(x)) assert.ok(made.has(x), `метка ${x}`);
      for (const m of seg.matchAll(/\[([^\]]+)\]/g)) made.add(m[1]);
    }
  }
});

const ff = await findFfmpeg();
test('этап 3 на настоящем ffmpeg: реверс, кривая, поворот, кадрирование, место, стоп-кадр, поверх с хромакеем и наложением - файл нужной длины', { skip: ff ? false : 'ffmpeg not installed', timeout: 300000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-fx-'));
  try {
    const fix = (f) => path.join(import.meta.dirname, '..', 'fixtures', f);
    for (const [a, b] of [['clip.mp4', 'v0.mp4'], ['clip.mp4', 'v1.mp4'], ['short.mp4', 'o0.mp4'], ['photo.jpg', 'o1.jpg']]) fs.copyFileSync(fix(a), path.join(dir, b));
    let p = T.newProject('16:9');
    p = T.addClip(p, { src: 'v0', name: 'clip.mp4', dur: 3 });
    p = T.addClip(p, { src: 'v1', name: 'clip.mp4', dur: 3 });
    p = K.setFx(p, 'video', p.video[0].id, { reverse: true, rot: 90, crop: { l: 0.1, b: 0.2 }, x: 0.4, scale: 0.8, opacity: 0.9 });
    p = K.setFx(p, 'video', p.video[1].id, { curve: 'montage', flipH: true });
    p = K.freezeAt(p, 4, 1);
    p = K.addOverlay(p, { src: 'o0', name: 'short.mp4', dur: 1 }, { start: 0.5 });
    p = K.setFx(p, 'overlay', p.overlay[0].id, { key: { color: '#00ff00', sim: 0.2, soft: 0.1 }, rot: 180 });
    p = K.addOverlay(p, { src: 'o1', name: 'photo.jpg', kind: 'image' }, { start: 2 });
    p = K.setFx(p, 'overlay', p.overlay[1].id, { blend: 'multiply' });
    const files = { video: p.video.map((c) => (c.src === 'v0' ? 'v0.mp4' : 'v1.mp4')), overlay: ['o0.mp4', 'o1.jpg'], audio: [], text: [] };
    const plan = exportPlan(p, files, { output: 'out.mp4' });
    const r = spawnSync(ff.bin, plan.args, { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr.split('\n').slice(-12).join('\n'));
    const info = await probe(ff.bin, path.join(dir, 'out.mp4'));
    assert.ok(Math.abs(info.duration - T.duration(p)) < 0.15, `${info.duration} != ${T.duration(p)}`);
    assert.equal(`${info.width}x${info.height}`, '1280x720');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('разрез клипа: каждый момент шкалы показывает тот же кадр исходника (и у клипа «назад» - найдено законом ключей 12.12)', () => {
  const r = rng(58);
  for (let k = 0; k < 300; k++) {
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.mp4', dur: 6 + r() * 6 });
    const id = p.video[0].id;
    p = T.trimClip(p, id, r() * 2, p.video[0].dur - r() * 2);
    p = T.setSpeed(p, id, pick(r, [0.5, 1, 2, 3]));
    if (r() < 0.5) p = K.setFx(p, 'video', id, { reverse: true });
    const len = T.videoDuration(p);
    const cut = 0.2 + r() * (len - 0.4);
    const q = T.splitAt(p, cut);
    // отметка далеко от краёв - разрез обязан получиться, и стык половин - под отметкой
    assert.notEqual(q, p, 'разрез не отказан');
    assert.equal(q.video.length, 2);
    assert.ok(Math.abs(T.layout(q)[0].end - cut) < 0.002, `стык ${T.layout(q)[0].end} != ${cut}`);
    for (let j = 0; j < 40; j++) {
      const t = (len * j) / 40;
      // разрез округляет место до 0,001 с исходника - кадр тот же с этой точностью
      assert.ok(Math.abs(T.frameAt(q, t).aT - T.frameAt(p, t).aT) < 0.002, `t=${t}`);
    }
  }
});

test('стабилизация: флаг да/нет; первым фильтром только у видео; с файлом движения - vidstab, без него или у клипа «назад» - deshake', () => {
  assert.equal(F.cleanFx({}, { stab: 'да' }).stab, true);
  assert.equal(F.cleanFx({ stab: true }, { stab: 0 }).stab, false);
  assert.equal(F.fx({}).stab, false);
  assert.deepEqual(F.geomFilters({ kind: 'video', stab: true, flipH: true }), ['deshake=rx=32:ry=32:edge=3', 'hflip']);
  assert.deepEqual(F.geomFilters({ kind: 'video', stab: true }, 'stab-1.trf'), ['vidstabtransform=input=stab-1.trf:smoothing=30:optzoom=1']);
  assert.deepEqual(F.geomFilters({ kind: 'video', stab: true, reverse: true }, 'stab-1.trf'), ['deshake=rx=32:ry=32:edge=3']);
  assert.deepEqual(F.geomFilters({ kind: 'image', stab: true }, 'x.trf'), []);
  assert.deepEqual(F.geomFilters({ kind: 'video' }, 'x.trf'), []);
  assert.equal(F.usesVidstab({ kind: 'video', stab: true }), true);
  assert.equal(F.usesVidstab({ kind: 'video', stab: true, reverse: true }), false);
});
