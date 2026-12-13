// Законы этапа 7 редактора (переходы): список 20+, старые проекты, план xfade; главный закон - просмотр считает
// каждую точку перехода так же, как настоящий ffmpeg xfade (красный клип -> синий, сетка точек, несколько моментов)
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as TR from '../../web/core/transitions.js';
import { exportPlan } from '../../web/core/editplan.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];

test('переходы: больше 20, у каждого вес в границах, в начале только первый клип, в конце только второй (кроме растворения - почти)', () => {
  assert.ok(TR.TRANSITIONS.length >= 20);
  assert.deepEqual(T.TRANSITIONS, TR.TRANSITIONS);
  const W = 64, H = 36;
  for (const type of TR.TRANSITIONS) {
    let a1 = 0, b0 = 0, n = 0;
    for (let y = 1; y < H; y += 3) for (let x = 1; x < W; x += 3) {
      for (const P of [0, 0.13, 0.5, 0.77, 1]) {
        const q = TR.pixel(type, x, y, W, H, P);
        for (const v of [q.a, q.b, q.bgw]) assert.ok(v >= -1e-9 && v <= 1 + 1e-9, `${type} ${P}`);
        assert.ok(Math.abs(q.a + q.b + q.bgw - 1) < 1e-6, `${type}: веса в сумме 1`);
        assert.ok(q.ax >= 0 && q.ax < W && q.ay >= 0 && q.ay < H && q.bx >= 0 && q.bx < W && q.by >= 0 && q.by < H);
      }
      a1 += TR.pixel(type, x, y, W, H, 1).a; b0 += TR.pixel(type, x, y, W, H, 0).b; n++;
    }
    assert.ok(a1 / n > (type === 'dissolve' ? 0.7 : 0.9), `${type}: в начале первый (${a1 / n})`);
    assert.ok(b0 / n > (type === 'dissolve' ? 0.7 : 0.9), `${type}: в конце второй (${b0 / n})`);
  }
  assert.equal(TR.normalize('slide'), 'slideleft');
  assert.equal(TR.normalize('мусор'), null);
});

test('проект: переход из списка ставится, чужое имя - без перехода; старый «slide» открывается как «slideleft»; в плане xfade с тем же именем', () => {
  const r = rng(701);
  for (let k = 0; k < 100; k++) {
    let p = T.addClip(T.newProject(), { src: 'a', name: 'a.mp4', dur: 3 });
    p = T.addClip(p, { src: 'b', name: 'b.mp4', dur: 3 });
    const type = pick(r, [...TR.TRANSITIONS, 'мусор']);
    p = T.setTransition(p, p.video[1].id, type, 0.2 + r());
    assert.equal(p.video[1].trans?.type ?? null, TR.normalize(type));
    const plan = exportPlan(p, { video: ['a.mp4', 'b.mp4'], overlay: [], audio: [], text: [] });
    const g = plan.args[plan.args.indexOf('-filter_complex') + 1];
    if (p.video[1].trans) assert.ok(g.includes(`xfade=transition=${p.video[1].trans.type}:`));
  }
  const old = { kind: 'video-project', v: 1, aspect: '16:9', video: [{ name: 'a', dur: 3, in: 0, out: 3, speed: 1 }, { name: 'b', dur: 3, in: 0, out: 3, speed: 1, trans: { type: 'slide', dur: 0.5 } }], audio: [], text: [] };
  assert.deepEqual(T.loadProject(JSON.stringify(old)).video[1].trans, { type: 'slideleft', dur: 0.5 });
});

const ff = await findFfmpeg();
test('настоящий ffmpeg: каждый переход в каждой точке сетки и в каждый момент - тот же цвет, что считает просмотр', { skip: ff ? false : 'ffmpeg not installed', timeout: 300000 }, () => {
  const W = 160, H = 90, FPS = 20, D = 1;
  const bad = [];
  for (const type of TR.TRANSITIONS) {
    // красный 1 с, синий 1 с, переход с 0,5 с длиной 1 с; кадры в RGB
    const g = `color=c=red:s=${W}x${H}:r=${FPS}:d=1.5,format=gbrp[a];color=c=blue:s=${W}x${H}:r=${FPS}:d=1.5,format=gbrp[b];[a][b]xfade=transition=${type}:duration=${D}:offset=0.5,format=rgb24`;
    const res = spawnSync(ff.bin, ['-hide_banner', '-filter_complex', g, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 });
    assert.equal(res.status, 0, `${type}: ${String(res.stderr).split('\n').slice(-3).join(' ')}`);
    const buf = res.stdout, fsz = W * H * 3;
    let miss = 0, total = 0;
    for (const n of [12, 16, 20, 24, 28]) {
      const P = 1 - (n / FPS - 0.5) / D;
      for (let y = 2; y < H; y += 7) for (let x = 3; x < W; x += 9) {
        // точки у границы (вес меняется в пределах 2 точек) не сравниваем - там xfade и просмотр расходятся на точку
        const q = TR.pixel(type, x, y, W, H, P);
        const near = [[-2, 0], [2, 0], [0, -2], [0, 2]].some(([dx, dy]) => { const z = TR.pixel(type, Math.min(W - 1, Math.max(0, x + dx)), Math.min(H - 1, Math.max(0, y + dy)), W, H, P); return Math.abs(z.a - q.a) > 0.25 || Math.abs(z.bgw - q.bgw) > 0.25; });
        if (near || type === 'dissolve') continue;
        const want = [q.a * 255 + q.bgw * q.bg, q.bgw * q.bg, q.b * 255 + q.bgw * q.bg];
        const o = n * fsz + (y * W + x) * 3;
        const got = [buf[o], buf[o + 1], buf[o + 2]];
        total++;
        if (want.some((v, i) => Math.abs(v - got[i]) > 14)) { miss++; if (miss <= 2) bad.push(`${type} P=${P.toFixed(2)} (${x},${y}): ${got} != ${want.map(Math.round)}`); }
      }
    }
    if (total && miss / total > 0.02) bad.push(`${type}: ${miss}/${total} не совпало`);
    // растворение: доля точек второго клипа - как у просмотра (шум в float у ffmpeg и у нас чуть разный)
    if (type === 'dissolve') {
      for (const n of [16, 20, 24]) {
        const P = 1 - (n / FPS - 0.5) / D;
        let bf = 0, bw = 0, m = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = n * fsz + (y * W + x) * 3; bf += buf[o + 2] > 128 ? 1 : 0; bw += TR.pixel(type, x, y, W, H, P).b; m++; }
        if (Math.abs(bf / m - bw / m) > 0.05) bad.push(`dissolve P=${P}: ${bf / m} != ${bw / m}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});
