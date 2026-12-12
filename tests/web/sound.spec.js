// Видеоредактор, этап 8 (звук) - законы окна: эквалайзер и «Телефон» просмотра - узлы WebAudio с откликом той же
// формулы, что фильтры экспорта (core/audiofx.js; законы ядра сверяют её с настоящим ffmpeg); «Эхо» - те же числа;
// что не слышно в просмотре - подсказка; метки ритма у щелчков 120 в минуту; экспорт со звуком в браузере
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { openApp } from './helpers.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';
import * as SND from '../../web/core/audiofx.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
const HZ = [60, 120, 400, 1000, 2500, 6000, 12000];
async function clicks(dir) {
  const ff = await findFfmpeg();
  const file = path.join(dir, 'clicks.wav');
  if (!fs.existsSync(file)) spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', "aevalsrc='0.8*sin(2*PI*2000*t)*exp(-200*mod(t-0.13\\,0.5))':s=44100:d=8", file]);
  return file;
}
async function load(page, testInfo) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  const dir = testInfo.outputDir; fs.mkdirSync(dir, { recursive: true });
  await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4', await clicks(dir)]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1 && window.formatboxApp.editor.project.audio.length === 1);
  await E(page, () => { const e = window.formatboxApp.editor; e.select('audio', e.project.audio[0].id); });
  return errors;
}
async function eq(page, key, v) {
  const n = page.locator(`#edInsp .ed-slider[data-eq="${key}"] input[type=number]`);
  await n.fill(String(v)); await n.dispatchEvent('change');
  await page.waitForTimeout(100);
}
const preview = (page) => E(page, (hz) => { const e = window.formatboxApp.editor; return e.soundPreview('audio', e.project.audio[0].id, hz); }, HZ);

test('звук: отклик эквалайзера и «Телефона» в просмотре - та же формула, что в экспорте (±0,3 дБ); «Эхо» - те же числа; подсказка - только для того, что просмотр не играет', async ({ page }, testInfo) => {
  const errors = await load(page, testInfo);
  const past0 = await E(page, () => window.formatboxApp.editor.history.past.length);
  await eq(page, 'bass', 9);
  await eq(page, 'mid', -6);
  await eq(page, 'treble', 4);
  expect(await E(page, () => window.formatboxApp.editor.history.past.length)).toBe(past0 + 3);
  expect(await E(page, () => window.formatboxApp.editor.project.audio[0].sound)).toEqual({ bass: 9, mid: -6, treble: 4 });
  await expect(page.locator('#edSoundNote')).toHaveCount(0);
  let pv = await preview(page);
  expect(pv.nodes.map((n) => n.type)).toEqual(['lowshelf', 'peaking', 'highshelf']);
  const want = (sound) => HZ.map((hz) => SND.chainDb({ sound }, hz, 44100));
  // WebAudio считает на частоте своего контекста (обычно 48 кГц): сверка - формулой на той же частоте
  const sr = await E(page, () => new AudioContext().sampleRate);
  const wantSr = (sound) => HZ.map((hz) => SND.chainDb({ sound }, hz, sr));
  pv.db.forEach((v, i) => expect(Math.abs(v - wantSr({ bass: 9, mid: -6, treble: 4 })[i]), `${HZ[i]} Гц: ${v}`).toBeLessThan(0.3));
  expect(want({ bass: 9 })[0]).toBeGreaterThan(6);
  await page.locator('#edVoice').selectOption('telephone');
  pv = await preview(page);
  expect(pv.nodes.map((n) => n.type)).toEqual(['lowshelf', 'peaking', 'highshelf', 'highpass', 'lowpass']);
  pv.db.forEach((v, i) => expect(Math.abs(v - wantSr({ bass: 9, mid: -6, treble: 4, voice: 'telephone' })[i]), `${HZ[i]} Гц`).toBeLessThan(0.3));
  await page.locator('#edVoice').selectOption('echo');
  pv = await preview(page);
  expect(pv.echo.delay).toBeCloseTo(SND.ECHO.delay, 3);
  expect(pv.echo.dry).toBeCloseTo(SND.ECHO.inGain * SND.ECHO.outGain, 3);
  expect(pv.echo.wet).toBeCloseTo(SND.ECHO.decay * SND.ECHO.outGain, 3);
  await expect(page.locator('#edSoundNote')).toHaveCount(0);
  await page.locator('#edVoice').selectOption('robot');
  await expect(page.locator('#edSoundNote')).toContainText('Робот');
  await page.click('#edNorm');
  await expect(page.locator('#edNorm')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#edSoundNote')).toContainText('Выровнять громкость');
  expect(errors).toEqual([]);
});

test('выбор предмета с длинными свойствами (звук музыки, эффекты видео) не сдвигает шкалу: дорожки на месте', async ({ page }, testInfo) => {
  await load(page, testInfo);
  const y = () => E(page, () => document.querySelector('.ed-clip.audio').getBoundingClientRect().y);
  await E(page, () => { window.formatboxApp.editor.select('video', -1); });
  const y0 = await y();
  for (const tr of ['audio', 'video']) {
    await E(page, (t) => { const e = window.formatboxApp.editor; e.select(t, e.project[t][0].id); }, tr);
    expect(Math.abs((await y()) - y0), tr).toBeLessThan(1);
  }
});

test('метки ритма: щелчки 120 в минуту - метки через 0,5 с от 0,13 с, черты на клипе; «Убрать метки» - нет меток', async ({ page }, testInfo) => {
  await load(page, testInfo);
  await page.click('#edBeats');
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.audio[0].beats?.length ?? 0), { timeout: 15000 }).toBeGreaterThan(10);
  const b = await E(page, () => window.formatboxApp.editor.project.audio[0].beats);
  let hit = 0;
  for (let t = 0.13; t < 7.9; t += 0.5) if (b.some((x) => Math.abs(x - t) < 0.025)) hit++;
  expect(hit).toBeGreaterThanOrEqual(14);
  await expect(page.locator('#edBpm')).toContainText('120');
  expect(await page.locator('.ed-clip.audio .beat').count()).toBe(b.length);
  await page.click('#edBeatsClear');
  expect(await E(page, () => window.formatboxApp.editor.project.audio[0].beats)).toBeUndefined();
  await expect(page.locator('.ed-clip.audio .beat')).toHaveCount(0);
});

test('экспорт в браузере (ffmpeg.wasm) со звуком: эквалайзер, «Бурундук», шумоподавление, выравнивание - MP4 собирается', async ({ page }, testInfo) => {
  test.setTimeout(300000);
  await load(page, testInfo);
  await eq(page, 'bass', 5);
  await eq(page, 'denoise', 40);
  await page.locator('#edVoice').selectOption('chipmunk');
  await page.click('#edNorm');
  await E(page, () => { const e = window.formatboxApp.editor; e.select('video', e.project.video[0].id); });
  await eq(page, 'treble', -4);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  expect(fs.statSync(await download.path()).size).toBeGreaterThan(2000);
});
