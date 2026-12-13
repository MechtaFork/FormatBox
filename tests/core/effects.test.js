// Законы этапа 7б редактора (эффекты клипа): чистка, правка, открытие проекта, план; главное - настоящий ffmpeg даёт
// те же числа, что рисует просмотр: размытие и свечение (сигма), виньетка (cos^4), пиксели (клетки), тряска (сдвиг),
// сдвиг каналов VHS, сила зерна
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as K from '../../web/core/tracks.js';
import * as FX from '../../web/core/effects.js';
import { exportPlan } from '../../web/core/editplan.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

test('чистка и правка: только известные эффекты, сила - целое 1..100, 0 - снят; замок дорожки - ничего; проект открывается с эффектами', () => {
  const r = rng(707);
  for (let k = 0; k < 300; k++) {
    const raw = {};
    for (const id of [...FX.EFFECTS, 'мусор', '__proto__']) if (r() < 0.5) raw[id] = [r() * 300 - 100, 'x', null, 50.6][Math.floor(r() * 4)];
    const e = FX.cleanEffects(raw);
    for (const [id, v] of Object.entries(e)) { assert.ok(FX.EFFECTS.includes(id)); assert.ok(Number.isInteger(v) && v >= 1 && v <= 100); }
  }
  let p = T.addClip(T.newProject(), { src: 'a', name: 'a.mp4', dur: 3 });
  const id = p.video[0].id;
  p = FX.setEffect(p, id, 'blur', 40.4);
  p = FX.setEffect(p, id, 'shake', 400);
  assert.deepEqual(p.video[0].effects, { blur: 40, shake: 100 });
  assert.equal(FX.setEffect(p, id, 'мусор', 5), p);
  p = FX.setEffect(FX.setEffect(p, id, 'blur', 0), id, 'shake', -3);
  assert.equal(p.video[0].effects, undefined);
  const p2 = K.withTracks(FX.setEffect(p, id, 'grain', 30));
  const locked = K.setTrack(p2, p2.tracks[0].id, { locked: true });
  assert.equal(FX.setEffect(locked, id, 'grain', 80), locked);
  const file = JSON.parse(T.saveProject(locked));
  file.video[0].effects = { grain: 30, vhs: 'x', zz: 4 };
  const saved = JSON.stringify(file);
  assert.deepEqual(T.loadProject(saved).video[0].effects, { grain: 30 });
});

test('план: у клипа с эффектами цепочка эффектов идёт после места в кадре и кончается его меткой; без эффектов - ни одного фильтра эффектов', () => {
  const r = rng(708);
  for (let n = 0; n < 60; n++) {
    let p = T.addClip(T.newProject(), { src: 'a', name: 'a.mp4', dur: 3 });
    p = T.addClip(p, { src: 'b', name: 'b.mp4', dur: 2 });
    const on = {};
    for (const id of FX.EFFECTS) if (r() < 0.4) { on[id] = 1 + Math.floor(r() * 100); p = FX.setEffect(p, p.video[1].id, id, on[id]); }
    const g = exportPlan(p, { video: ['a.mp4', 'b.mp4'], overlay: [], audio: [], text: [] }).args;
    const graph = g[g.indexOf('-filter_complex') + 1];
    const has = { blur: /\[(vp\d+|x\d+e\d+)\]gblur=sigma=/, glow: 'blend=all_mode=screen', grain: 'allf=t+u', vignette: 'vignette=angle=', pixelate: 'flags=neighbor', vhs: 'rgbashift=', shake: 'sin(t*31)' };
    for (const id of FX.EFFECTS) assert.equal(typeof has[id] === 'string' ? graph.includes(has[id]) : has[id].test(graph), Boolean(on[id]), `${id}: ${graph}`);
    if (Object.keys(on).length) { assert.ok(graph.includes('[vp1]')); assert.ok(/\[v1\]/.test(graph)); assert.ok(!graph.includes('[vp0]')); }
  }
});

