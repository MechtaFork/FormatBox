// Законы этапа 10 редактора (экспорт): настройки чистятся; размер готового видео - пропорция кадра, чётный, короткая
// сторона = выбранной, длинная <= 4096; GIF с потолком; настоящий ffmpeg - каждый формат собирается с нужным кодеком,
// размером и частотой, у «только звук» нет картинки, у GIF нет звука
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as EO from '../../web/core/exportopts.js';
import { exportPlan } from '../../web/core/editplan.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

test('настройки: чужое - по умолчанию; размер - пропорция кадра, чётный, короткая сторона = выбранной (или потолок 4096 у длинной)', () => {
  assert.deepEqual(EO.cleanOpts({ format: 'avi', res: 999, fps: 33, quality: 'max' }), EO.DEFAULT_OPTS);
  assert.deepEqual(EO.cleanOpts({ res: '1080', fps: '60' }), { ...EO.DEFAULT_OPTS, res: 1080, fps: 60 });
  const r = rng(1001);
  for (let k = 0; k < 400; k++) {
    const frame = [256 + 2 * Math.floor(r() * 1900), 256 + 2 * Math.floor(r() * 1900)];
    const o = EO.cleanOpts({ format: EO.FORMATS[Math.floor(r() * EO.FORMATS.length)], res: EO.RES[Math.floor(r() * EO.RES.length)] });
    const [w, h] = EO.outSize(frame, o);
    assert.ok(w % 2 === 0 && h % 2 === 0 && Math.max(w, h) <= EO.LONG_MAX, `${frame} ${JSON.stringify(o)} -> ${w}x${h}`);
    assert.ok(Math.abs(w / h - frame[0] / frame[1]) < 0.02 * (frame[0] / frame[1]) + 4 / Math.min(w, h), `пропорция ${frame} -> ${w}x${h}`);
    if (o.format === 'gif') assert.ok(Math.min(w, h) <= EO.GIF_SHORT + 2);
    else if (o.res !== 'project' && Math.max(...frame) * (o.res / Math.min(...frame)) <= EO.LONG_MAX) assert.ok(Math.abs(Math.min(w, h) - o.res) <= 2);
  }
  assert.deepEqual(EO.outSize([1280, 720], { res: 2160 }), [3840, 2160]);
  assert.deepEqual(EO.outSize([1680, 720], { res: 2160 }), [4096, 1756]);
  assert.deepEqual(EO.outSize([1280, 720], { res: 'project' }), [1280, 720]);
  assert.deepEqual(EO.outSize([1280, 720], { format: 'gif' }), [854, 480]);
  assert.equal(EO.outFps({ format: 'gif', fps: 60 }), 12.5);
  assert.equal(EO.crfOf({ format: 'webm', quality: 'high' }), 10);
});

const ff = await findFfmpeg();
test('настоящий ffmpeg: MP4, WEBM, MOV, GIF, MP3, WAV, M4A - кодек, размер, частота; 1080p из кадра 720p; у GIF нет звука, у звука нет картинки', { skip: ff ? false : 'ffmpeg not installed', timeout: 300000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-eo-'));
  try {
    assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x240:d=1.5', '-f', 'lavfi', '-i', 'sine=frequency=440:d=1.5', '-shortest', '-c:v', 'libx264', '-c:a', 'aac', path.join(dir, 'c.mp4')]).status, 0);
    let p = T.addClip(T.newProject(), { src: 'c', name: 'c.mp4', dur: 1.5 });
    p = { ...p, video: p.video.map((c) => ({ ...c, hasAudio: true })) };
    const want = { mp4: ['h264', 'aac'], webm: ['vp8', 'vorbis'], mov: ['h264', 'aac'], gif: ['gif', null], mp3: [null, 'mp3'], wav: [null, 'pcm_s16le'], m4a: [null, 'aac'] };
    for (const format of EO.FORMATS) {
      const opts = { format, res: format === 'mp4' ? 1080 : 'project', fps: format === 'mp4' ? 60 : 25, quality: 'small' };
      const plan = exportPlan(p, { video: ['c.mp4'], overlay: [], audio: [], text: [] }, { output: `o.${format}`, ...opts });
      const res = spawnSync(ff.bin, plan.args, { cwd: dir, encoding: 'utf8' });
      assert.equal(res.status, 0, `${format}: ${res.stderr.split('\n').slice(-6).join('\n')}`);
      const info = spawnSync(ff.bin, ['-hide_banner', '-i', path.join(dir, `o.${format}`)], { encoding: 'utf8' }).stderr;
      const v = /Video: (\w+)[^\n]*?(\d{2,5})x(\d{2,5})[^\n]*?(?:([\d.]+) fps|([\d.]+) tbr)/.exec(info);
      const a = /Audio: (\w+)/.exec(info);
      assert.equal(v ? v[1] : null, want[format][0], `${format}: видео ${info.split('\n').filter((l) => /Stream/.test(l)).join(' | ')}`);
      assert.equal(a ? a[1] : null, want[format][1], `${format}: звук`);
      if (v) {
        assert.deepEqual([+v[2], +v[3]], [plan.width, plan.height], format);
        const fps = +(v[4] || v[5]);
        assert.ok(Math.abs(fps - EO.outFps(opts)) < 0.5, `${format}: ${fps} к/с`);
      }
    }
    assert.deepEqual([exportPlan(p, { video: ['c.mp4'], overlay: [], audio: [], text: [] }, { format: 'mp4', res: 1080 }).width], [1920]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
