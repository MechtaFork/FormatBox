// Законы этапа 8 редактора (звук): чистка и правка, открытие проекта, план; настоящий ffmpeg - отклик эквалайзера
// и «Телефона» равен формуле просмотра (RBJ), «Эхо» - те же отводы, голоса выше/ниже без смены длины, шумоподавление
// глушит шум и не трогает тон, выравнивание даёт -14 LUFS; метки ритма - темп и доли щелчков, привязка к ним
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as K from '../../web/core/tracks.js';
import * as A from '../../web/core/audiofx.js';
import { snapPoints } from '../../web/core/snap.js';
import { exportPlan } from '../../web/core/editplan.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

test('чистка и правка: эквалайзер - целые ±12, голос из списка, шумоподавление 1..100, выравнивание - да/нет; замок - ничего; проект открывается со звуком и метками', () => {
  const r = rng(801);
  for (let k = 0; k < 300; k++) {
    const raw = { bass: r() * 60 - 30, mid: 'x', treble: r() < 0.5 ? 0 : r() * 30 - 15, voice: ['echo', 'nope', null, 'robot'][Math.floor(r() * 4)], denoise: r() * 300 - 50, norm: [true, 'yes', 1, false][Math.floor(r() * 4)] };
    const s = A.cleanSound(raw);
    for (const q of ['bass', 'mid', 'treble']) if (q in s) assert.ok(Number.isInteger(s[q]) && s[q] !== 0 && Math.abs(s[q]) <= 12);
    if ('voice' in s) assert.ok(A.VOICES.includes(s.voice));
    if ('denoise' in s) assert.ok(s.denoise >= 1 && s.denoise <= 100);
    if ('norm' in s) assert.equal(s.norm, true);
  }
  for (const v of ['yes', 1, 'true', {}]) assert.equal(A.cleanSound({ norm: v }).norm, undefined, `norm ${JSON.stringify(v)}`);
  // голос «Эхо» - те числа, что в справке и в просмотре: отвод 60 мс, вход 0,8, выход 0,88, затухание 0,4
  assert.equal(A.soundFilters({ sound: { voice: 'echo' } }), 'aecho=0.8:0.88:60:0.4');
  let p = T.addClip(T.newProject(), { src: 'a', name: 'a.mp4', dur: 3 });
  p = T.addAudio(p, { src: 'b', name: 'b.wav', dur: 5, start: 0 });
  p = A.setSound(p, 'video', p.video[0].id, { bass: 6, voice: 'echo' });
  p = A.setSound(p, 'audio', p.audio[0].id, { treble: -20, norm: true });
  p = A.setBeats(p, p.audio[0].id, [2, 0.5, 'x', -1, 1]);
  assert.deepEqual(p.video[0].sound, { bass: 6, voice: 'echo' });
  assert.deepEqual(p.audio[0].sound, { treble: -12, norm: true });
  assert.deepEqual(p.audio[0].beats, [0.5, 1, 2]);
  const q = T.loadProject(T.saveProject(p));
  assert.deepEqual(q.video[0].sound, p.video[0].sound);
  assert.deepEqual(q.audio[0].sound, p.audio[0].sound);
  assert.deepEqual(q.audio[0].beats, [0.5, 1, 2]);
  assert.equal(A.setSound(p, 'video', p.video[0].id, { bass: 0, voice: null }).video[0].sound, undefined);
  // отделённый звук уносит звук клипа (эквалайзер, голос) с собой
  const v = { ...p, video: p.video.map((c) => ({ ...c, hasAudio: true })) };
  const det = K.detachAudio(v, 'video', v.video[0].id);
  assert.deepEqual(det.audio[det.audio.length - 1].sound, { bass: 6, voice: 'echo' });
  const w = K.withTracks(p);
  const locked = K.setTrack(w, w.audio[0].track, { locked: true });
  assert.equal(A.setSound(locked, 'audio', w.audio[0].id, { bass: 3 }), locked);
  assert.equal(A.setBeats(locked, w.audio[0].id, [1]), locked);
});