const ff = await findFfmpeg();
const W = 320, H = 180;
// граф на одном кадре W x H (lavfi), кадры наружу в RGB
function run(src, segs, frames = 1, rate = 25) {
  const g = `${src},format=yuv420p[a];${segs.join(';')};[b]format=rgb24[o]`;
  const res = spawnSync(ff.bin, ['-hide_banner', '-filter_complex', g, '-map', '[o]', '-frames:v', String(frames), '-r', String(rate), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 });
  assert.equal(res.status, 0, String(res.stderr).split('\n').slice(-4).join(' '));
  return res.stdout;
}
const px = (buf, x, y, f = 0) => { const o = f * W * H * 3 + (y * W + x) * 3; return [buf[o], buf[o + 1], buf[o + 2]]; };
const seg = (effects) => FX.effectSegs({ effects }, 'a', 'b', 'x', W, H);
// белая полоса x 140..180 на чёрном (во всю высоту)
const BAR = `color=c=black:s=${W}x${H}:r=25:d=2,drawbox=x=140:y=0:w=40:h=${H}:color=white:t=fill`;
// доля гауссова хвоста дальше z сигм (erf - приближение Абрамовица-Стиган, точность 1e-7)
function tail(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 - e) / 2 : (1 + e) / 2;
}

test('настоящий ffmpeg: размытие и свечение - сигма та же, что у просмотра (на расстоянии сигмы от края - хвост гаусса)', { skip: ff ? false : 'ffmpeg not installed' }, () => {
  // край полосы - между точками 179 и 180; центр точки x от края на x - 179,5
  const at = (s, x) => 255 * tail((x - 179.5) / s);
  for (const k of [60, 100]) {
    const s = FX.blurSigma(k, H);
    const b = run(BAR, seg({ blur: k }));
    for (const x of [180, Math.round(180 + s), Math.round(179 - s)]) assert.ok(Math.abs(px(b, x, 90)[1] - at(s, x)) < 16, `blur ${k} x=${x}: ${px(b, x, 90)[1]} != ${Math.round(at(s, x))}`);
  }
  // сила 20: копия размыта как при 30 (нижний порог), смешана на 20 %
  assert.equal(FX.glowK(20), 30);
  const k = 20, s = FX.blurSigma(FX.glowK(k), H);
  const g = run(BAR, seg({ glow: k }));
  const x = Math.round(180 + s), v = px(g, x, 90)[1];
  assert.ok(Math.abs(v - at(s, x) * (k / 100)) < 14, `glow: ${v} != ${Math.round(at(s, x) * k / 100)}`);
  assert.ok(px(g, 160, 90)[1] > 245);
  assert.ok(px(g, 5, 90)[1] < 8);
  // у самого края полосы (сигма на 180 px - всего 1,5 px, дальше хвост тонет в допуске): копия смешана на 20 %, не целиком
  const e0 = px(g, 180, 90)[1];
  assert.ok(Math.abs(e0 - at(s, 180) * (k / 100)) < 10, `glow edge: ${e0} != ${Math.round(at(s, 180) * k / 100)}`);
});

test('настоящий ffmpeg: виньетка - яркость точки = cos^4 расстояния, как градиент просмотра', { skip: ff ? false : 'ffmpeg not installed' }, () => {
  for (const k of [20, 80]) {
    const b = run(`color=c=0xC8C8C8:s=${W}x${H}:r=25:d=1`, seg({ vignette: k }));
    const c0 = px(b, W / 2, H / 2)[1];
    for (const [x, y] of [[20, 15], [80, 40], [300, 170], [160, 10], [10, 90]]) {
      const d = Math.hypot(x - W / 2, y - H / 2) / Math.hypot(W / 2, H / 2);
      const want = c0 * FX.vignetteFactor(k, d);
      assert.ok(Math.abs(px(b, x, y)[1] - want) < 8, `k=${k} (${x},${y}): ${px(b, x, y)[1]} != ${Math.round(want)}`);
    }
  }
});

