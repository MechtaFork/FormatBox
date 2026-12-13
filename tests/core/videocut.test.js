// «Фон в видео» (ПК, п. 12): размер копии, кадр с маской сети, настоящий ffmpeg + u2netp - фон прозрачный, предмет нет,
// длина куска, кэш, остановка без мусора. Сеть - из кэша моделей (FORMATBOX_AI_CACHE), без неё настоящие законы пропускаются.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { cutSize, cutFrame, cutoutVideo, cutName, CUT_LONG } from '../../electron/backend/videocut.js';
import { findFfmpeg, probe } from '../../electron/backend/ffmpeg.js';
import { U2_SIZE } from '../../web/core/aiphoto.js';

const cache = process.env.FORMATBOX_AI_CACHE || 'D:/DevCache/formatbox-ai/dl';
const model = path.join(cache, 'u2netp.onnx');
const ff = await findFfmpeg();

test('размер копии: длинная сторона не больше 1280, обе чётные, пропорция сохранена (±1 точка), маленькое не растёт', () => {
  for (const [w, h] of [[1920, 1080], [1080, 1920], [3840, 2160], [641, 359], [320, 240], [5, 3]]) {
    const [a, b] = cutSize(w, h);
    assert.ok(a % 2 === 0 && b % 2 === 0 && Math.max(a, b) <= Math.max(CUT_LONG, 6), `${w}x${h} -> ${a}x${b}`);
    assert.ok(a <= Math.max(w, 2) + 1 && b <= Math.max(h, 2) + 1);
    if (Math.min(w, h) > 100) assert.ok(Math.abs(a / b - w / h) < 0.01);
  }
  assert.deepEqual(cutSize(1920, 1080), [1280, 720]);
  assert.notEqual(cutName('a.mp4', { size: 1, mtimeMs: 1 }, 0, 2, 'u2netp.onnx'), cutName('a.mp4', { size: 1, mtimeMs: 1 }, 0.5, 2, 'u2netp.onnx'));
});

test('кадр: прозрачность = маска сети (растянутая min-max), цвет не трогается', async () => {
  const w = 8, h = 4, px = new Uint8ClampedArray(w * h * 4).fill(100);
  const pred = new Float32Array(U2_SIZE * U2_SIZE);
  for (let y = 0; y < U2_SIZE; y++) for (let x = U2_SIZE / 2; x < U2_SIZE; x++) pred[y * U2_SIZE + x] = 0.9;   // правая половина - предмет
  await cutFrame(px, w, h, async (input) => { assert.equal(input.length, 3 * U2_SIZE * U2_SIZE); return pred; });
  assert.equal(px[(1 * w + 0) * 4 + 3], 0);
  assert.equal(px[(1 * w + 7) * 4 + 3], 255);
  assert.equal(px[(1 * w + 7) * 4], 100);
});

const haveAll = ff && fs.existsSync(model);
test('настоящий ffmpeg + u2netp: кусок клипа - WebM с прозрачностью, фон прозрачный, предмет плотный, длина куска; второй раз - из кэша; стоп - без мусора', { skip: haveAll ? false : 'ffmpeg or u2netp not found', timeout: 300000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-vcut-'));
  try {
    const src = path.join(dir, 'disc.mp4');
    // красный круг на светлом фоне, 3 с, 25 кадров/с, со звуком
    const mk = spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'color=c=0xf0f0f5:s=320x240:r=25:d=3', '-f', 'lavfi', '-i', 'sine=f=440:d=3',
      '-vf', "geq=r='if(lt(hypot(X-160,Y-120),60),200,240)':g='if(lt(hypot(X-160,Y-120),60),40,240)':b='if(lt(hypot(X-160,Y-120),60),40,245)',format=yuv420p", '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', src], { encoding: 'utf8' });
    assert.equal(mk.status, 0, mk.stderr.slice(-300));
    const ps = [];
    const r = await cutoutVideo(ff.bin, src, path.join(dir, 'cache'), { modelFile: model, from: 0.5, to: 2.5, progress: (v) => ps.push(v) });
    assert.equal(r.cached, false);
    assert.ok(r.path.endsWith('.webm') && fs.existsSync(r.path));
    for (let i = 1; i < ps.length; i++) assert.ok(ps[i] >= ps[i - 1]);
    assert.equal(ps.at(-1), 1);
    const info = await probe(ff.bin, r.path);
    assert.ok(Math.abs(info.duration - 2) < 0.15, `длина ${info.duration}`);
    assert.ok(info.hasAudio, 'звук куска на месте');
    // прозрачность: декодер libvpx-vp9 отдаёт альфу; кадр в середине
    const raw = spawnSync(ff.bin, ['-hide_banner', '-loglevel', 'error', '-c:v', 'libvpx-vp9', '-i', r.path, '-vf', 'select=eq(n\\,25)', '-frames:v', '1', '-pix_fmt', 'rgba', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 }).stdout;
    assert.equal(raw.length, 320 * 240 * 4);
    const a = (x, y) => raw[(y * 320 + x) * 4 + 3];
    assert.ok(a(160, 120) > 230 && a(140, 110) > 230, `предмет ${a(160, 120)}`);
    assert.ok(a(10, 10) < 25 && a(310, 230) < 25 && a(10, 230) < 25, `фон ${a(10, 10)} ${a(310, 230)}`);
    assert.ok(raw[(120 * 320 + 160) * 4] > 150 && raw[(120 * 320 + 160) * 4 + 1] < 90, 'цвет предмета цел');
    const again = await cutoutVideo(ff.bin, src, path.join(dir, 'cache'), { modelFile: model, from: 0.5, to: 2.5 });
    assert.deepEqual([again.path, again.cached], [r.path, true]);
    // стоп посреди: canceled, в кэше ни копии, ни .part
    const ctl = new AbortController();
    const p = cutoutVideo(ff.bin, src, path.join(dir, 'c2'), { modelFile: model, from: 0, to: 3, signal: ctl.signal, progress: (v) => { if (v > 0.2) ctl.abort(); } });
    await assert.rejects(p, /canceled/);
    await new Promise((res) => setTimeout(res, 300));
    assert.deepEqual(fs.readdirSync(path.join(dir, 'c2')), []);
    await assert.rejects(cutoutVideo(ff.bin, src, path.join(dir, 'c3'), { modelFile: model, from: 3, to: 3 }), /empty-clip/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
