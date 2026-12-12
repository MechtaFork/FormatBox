// Видеоредактор, этап 9 (холст) - законы окна: виды кадра 4:5, 21:9, свой размер (поля, когда ничего не выбрано);
// фон в просмотре там же, где в экспорте (законы ядра сверяют экспорт с настоящим ffmpeg): цвет, размытый клип,
// картинка; экспорт с фоном в браузере собирается
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { openApp } from './helpers.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
async function png(dir, name, src) {
  const ff = await findFfmpeg();
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', src, '-frames:v', '1', file]);
  return file;
}
async function load(page, testInfo) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  const dir = testInfo.outputDir; fs.mkdirSync(dir, { recursive: true });
  await page.setInputFiles('#edFile', [await png(dir, 'v.png', 'color=c=0x20c040:s=360x640')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await E(page, () => { window.formatboxApp.editor.select('video', -1); window.formatboxApp.editor.time = 0.5; });
  return { errors, dir };
}
const px = (page, a, c) => E(page, ([x, y]) => { const cv = document.querySelector('#edCanvas'); return [...cv.getContext('2d').getImageData(Math.round(x * cv.width), Math.round(y * cv.height), 1, 1).data].slice(0, 3); }, [a, c]);
const near = (a, b, tol = 20) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
const size = (page) => E(page, () => [document.querySelector('#edCanvas').width, document.querySelector('#edCanvas').height]);

test('кадр: 6 видов в списке; 4:5 - 1080x1350; «Свой» - поля ширины и высоты, 900 - кадр шириной 900', async ({ page }, testInfo) => {
  const { errors } = await load(page, testInfo);
  expect(await page.locator('#edAspect option').count()).toBe(6);
  await page.locator('#edAspect').selectOption('4:5');
  expect(await size(page)).toEqual([1080, 1350]);
  await page.locator('#edAspect').selectOption('21:9');
  expect(await size(page)).toEqual([1680, 720]);
  await page.locator('#edAspect').selectOption('custom');
  await expect(page.locator('#edCanvasW')).toBeVisible();
  await page.locator('#edCanvasW').fill('900'); await page.locator('#edCanvasW').dispatchEvent('change');
  await expect.poll(() => size(page)).toEqual([900, 720]);
  await page.locator('#edCanvasH').fill('1601'); await page.locator('#edCanvasH').dispatchEvent('change');
  await expect.poll(() => size(page)).toEqual([900, 1602]);
  expect(errors).toEqual([]);
});

test('фон в просмотре: вертикальная картинка в 16:9 - по бокам цвет фона, размытый клип, картинка фона; в середине клип; «Чёрный» - чёрные поля', async ({ page }, testInfo) => {
  const { errors, dir } = await load(page, testInfo);
  await expect.poll(() => px(page, 0.5, 0.5).then((c) => near(c, [0x20, 0xc0, 0x40]))).toBe(true);
  expect(near(await px(page, 0.08, 0.5), [0, 0, 0])).toBe(true);
  await page.locator('#edBg').selectOption('color');
  await page.locator('#edInsp [data-sw="bg"] .swatch[aria-label="#ff4d6d"]').click();
  await expect.poll(() => px(page, 0.08, 0.5).then((c) => near(c, [0xff, 0x4d, 0x6d]))).toBe(true);
  expect(near(await px(page, 0.5, 0.5), [0x20, 0xc0, 0x40])).toBe(true);
  await page.locator('#edBg').selectOption('blur');
  await expect.poll(() => px(page, 0.08, 0.5).then((c) => near(c, [0x20, 0xc0, 0x40], 30))).toBe(true);
  expect(await E(page, () => window.formatboxApp.editor.project.bg)).toEqual({ kind: 'blur', blur: 50 });
  await page.setInputFiles('#edBgFile', [await png(dir, 'bg.png', 'color=c=0x2040e0:s=640x360')]);
  await expect.poll(() => px(page, 0.08, 0.5).then((c) => near(c, [0x20, 0x40, 0xe0]))).toBe(true);
  await expect(page.locator('#edBgName')).toHaveText('bg.png');
  await page.locator('#edBg').selectOption('black');
  await expect.poll(() => px(page, 0.08, 0.5).then((c) => near(c, [0, 0, 0]))).toBe(true);
  expect(errors).toEqual([]);
});

test('экспорт в браузере (ffmpeg.wasm) с картинкой фона в 4:5 - MP4 собирается', async ({ page }, testInfo) => {
  test.setTimeout(300000);
  const { dir } = await load(page, testInfo);
  await page.locator('#edAspect').selectOption('4:5');
  await E(page, () => { window.formatboxApp.editor.select('video', -1); });
  await page.setInputFiles('#edBgFile', [await png(dir, 'bg.png', 'color=c=0x2040e0:s=640x360')]);
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.bg?.kind)).toBe('image');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  expect(fs.statSync(await download.path()).size).toBeGreaterThan(1000);
});
