// Законы этапа 10б (экспорт ПК родным ffmpeg): главный процесс сам строит план из проекта; файл без пути (стикер)
// приходит байтами; подписи и LUT - во временную папку; готовое - «имя-edit.ext» рядом с клипом, чужое не перетирается;
// число источников не совпадает с проектом - отказ; временная папка убрана
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as T from '../../web/core/timeline.js';
import * as K from '../../web/core/tracks.js';
import * as C from '../../web/core/color.js';
import { editExport } from '../../electron/backend/editexport.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

const ff = await findFfmpeg();
test('ПК-экспорт: 720p WEBM и MP4 с подписью, стикером байтами и LUT - рядом с клипом, имена не перетираются; чужое число источников - отказ', { skip: ff ? false : 'ffmpeg not installed', timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-ee-'));
  // своя временная папка процесса: соседние прогоны (другие тесты, мутанты) тоже делают fb-edit-* в общей
  const own = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-ee-tmp-'));
  const saved = { TEMP: process.env.TEMP, TMP: process.env.TMP };
  process.env.TEMP = own; process.env.TMP = own;
  try {
    const clip = path.join(dir, 'clip.mp4');
    assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x240:d=1.5', '-f', 'lavfi', '-i', 'sine=d=1.5', '-shortest', '-c:v', 'libx264', '-c:a', 'aac', clip]).status, 0);
    const png = spawnSync(ff.bin, ['-hide_banner', '-f', 'lavfi', '-i', 'color=c=red:s=64x64', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1 << 24 }).stdout;
    const cap = spawnSync(ff.bin, ['-hide_banner', '-f', 'lavfi', '-i', 'color=c=black@0:s=1280x720,format=rgba', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1 << 24 }).stdout;
    let p = T.addClip(T.newProject(), { src: 'c', name: 'clip.mp4', dur: 1.5 });
    p = K.addOverlay(p, { src: 's', name: 'sticker-star-ffd60a.png', kind: 'image', dur: 3 }, { start: 0 });
    p = T.addText(p, { text: 'Привет', start: 0, end: 1 });
    const a = C.addLut(p, 'w.cube', 'LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1');
    p = C.setLut(a.project, 'video', p.video[0].id, a.id, 80);
    const job = (opts) => ({ project: T.saveProject(p), sources: { video: [clip], overlay: [{ bytes: png, ext: 'png' }], audio: [], bg: null }, texts: [{ bytes: cap }], opts, out: { dir: null, source: clip } });
    const r1 = await editExport(ff.bin, job({ format: 'mp4', res: 720, fps: 25 }));
    assert.equal(r1.name, 'clip-edit.mp4');
    assert.equal(path.dirname(r1.path), dir);
    const info = spawnSync(ff.bin, ['-hide_banner', '-i', r1.path], { encoding: 'utf8' }).stderr;
    assert.match(info, /Video: h264[^\n]*1280x720[^\n]*25 fps/);
    assert.match(info, /Audio: aac/, 'звук клипа узнан самим файлом');
    const r2 = await editExport(ff.bin, job({ format: 'mp4', res: 720, fps: 25 }));
    assert.notEqual(r2.name, r1.name);
    const r3 = await editExport(ff.bin, job({ format: 'webm' }));
    assert.equal(r3.name, 'clip-edit.webm');
    assert.match(spawnSync(ff.bin, ['-hide_banner', '-i', r3.path], { encoding: 'utf8' }).stderr, /Video: vp8/);
    await assert.rejects(editExport(ff.bin, { ...job({}), sources: { video: [], overlay: [], audio: [] } }), /bad-project/);
    // не хватает только видео (остальное сходится) - тоже отказ
    await assert.rejects(editExport(ff.bin, { ...job({}), sources: { ...job({}).sources, video: [] } }), /bad-project/);
    // клип без звука, а проект (окно) думает, что звук есть: главный процесс спрашивает сам файл - экспорт собирается
    const mute = path.join(dir, 'mute.mp4');
    assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x240:d=1', '-c:v', 'libx264', mute]).status, 0);
    const pm = T.addClip(T.newProject(), { src: 'm', name: 'mute.mp4', dur: 1, hasAudio: true });
    const rm = await editExport(ff.bin, { project: T.saveProject(pm), sources: { video: [mute], overlay: [], audio: [], bg: null }, texts: [], opts: { format: 'mp4' }, out: { dir: null, source: mute } });
    assert.equal(rm.name, 'mute-edit.mp4');
    assert.equal(os.tmpdir(), own);
    const left = fs.readdirSync(own).filter((n) => n.startsWith('fb-edit-'));
    assert.deepEqual(left, [], 'временные папки убраны');
  } finally {
    Object.assign(process.env, saved);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(own, { recursive: true, force: true });
  }
});

// дрожание кадра: среднее различие соседних кадров (серый 96x54), без первых 10
function shake(bin, file) {
  const raw = spawnSync(bin, ['-hide_banner', '-i', file, '-vf', 'scale=96:54,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 }).stdout;
  const fsz = 96 * 54, n = Math.floor(raw.length / fsz);
  let sum = 0;
  for (let k = 10; k < n; k++) { let d = 0; for (let i = 0; i < fsz; i++) d += Math.abs(raw[k * fsz + i] - raw[(k - 1) * fsz + i]); sum += d / fsz; }
  return sum / (n - 10);
}
test('ПК, стабилизация: два прохода vidstab - дрожащий клип дрожит в разы меньше (< 40 %); файл движения во временной папке не остаётся', { skip: ff ? false : 'ffmpeg not installed', timeout: 300000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-stab-'));
  try {
    const src = path.join(dir, 'shaky.mp4');
    const mk = spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'testsrc=s=1360x800:r=25:d=10', '-vf', "crop=1280:720:'40+12*sin(n*1.7)':'40+12*cos(n*2.3)',format=yuv420p", '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '18', src], { encoding: 'utf8' });
    assert.equal(mk.status, 0, mk.stderr.slice(-300));
    const run = async (stab) => {
      let p = T.newProject('16:9');
      p = T.addClip(p, { src: 'v0', name: 'shaky.mp4', dur: 10, hasAudio: false });
      if (stab) p = K.setFx(p, 'video', p.video[0].id, { stab: true });
      const ps = [];
      const r = await editExport(ff.bin, { project: T.saveProject(p), sources: { video: [src], overlay: [], audio: [], bg: null }, texts: [], opts: { format: 'mp4', res: 720, fps: 25 }, out: { dir: null, source: src } }, { progress: (v) => ps.push(v) });
      for (let i = 1; i < ps.length; i++) assert.ok(ps[i] >= ps[i - 1] - 1e-9, `ход не пятится: ${ps[i - 1]} -> ${ps[i]}`);
      if (stab) assert.ok(ps.at(-1) > 0.99, 'ход доходит до конца');
      return shake(ff.bin, r.path);
    };
    const a = await run(false), b = await run(true);
    assert.ok(b < a * 0.4, `дрожание ${b.toFixed(2)} против ${a.toFixed(2)}`);
    assert.ok(!fs.readdirSync(os.tmpdir()).some((f) => f.startsWith('fb-edit-') && fs.existsSync(path.join(os.tmpdir(), f, 'stab-1.trf'))));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