test('план: звук предмета - до громкости, выравнивание - после; без звука - ни одного фильтра звука; метки ритма - точки магнита на шкале', () => {
  let p = T.addClip(T.newProject(), { src: 'a', name: 'a.mp4', dur: 3 });
  p = { ...p, video: p.video.map((c) => ({ ...c, hasAudio: true })) };
  p = T.addAudio(p, { src: 'b', name: 'b.wav', dur: 10, start: 1 });
  const g0 = exportPlan(p, { video: ['a.mp4'], overlay: [], audio: ['b.wav'], text: [] }).args.join(' ');
  for (const f of ['lowshelf', 'equalizer', 'highshelf', 'afftdn', 'aecho', 'loudnorm', 'asetrate', 'afftfilt']) assert.ok(!g0.includes(f), f);
  p = A.setSound(p, 'audio', p.audio[0].id, { bass: 4, mid: -3, treble: 2, denoise: 50, voice: 'telephone', norm: true });
  p = A.setSound(p, 'video', p.video[0].id, { voice: 'chipmunk', norm: true });
  const g = exportPlan(p, { video: ['a.mp4'], overlay: [], audio: ['b.wav'], text: [] }).args;
  const graph = g[g.indexOf('-filter_complex') + 1];
  const mus = graph.split(';').find((s) => s.includes('[m0]'));
  const order = ['afftdn=nr=18:nf=-42', 'lowshelf=f=120:t=s:w=1:g=4', 'equalizer=f=1000:t=q:w=0.9:g=-3', 'highshelf=f=6000:t=s:w=1:g=2', 'highpass=f=300,lowpass=f=3400', 'volume=', 'loudnorm='].map((s) => mus.indexOf(s));
  assert.ok(order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), mus);
  const vid = graph.split(';').find((s) => s.includes('[a0]'));
  assert.ok(vid.indexOf('asetrate=66150') > 0 && vid.indexOf('asetrate=66150') < vid.indexOf('volume=') && vid.indexOf('volume=') < vid.indexOf('loudnorm'), vid);
  // метки ритма на шкале: начало 1 с, обрезка с 2 с исходника, скорость ×2 - метка исходника 4 с стоит на 1 + (4-2)/2 = 2 с
  p = T.updateAudio(p, p.audio[0].id, { in: 2, out: 10 });
  p = { ...p, audio: p.audio.map((a) => ({ ...a, speed: 2 })) };
  p = A.setBeats(p, p.audio[0].id, [1, 4, 6]);
  assert.deepEqual(A.beatMarks(p.audio[0]), [2, 3]);
  const pts = snapPoints(p);
  assert.ok(pts.includes(2) && pts.includes(3));
  assert.ok(!snapPoints(p, { exclude: [p.audio[0].id] }).includes(2));
});

test('метки ритма: щелчки 80-170 ударов в минуту с шумом и сдвигом - темп ±1,5 %, доли - не дальше 25 мс; тишина - ничего', () => {
  const r = rng(802);
  const sr = 22050;
  for (let k = 0; k < 24; k++) {
    // длинные записи (40 с) - малая ошибка шага иначе копится к концу
    const bpm = 80 + r() * 90, off = r() * 0.4, dur = k % 3 === 0 ? 40 : 12;
    const s = new Float32Array(sr * dur);
    for (let i = 0; i < s.length; i++) s[i] = (r() - 0.5) * 0.02;
    const truth = [];
    for (let t = off; t < dur - 0.05; t += 60 / bpm) {
      truth.push(t);
      const loud = truth.length % 4 === 1 ? 0.9 : 0.5;
      for (let j = 0; j < sr * 0.03; j++) s[Math.floor(t * sr) + j] += loud * Math.sin(j * 0.6) * Math.exp(-j / (sr * 0.008));
    }
    const d = A.detectBeats(s, sr);
    assert.ok(Math.abs(d.bpm / bpm - 1) < 0.015, `bpm ${d.bpm} != ${bpm.toFixed(1)}`);
    let hit = 0;
    for (const t of truth) if (d.beats.some((b) => Math.abs(b - t) < 0.025)) hit++;
    assert.ok(hit / truth.length >= 0.9, `попало ${hit}/${truth.length} (bpm ${bpm.toFixed(1)})`);
  }
  assert.deepEqual(A.detectBeats(new Float32Array(sr * 5), sr), { bpm: 0, beats: [] });
  assert.deepEqual(A.detectBeats(new Float32Array(100), sr), { bpm: 0, beats: [] });
});

const ff = await findFfmpeg();
const SR = 44100;
function pcm(src, filters, extra = []) {
  const res = spawnSync(ff.bin, ['-hide_banner', '-f', 'lavfi', '-i', src, ...extra, ...(filters ? ['-af', filters] : []), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 27 });
  assert.equal(res.status, 0, String(res.stderr).split('\n').slice(-4).join(' '));
  return new Float32Array(res.stdout.buffer, res.stdout.byteOffset, res.stdout.length / 4);
}
const rms = (x, from = 0) => { let s = 0; for (let i = from; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / (x.length - from)); };

