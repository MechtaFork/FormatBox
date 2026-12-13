// Законы этапа 9 редактора (холст): виды кадра и свой размер (чётный, 256..4096), фон (чистка, правка, файл проекта,
// картинка фона - как пропавший файл); план без фона - прежний граф; настоящий ffmpeg - вертикальная картинка в
// 16:9: по бокам цвет фона / размытый клип / картинка фона, в середине сам клип; 4:5 и свой размер - размер видео
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as CV from '../../web/core/canvas.js';
import { exportPlan } from '../../web/core/editplan.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

test('кадр: 5 видов и свой размер - чётный, 256..4096; фон - только известные виды, цвет #rrggbb, размытие 1..100, картинка с именем', () => {
  for (const a of ['16:9', '9:16', '1:1', '4:5', '21:9']) {
    const p = T.setAspect(T.newProject(), a);
    const [w, h] = CV.frameSize(p);
    const [x, y] = a.split(':').map(Number);
    assert.ok(Math.abs(w / h - x / y) < 0.01, a);
    assert.ok(w % 2 === 0 && h % 2 === 0);
  }
  const r = rng(901);
  for (let k = 0; k < 300; k++) {
    const p = T.setAspect(T.newProject(), 'custom', [r() * 6000 - 500, r() * 6000]);
    const [w, h] = CV.frameSize(p);
    assert.ok(w >= 256 && w <= 4096 && h >= 256 && h <= 4096 && w % 2 === 0 && h % 2 === 0, `${w}x${h}`);
  }
  assert.deepEqual(CV.frameSize(T.setAspect(T.newProject(), 'custom', [1001, 333])), [1002, 334]);
  assert.equal(T.setAspect(T.newProject(), '3:2').aspect, '16:9');
  assert.equal(T.setAspect(T.setAspect(T.newProject(), 'custom', [800, 600]), '1:1').size, undefined);
  assert.equal(CV.cleanBg({ kind: 'black' }), null);
  assert.equal(CV.cleanBg({ kind: 'мусор' }), null);
  assert.deepEqual(CV.cleanBg({ kind: 'color', color: 'red' }), { kind: 'color', color: CV.BG_COLOR });
  assert.deepEqual(CV.cleanBg({ kind: 'blur', blur: 500 }), { kind: 'blur', blur: 100 });
  assert.equal(CV.cleanBg({ kind: 'image' }), null);
  assert.equal(CV.setBg(CV.setBg(T.newProject(), { kind: 'blur', blur: 30 }), null).bg, undefined);
});

test('файл проекта: свой размер и фон открываются те же; картинка фона - пропавший файл, пока её не выбрали снова', () => {
  let p = T.addClip(T.setAspect(T.newProject(), 'custom', [1440, 1800]), { src: 'a', name: 'a.mp4', dur: 3 });
  p = CV.setBg(p, { kind: 'image', name: 'back.png', src: 'm7' });
  const q = T.loadProject(T.saveProject(p));
  assert.equal(q.aspect, 'custom');
  assert.deepEqual(CV.frameSize(q), [1440, 1800]);
  assert.deepEqual(q.bg, { kind: 'image', name: 'back.png', src: null });
  assert.ok(!T.saveProject(p).includes('"m7"'));
  assert.deepEqual(T.missingSources(q), ['a.mp4', 'back.png']);
  assert.equal(T.attachSource(q, 'back.png', 'm9').bg.src, 'm9');
  const c = T.loadProject(T.saveProject(CV.setBg(p, { kind: 'color', color: '#ff4d6d' })));
  assert.deepEqual(c.bg, { kind: 'color', color: '#ff4d6d' });
});

test('план: без фона граф тот же, что был (вписать с чёрными полями); с фоном - фон длиной клипа под клипом; картинка - свой вход', () => {
  let p = T.addClip(T.newProject(), { src: 'a', name: 'a.png', kind: 'image' });
  p = T.addClip(p, { src: 'b', name: 'b.mp4', dur: 2 });
  const files = { video: ['a.png', 'b.mp4'], overlay: [], audio: [], text: [], bg: 'bg.png' };
  const g = (q) => { const a = exportPlan(q, files).args; return { args: a, graph: a[a.indexOf('-filter_complex') + 1] }; };
  const g0 = g(p);
  assert.ok(g0.graph.includes('pad=1280:720') && !g0.graph.includes('[bg0]'));
  const gc = g(CV.setBg(p, { kind: 'color', color: '#112233' }));
  assert.ok(gc.graph.includes('color=c=0x112233:s=1280x720') && gc.graph.includes('[bg0][vf0]overlay=x=(W-w)/2:y=(H-h)/2') && !gc.graph.includes('pad=1280:720'));
  const gb = g(CV.setBg(p, { kind: 'blur', blur: 40 }));
  assert.ok(gb.graph.includes(`gblur=sigma=${Math.round(CV.bgSigma(40, 720) * 1000) / 1000}`) && gb.graph.includes('[bs1]'));
  const gi = g(CV.setBg(p, { kind: 'image', name: 'x.png', src: 'm' }));
  assert.equal(gi.args.filter((x) => x === 'bg.png').length, 2);
  const g45 = g(T.setAspect(p, '4:5'));
  assert.ok(g45.graph.includes('pad=1080:1350'));
});

