// Законы этапа 6 редактора (текст): стиль в границах, старые подписи открываются как были, шаблоны, анимации
// (в начале не видно, в середине на месте, в конце не видно; длины вместе не дольше подписи), план ffmpeg
// (повтор PNG, fade, сдвиг, размер) и проверка настоящим ffmpeg
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as TX from '../../web/core/text.js';
import { evalPwl } from '../../web/core/keys.js';
import { exportPlan } from '../../web/core/editplan.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} != ${b}`);
function caption(r) {
  let p = T.addText(T.newProject(), { text: 'Привет\nмир', start: r() * 3, end: 0 });
  const x = p.text[0];
  p = T.updateText(p, x.id, { end: x.start + 0.3 + r() * 5 });
  const anim = {};
  if (r() < 0.8) anim.in = { type: pick(r, TX.ANIM_IN), d: 0.1 + r() * 2 };
  if (r() < 0.8) anim.out = { type: pick(r, TX.ANIM_OUT), d: 0.1 + r() * 2 };
  p = T.updateText(p, x.id, { anim, x: r(), ...(r() < 0.5 ? { y: r() } : {}), size: 12 + Math.floor(r() * 150), pos: pick(r, T.TEXT_POS) });
  return p;
}

test('стиль подписи: всё в границах при любом мусоре; старая подпись (до 12.12) - как была: жирный, по центру, чёрная обводка', () => {
  const r = rng(601);
  for (let k = 0; k < 400; k++) {
    const junk = () => pick(r, [r() * 500 - 200, 'x', null, undefined, -1, 1e9]);
    const s = TX.cleanStyle({}, { bold: junk(), italic: junk(), align: pick(r, [...TX.ALIGNS, 'мусор']), x: junk(), y: junk(),
      outline: pick(r, [null, { color: '#AABBCC', w: junk() }, { color: 'красный' }]), shadow: pick(r, [null, { color: '#00ff00', blur: junk(), dx: junk(), dy: junk() }, { color: 5 }]),
      bg: pick(r, [null, { color: '#000000', alpha: junk(), pad: junk(), radius: junk() }]), anim: { in: pick(r, [null, { type: pick(r, [...TX.ANIM_IN, 'бум']), d: junk() }]), out: pick(r, [null, { type: pick(r, TX.ANIM_OUT), d: junk() }]) } });
    assert.ok(TX.ALIGNS.includes(s.align));
    assert.ok(s.x >= 0 && s.x <= 1);
    if ('y' in s) assert.ok(s.y >= 0 && s.y <= 1);
    if (s.outline) assert.ok(/^#[0-9a-f]{6}$/.test(s.outline.color) && s.outline.w >= 0 && s.outline.w <= 40);
    if (s.shadow) assert.ok(s.shadow.blur >= 0 && s.shadow.blur <= 60 && Math.abs(s.shadow.dx) <= 40 && Math.abs(s.shadow.dy) <= 40);
    if (s.bg) assert.ok(s.bg.alpha >= 0 && s.bg.alpha <= 100 && s.bg.pad >= 0 && s.bg.pad <= 120 && s.bg.radius >= 0 && s.bg.radius <= 80);
    for (const a of [s.anim.in, s.anim.out]) if (a) assert.ok(TX.ANIM_IN.includes(a.type) && a.d >= 0.1 && a.d <= 5);
  }
  const old = { id: 1, text: 'a', start: 0, end: 2, size: 48, color: '#ffffff', pos: 'bottom', font: 'sans' };
  assert.deepEqual(TX.style(old), TX.TEXT_STYLE);
  const v1 = { kind: 'video-project', v: 1, aspect: '16:9', video: [], audio: [], text: [old] };
  const lp = T.loadProject(JSON.stringify(v1));
  assert.deepEqual(TX.style(lp.text[0]), TX.TEXT_STYLE, 'проект v1 - подпись как была');
});

test('шаблоны: каждый даёт годный стиль, текст и время остаются; место-заготовка снимает своё место', () => {
  const r = rng(602);
  for (const id of Object.keys(TX.TEMPLATES)) {
    let p = T.addText(T.newProject(), { text: 'шаблон', start: 1, end: 4 });
    const x0 = p.text[0];
    p = T.applyTemplate(p, x0.id, id);
    const x = p.text[0];
    assert.equal(x.text, 'шаблон'); assert.equal(x.start, 1); assert.equal(x.end, 4);
    const tpl = TX.TEMPLATES[id];
    assert.equal(x.font, tpl.font); assert.equal(x.size, tpl.size); assert.equal(x.color, tpl.color);
    for (const k of ['bold', 'italic', 'outline', 'shadow', 'bg']) assert.deepEqual(x[k], tpl[k] === undefined ? TX.TEXT_STYLE[k] : tpl[k], `${id}.${k}`);
    assert.ok(T.FONTS.includes(x.font));
  }
  assert.ok(Object.keys(TX.TEMPLATES).length >= 8);
  let p = T.addText(T.newProject(), { text: 'a' });
  p = T.updateText(p, p.text[0].id, { y: 0.3 + r() * 0.4 });
  assert.ok('y' in p.text[0]);
  p = T.updateText(p, p.text[0].id, { pos: 'top' });
  assert.ok(!('y' in p.text[0]), 'заготовка «Сверху» - место по заготовке');
  assert.equal(T.applyTemplate(p, p.text[0].id, 'мусор'), p);
});

test('анимация: в начале и в конце не видно, после появления и до исчезновения - на месте; появление + исчезновение не дольше подписи; прозрачность растёт при появлении', () => {
  const r = rng(603);
  for (let k = 0; k < 400; k++) {
    const p = caption(r);
    const x = p.text[0];
    const s = TX.style(x);
    const { din, dout } = TX.animSpans(x);
    assert.ok(din + dout <= x.end - x.start + 1e-9);
    if (s.anim.in) assert.equal(TX.animAt(x, x.start).alpha, 0, 'в начале не видно');
    if (s.anim.out) near(TX.animAt(x, x.end).alpha, 0, 1e-9, 'в конце не видно');
    // середина между появлением и исчезновением - всё на месте
    if (din + dout < x.end - x.start - 1e-6) {
      const t = x.start + din + (x.end - x.start - din - dout) * r();
      assert.deepEqual(TX.animAt(x, t), { alpha: 1, dx: 0, dy: 0, scale: 1 });
    }
    let prev = -1;
    for (let j = 0; j <= 20; j++) {
      const a = TX.animAt(x, x.start + (din * j) / 20);
      assert.ok(a.alpha >= 0 && a.alpha <= 1 && a.scale > 0);
      if (s.anim.in && (!s.anim.out || x.start + (din * j) / 20 < x.end - dout)) { assert.ok(a.alpha >= prev - 1e-9, 'растёт'); prev = a.alpha; }
    }
  }
  // направления: «Вверх» при появлении - снизу (dy > 0), при исчезновении - уходит вверх (dy < 0)
  let p = T.addText(T.newProject(), { text: 'a', start: 0, end: 4 });
  p = T.updateText(p, p.text[0].id, { anim: { in: { type: 'slideUp', d: 1 }, out: { type: 'slideUp', d: 1 } } });
  assert.ok(TX.animAt(p.text[0], 0.2).dy > 0 && TX.animAt(p.text[0], 3.8).dy < 0);
  p = T.updateText(p, p.text[0].id, { anim: { in: { type: 'pop', d: 1 }, out: { type: 'zoom', d: 1 } } });
  assert.ok(TX.animAt(p.text[0], 0.2).scale < 1 && TX.animAt(p.text[0], 3.8).scale > 1);
});

const filesOf = (p) => ({ video: p.video.map((c, i) => `v${i}.mp4`), overlay: [], audio: p.audio.map((a, i) => `a${i}.wav`), text: p.text.map((x, i) => `t${i}.png`) });
const segments = (g) => { const out = []; let q = false, cur = ''; for (const ch of g) { if (ch === "'") q = !q; if (ch === ';' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };

test('план: подпись с анимацией - PNG повтором, fade с теми же временами, сдвиг выражением, размер - perspective; без анимации - как раньше; ломаная сдвига = animAt', () => {
  const r = rng(604);
  for (let k = 0; k < 200; k++) {
    let p = caption(r);
    p = T.addClip(p, { src: 'v', name: 'v.mp4', dur: 2 + r() * 4 });
    if (r() < 0.4) p = T.addText(p, { text: 'без анимации', start: 0, end: 1 });
    const plan = exportPlan(p, filesOf(p));
    const g = plan.args[plan.args.indexOf('-filter_complex') + 1];
    const segs = segments(g);
    assert.equal(plan.inputs, p.video.length + p.text.length);
    p.text.forEach((x, i) => {
      const anim = TX.isAnimated(x);
      const inIdx = plan.args.indexOf(`t${i}.png`);
      assert.equal(plan.args[inIdx - 7] === '-loop', anim, `подпись ${i}: повтор PNG`);
      const ov = segs.find((s) => s.endsWith(`[vt${i}]`));
      assert.match(ov, new RegExp(`enable='between\\(t,${Math.round(x.start * 1000) / 1000},${Math.round(x.end * 1000) / 1000}\\)'`));
      const tx = segs.find((s) => s.endsWith(`[tx${i}]`)) || '';
      assert.equal(Boolean(tx), anim);
      if (!anim) { assert.ok(/overlay=0:0:/.test(ov)); return; }
      const { din, dout } = TX.animSpans(x);
      assert.equal(/fade=t=in:st=/.test(tx), din > 0);
      assert.equal(/fade=t=out:st=/.test(tx), dout > 0);
      if (din > 0) assert.ok(tx.includes(`fade=t=in:st=${Math.round(x.start * 1000) / 1000}:d=${Math.round(din * 1000) / 1000}:alpha=1`));
      assert.equal(/perspective=/.test(tx), TX.needsScale(x), 'размер');
      assert.equal(/overlay=x='/.test(ov), TX.needsSlide(x), 'сдвиг');
    });
    // ломаная сдвига и размера повторяет animAt (плавные куски - 12 отрезков)
    const x = p.text[0];
    for (const prop of ['dx', 'dy', 'scale']) {
      const pts = TX.animCurve(x, prop);
      for (let j = 0; j <= 40; j++) { const t = x.start + ((x.end - x.start) * j) / 40; near(evalPwl(pts, t), TX.animAt(x, t)[prop], 0.004, `${prop} в ${t}`); }
    }
  }
});

const ff = await findFfmpeg();
test('настоящий ffmpeg: подпись «Влево» при появлении и «Затухание» при исчезновении - в начале справа и бледная, в середине на месте, в конце бледная', { skip: ff ? false : 'ffmpeg not installed', timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-tx-'));
  try {
    // «подпись» - белый прямоугольник 256x96 в центре прозрачного кадра 1280x720
    assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-filter_complex', 'color=c=black@0:s=1280x720,format=rgba[b];color=c=white:s=256x96,format=rgba[w];[b][w]overlay=512:312:format=auto,format=rgba', '-frames:v', '1', path.join(dir, 't0.png')]).status, 0);
    let p = T.newProject('16:9');
    p = T.addText(p, { text: 'x', start: 0.5, end: 3.5 });
    p = T.updateText(p, p.text[0].id, { pos: 'center', anim: { in: { type: 'slideLeft', d: 1 }, out: { type: 'pop', d: 1 } } });
    const plan = exportPlan(p, { video: [], overlay: [], audio: [], text: ['t0.png'] }, { output: 'out.mp4' });
    const res = spawnSync(ff.bin, plan.args, { cwd: dir, encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr.split('\n').slice(-12).join('\n'));
    const W = 128, H = 72;
    const frame = (t) => spawnSync(ff.bin, ['-hide_banner', '-ss', String(t), '-i', path.join(dir, 'out.mp4'), '-frames:v', '1', '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 }).stdout;
    const stats = (g) => { let s = 0, sx = 0, mx = 0, n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g[y * W + x]; if (v > 20) { s += v; sx += v * (x + 0.5); n++; } mx = Math.max(mx, v); } return { cx: s ? sx / s / W : 0, max: mx, n }; };
    const x = p.text[0];
    for (const t of [0.9, 2, 3.2]) {
      const tt = Math.round(t * 30) / 30;
      const a = TX.animAt(x, tt);
      const st = stats(frame(t));
      near(st.max / 255, a.alpha, 0.12, `яркость в ${t}`);
      if (a.alpha > 0.2) near(st.cx, 0.5 + a.dx, 0.03, `место в ${t}`);
      // размер «Выскок» при исчезновении: площадь (в точках) ~ scale^2
      if (t === 3.2) near(st.n / stats(frame(2)).n, a.scale * a.scale, 0.15, 'размер при исчезновении');
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