test('числа эффектов, которые обещает справка и рисует просмотр: клетка пикселей, сила зерна', () => {
  assert.equal(FX.pixelCell(100, 720), 32);
  assert.equal(FX.pixelCell(50, 180), 6);
  assert.equal(FX.grainAmp(100), 40);
  assert.equal(FX.grainAmp(60), 24);
});

test('настоящий ffmpeg: пиксели - клеток в строке столько же, сколько в просмотре; тряска сдвигает кадр так, как считает просмотр', { skip: ff ? false : 'ffmpeg not installed' }, () => {
  const k = 50, n = FX.pixelCell(k, H), cells = Math.round(W / n);
  const b = run(`nullsrc=s=${W}x${H}:r=25:d=1,geq=lum='random(1)*255':cb=128:cr=128`, seg({ pixelate: k }));
  let runs = 1;
  for (let x = 1; x < W; x++) if (Math.abs(px(b, x, 90)[1] - px(b, x - 1, 90)[1]) > 6) runs++;
  assert.ok(runs <= cells + 1 && runs >= cells * 0.75, `клеток ${runs}, ждали ${cells}`);
  // тряска: белый квадрат в центре; его центр в кадре f - там, где его рисует просмотр
  const sq = `color=c=black:s=${W}x${H}:r=25:d=2,drawbox=x=150:y=80:w=20:h=20:color=white:t=fill`;
  const sk = 100;
  const sh = run(sq, seg({ shake: sk }), 30);
  for (const f of [0, 3, 7, 12, 20, 29]) {
    let sx = 0, sy = 0, m = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = px(sh, x, y, f)[1]; if (v > 128) { sx += x; sy += y; m++; } }
    const s = FX.shakeAt(sk, f / 25);
    const wx = W / 2 - 0.5 + s.dx * W, wy = H / 2 - 0.5 + s.dy * H;
    assert.ok(Math.abs(sx / m - wx) < 1.6 && Math.abs(sy / m - wy) < 1.6, `кадр ${f}: (${(sx / m).toFixed(1)}, ${(sy / m).toFixed(1)}) != (${wx.toFixed(1)}, ${wy.toFixed(1)})`);
  }
});

test('настоящий ffmpeg: VHS сдвигает красный влево, синий вправо на столько же, сколько просмотр; зерно той же силы', { skip: ff ? false : 'ffmpeg not installed' }, () => {
  const k = 100, d = FX.vhsShift(k, H);
  assert.ok(d >= 2);
  const b = run(BAR, seg({ vhs: k }));
  // справа от полосы: синий тянется на d, красного нет; слева - наоборот
  const R = px(b, 180 + Math.floor(d / 2), 90), L = px(b, 139 - Math.floor(d / 2), 90);
  assert.ok(R[2] - R[0] > 80, `справа ${R}`);
  assert.ok(L[0] - L[2] > 80, `слева ${L}`);
  // зерно: разброс серого кадра у ffmpeg и у addNoise просмотра
  const kg = 60;
  const gb = run(`color=c=0x808080:s=${W}x${H}:r=25:d=1`, seg({ grain: kg }));
  const sd = (get, N) => { let s = 0, s2 = 0; for (let i = 0; i < N; i++) { const v = get(i); s += v; s2 += v * v; } return Math.sqrt(s2 / N - (s / N) ** 2); };
  const real = sd((i) => gb[i], W * H * 3);
  const d2 = new Float32Array(W * H * 4).fill(128);
  FX.addNoise(d2, FX.grainAmp(kg), rng(709));
  const model = sd((i) => d2[Math.floor(i / 3) * 4 + (i % 3)], W * H * 3);
  assert.ok(real / model > 0.7 && real / model < 1.4, `разброс ffmpeg ${real.toFixed(1)}, просмотр ${model.toFixed(1)}`);
});