const ff = await findFfmpeg();
test('настоящий ffmpeg: вертикальная картинка в 16:9 - по бокам фон (цвет, размытый клип, картинка), в середине клип; 4:5 и свой размер - тот же размер видео', { skip: ff ? false : 'ffmpeg not installed', timeout: 240000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-cv-'));
  try {
    const mk = (name, src) => assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', src, '-frames:v', '1', path.join(dir, name)]).status, 0);
    mk('v.png', 'color=c=0x20c040:s=360x640');
    mk('bg.png', 'color=c=0x2040e0:s=640x360');
    const read = (w, h) => spawnSync(ff.bin, ['-hide_banner', '-i', path.join(dir, 'out.mp4'), '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 }).stdout;
    const run = (p) => {
      const plan = exportPlan(p, { video: ['v.png'], overlay: [], audio: [], text: [], bg: 'bg.png' }, { output: 'out.mp4', crf: 4 });
      const res = spawnSync(ff.bin, plan.args, { cwd: dir, encoding: 'utf8' });
      assert.equal(res.status, 0, res.stderr.split('\n').slice(-8).join('\n'));
    };
    let p = T.addClip(T.newProject(), { src: 'v', name: 'v.png', kind: 'image' });
    p = T.trimClip(p, p.video[0].id, 0, 1);
    const near = (a, b, tol = 14) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
    const px = (buf, W, x, y) => [...buf.subarray((y * W + x) * 3, (y * W + x) * 3 + 3)];
    for (const [bg, side] of [[{ kind: 'color', color: '#e03050' }, [0xe0, 0x30, 0x50]], [{ kind: 'blur', blur: 60 }, [0x20, 0xc0, 0x40]], [{ kind: 'image', name: 'bg.png', src: 'm' }, [0x20, 0x40, 0xe0]], [null, [0, 0, 0]]]) {
      run(CV.setBg(p, bg));
      const out = read();
      assert.equal(out.length, 1280 * 720 * 3);
      assert.ok(near(px(out, 1280, 100, 360), side), `${JSON.stringify(bg)}: бок ${px(out, 1280, 100, 360)}`);
      assert.ok(near(px(out, 1280, 640, 360), [0x20, 0xc0, 0x40]), `${JSON.stringify(bg)}: середина ${px(out, 1280, 640, 360)}`);
    }
    // размытый фон - клип «покрывает» кадр (обрезка сверху и снизу), а не растянут: у картинки красная верхняя
    // четверть - сбоку вверху кадра уже синее (при растяжке там был бы красный)
    mk('v2.png', 'color=c=0x2040e0:s=360x640,drawbox=x=0:y=0:w=360:h=160:color=0xe02020:t=fill');
    let p2 = T.addClip(T.newProject(), { src: 'v', name: 'v2.png', kind: 'image' });
    p2 = T.trimClip(p2, p2.video[0].id, 0, 1);
    const plan2 = exportPlan(CV.setBg(p2, { kind: 'blur', blur: 60 }), { video: ['v2.png'], overlay: [], audio: [], text: [] }, { output: 'out.mp4', crf: 4 });
    assert.equal(spawnSync(ff.bin, plan2.args, { cwd: dir }).status, 0);
    const o2 = read();
    const top = px(o2, 1280, 100, 60);
    assert.ok(top[2] > top[0] + 60, `сбоку вверху ${top} - не синий: фон растянут, а не покрывает кадр`);
    for (const [q, w, h] of [[T.setAspect(p, '4:5'), 1080, 1350], [T.setAspect(p, 'custom', [900, 500]), 900, 500]]) {
      run(q);
      const res = spawnSync(ff.bin, ['-hide_banner', '-i', path.join(dir, 'out.mp4')], { encoding: 'utf8' });
      assert.ok(res.stderr.includes(`${w}x${h}`), `${w}x${h}`);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
