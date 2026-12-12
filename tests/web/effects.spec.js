// Видеоредактор, этап 7б (эффекты клипа) - законы окна: ползунки эффектов у клипа; просмотр рисует те же числа, что
// считает план ffmpeg (законы tests/core/effects.test.js сверяют их с настоящим ffmpeg): размытие - хвост гаусса,
// виньетка - cos^4, пиксели - число клеток, тряска - сдвиг; экспорт с эффектами в браузере собирается
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { openApp } from './helpers.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
const W = 1280, H = 720;
// картинка 1280x720 (как кадр проекта - без масштаба): белая полоса x 600..679 на чёрном, белый квадрат в центре
async function picture(dir) {
  const ff = await findFfmpeg();
  const file = path.join(dir, 'bar.png');
  if (!fs.existsSync(file)) spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', `color=c=black:s=${W}x${H},drawbox=x=600:y=0:w=80:h=200:color=white:t=fill,drawbox=x=620:y=340:w=40:h=40:color=white:t=fill,drawbox=x=0:y=500:w=${W}:h=220:color=0xC8C8C8:t=fill`, '-frames:v', '1', file]);
  return file;
}
async function load(page, testInfo) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  const dir = testInfo.outputDir; fs.mkdirSync(dir, { recursive: true });
  await page.setInputFiles('#edFile', [await picture(dir)]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await E(page, () => { const e = window.formatboxApp.editor; e.select('video', e.project.video[0].id); e.time = 1; });
  return errors;
}
async function setFx(page, id, v) {
  const n = page.locator(`#edInsp .ed-slider[data-fx="${id}"] input[type=number]`);
  await n.fill(String(v)); await n.dispatchEvent('change');
  await page.waitForTimeout(150);
}
// зелёный канал кадра просмотра (base64 - быстрее, чем массив чисел)
const grab = async (page) => Buffer.from(await E(page, () => {
  const cv = document.querySelector('#edCanvas');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  const g = new Uint8Array(d.length / 4);
  for (let i = 0; i < g.length; i++) g[i] = d[i * 4 + 1];
  let s = '';
  for (let i = 0; i < g.length; i += 32768) s += String.fromCharCode(...g.subarray(i, i + 32768));
  return btoa(s);
}), 'base64');
const at = (d, x, y) => d[y * 1280 + x];
function tail(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 - e) / 2 : (1 + e) / 2;
}

test('эффекты: 7 ползунков; размытие - хвост гаусса той же сигмы; виньетка - cos^4; пиксели - клетки; тряска - сдвиг; «Убрать эффекты» - как было; одна правка в истории', async ({ page }, testInfo) => {
  const errors = await load(page, testInfo);
  await expect(page.locator('#edInsp .ed-slider[data-fx]')).toHaveCount(7);
  const d0 = await grab(page);
  expect(at(d0, 640, 100)).toBeGreaterThan(245);
  const undo0 = await E(page, () => window.formatboxApp.editor.history.past.length);
  // размытие 100: сигма 20 на 720
  await setFx(page, 'blur', 100);
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].effects)).toEqual({ blur: 100 });
  expect(await E(page, () => window.formatboxApp.editor.history.past.length)).toBe(undo0 + 1);
  let d = await grab(page);
  const s = 0.2 * H / 36 * 5;          // blurSigma(100, 720) = 20
  for (const x of [680, 700, 720, 659]) expect(Math.abs(at(d, x, 100) - 255 * tail((x - 679.5) / s)), `x=${x}: ${at(d, x, 100)}`).toBeLessThan(20);
  await setFx(page, 'blur', 0);
  // виньетка 80 на сером: точка = центр серого * cos^4(угол * расстояние)
  await setFx(page, 'vignette', 80);
  d = await grab(page);
  const ang = Math.PI / 8 + 0.8 * (Math.PI / 3), R = Math.hypot(W / 2, H / 2);
  for (const [x, y] of [[640, 600], [100, 700], [1200, 520], [400, 560]]) {
    const c = Math.cos(ang * Math.hypot(x - W / 2, y - H / 2) / R);
    expect(Math.abs(at(d, x, y) - 200 * c ** 4), `(${x},${y}) ${at(d, x, y)}`).toBeLessThan(10);
  }
  await setFx(page, 'vignette', 0);
  // пиксели 100: клетка round(2 + 720/24) = 32 - по краю полосы у клеток ровные границы
  await setFx(page, 'pixelate', 100);
  d = await grab(page);
  const n = Math.round(2 + H / 24);
  let edges = 0;
  for (let x = 1; x < W; x++) if (Math.abs(at(d, x, 600) - at(d, x - 1, 600)) > 6 || Math.abs(at(d, x, 100) - at(d, x - 1, 100)) > 6) edges++;
  expect(edges).toBeLessThanOrEqual(4);
  expect(at(d, 640, 100)).toBeGreaterThan(200);
  await setFx(page, 'pixelate', 0);
  // тряска 100 в момент 1 с: центр квадрата сдвинут на (-a sin 31t, -a cos 27t) кадра, a = 0,04
  await setFx(page, 'shake', 100);
  await E(page, () => { window.formatboxApp.editor.time = 1; });
  await page.waitForTimeout(150);
  d = await grab(page);
  let sx = 0, sy = 0, m = 0;
  for (let y = 250; y < 470; y++) for (let x = 500; x < 780; x++) if (at(d, x, y) > 128) { sx += x; sy += y; m++; }
  expect(Math.abs(sx / m - (639.5 - 0.04 * Math.sin(31) * W))).toBeLessThan(2);
  expect(Math.abs(sy / m - (359.5 - 0.04 * Math.cos(27) * H))).toBeLessThan(2);
  await page.click('#edFxClear');
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].effects)).toBeUndefined();
  d = await grab(page);
  let diff = 0;
  for (let i = 0; i < d.length; i += 23) diff = Math.max(diff, Math.abs(d[i] - d0[i]));
  expect(diff).toBeLessThan(3);
  expect(errors).toEqual([]);
});

test('экспорт в браузере (ffmpeg.wasm) с размытием, свечением, зерном, виньеткой, пикселями, VHS и тряской - MP4 собирается', async ({ page }, testInfo) => {
  test.setTimeout(300000);
  await load(page, testInfo);
  for (const id of ['blur', 'glow', 'grain', 'vignette', 'pixelate', 'vhs', 'shake']) await setFx(page, id, 40);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  const p = await download.path();
  expect(fs.statSync(p).size).toBeGreaterThan(2000);
});