test('настоящий ffmpeg: отклик эквалайзера и «Телефона» на частотах 60 Гц - 14 кГц = формула просмотра (±0,4 дБ)', { skip: ff ? false : 'ffmpeg not installed', timeout: 300000 }, () => {
  const cases = [{ bass: 9 }, { bass: -9 }, { mid: 9 }, { mid: -12 }, { treble: 9 }, { treble: -9 }, { bass: 6, mid: -4, treble: 5 }, { voice: 'telephone' }];
  const bad = [];
  for (const sound of cases) {
    const c = { sound };
    const f = A.soundFilters(c);
    for (const hz of [60, 120, 400, 1000, 2500, 6000, 14000]) {
      const src = `sine=frequency=${hz}:sample_rate=${SR}:duration=1`;
      const a = pcm(src, null), b = pcm(src, f);
      const got = 20 * Math.log10(rms(b, 8000) / rms(a, 8000)), want = A.chainDb(c, hz);
      if (Math.abs(got - want) > 0.4) bad.push(`${JSON.stringify(sound)} ${hz} Гц: ${got.toFixed(2)} != ${want.toFixed(2)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('настоящий ffmpeg: «Эхо» - отвод через 60 мс с теми же числами, что у просмотра; «Бурундук» и «Великан» - тон ×1,5 и ×0,7 без смены длины; «Робот» звучит', { skip: ff ? false : 'ffmpeg not installed' }, () => {
  const imp = pcm(`aevalsrc='if(eq(n\\,4410)\\,1\\,0)':s=${SR}:d=0.5`, A.soundFilters({ sound: { voice: 'echo' } }));
  const d = Math.round(A.ECHO.delay * SR);
  assert.ok(Math.abs(imp[4410] - A.ECHO.inGain * A.ECHO.outGain) < 0.01, `прямой ${imp[4410]}`);
  assert.ok(Math.abs(imp[4410 + d] - A.ECHO.decay * A.ECHO.outGain) < 0.01, `отвод ${imp[4410 + d]}`);
  const zc = (x) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return n; };
  for (const [voice, k] of [['chipmunk', 1.5], ['giant', 0.7]]) {
    const y = pcm(`sine=frequency=440:sample_rate=${SR}:duration=2`, A.soundFilters({ sound: { voice } }));
    assert.ok(Math.abs(y.length / (2 * SR) - 1) < 0.02, `${voice}: длина ${y.length}`);
    const hz = zc(y.subarray(4410, y.length - 4410)) / ((y.length - 8820) / SR);
    assert.ok(Math.abs(hz / (440 * k) - 1) < 0.03, `${voice}: ${hz.toFixed(1)} Гц`);
  }
  const rb = pcm(`sine=frequency=300:sample_rate=${SR}:duration=1`, A.soundFilters({ sound: { voice: 'robot' } }));
  assert.ok(rms(rb, 4410) > 0.02 && Math.abs(rb.length / SR - 1) < 0.02, `робот ${rms(rb, 4410)} ${rb.length}`);
});

test('настоящий ffmpeg: шумоподавление глушит шум (>= 6 дБ) и почти не трогает тон (< 1,5 дБ); выравнивание громкости - -14 LUFS', { skip: ff ? false : 'ffmpeg not installed', timeout: 120000 }, () => {
  const f = A.soundFilters({ sound: { denoise: 80 } });
  const n0 = pcm(`anoisesrc=d=3:c=white:r=${SR}:a=0.05`, null), n1 = pcm(`anoisesrc=d=3:c=white:r=${SR}:a=0.05`, f);
  assert.ok(20 * Math.log10(rms(n0, SR) / rms(n1, SR)) >= 6, `шум ${rms(n0, SR)} -> ${rms(n1, SR)}`);
  const t0 = pcm(`sine=frequency=1000:sample_rate=${SR}:duration=3`, null), t1 = pcm(`sine=frequency=1000:sample_rate=${SR}:duration=3`, f);
  assert.ok(Math.abs(20 * Math.log10(rms(t1, SR) / rms(t0, SR))) < 1.5);
  const nf = A.normFilter({ sound: { norm: true } });
  assert.equal(A.normFilter({}), '');
  const res = spawnSync(ff.bin, ['-hide_banner', '-f', 'lavfi', '-i', `sine=frequency=500:sample_rate=${SR}:duration=8,volume=0.03`, '-af', `${nf},ebur128`, '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /I:\s+(-?[\d.]+) LUFS/.exec(res.stderr.split('Summary:').pop());
  assert.ok(m && Math.abs(+m[1] + 14) < 1.5, `LUFS ${m && m[1]}`);
});
