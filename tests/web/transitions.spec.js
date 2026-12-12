// Видеоредактор, этап 7 (переходы) - законы окна: в списке 24 перехода; в середине «Шторка влево» слева первый клип,
// справа второй; «Круг из центра» - в центре второй, по углам первый (как xfade); экспорт с переходом в браузере
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { openApp } from './helpers.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
// одноцветные картинки (красная и синяя) - чтобы по точке было видно, чей это клип
async function solid(dir, name, color) {
  const ff = await findFfmpeg();
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', `color=c=${color}:s=320x180`, '-frames:v', '1', file]);
  return file;
}
async function load(page, testInfo) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  const dir = testInfo.outputDir; fs.mkdirSync(dir, { recursive: true });
  await page.setInputFiles('#edFile', [await solid(dir, 'red.png', 'red'), await solid(dir, 'blue.png', 'blue')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 2);
  await E(page, () => { const e = window.formatboxApp.editor; e.select('video', e.project.video[1].id); });
  return errors;
}
const px = (page, pts) => E(page, (list) => { const cv = document.querySelector('#edCanvas'); const g = cv.getContext('2d'); return list.map(([a, c]) => [...g.getImageData(Math.round(a * cv.width), Math.round(c * cv.height), 1, 1).data].slice(0, 3)); }, pts);
const isRed = ([r, g, b]) => r > 180 && b < 80;
const isBlue = ([r, g, b]) => b > 180 && r < 80;
async function setTrans(page, type) {
  await page.locator('#edInsp .ed-field:has(> span:text-is("Переход в клип")) select').selectOption(type);
  const dur = page.locator('#edInsp .ed-field:has(> span:text-is("Длина перехода, с")) input');
  await dur.fill('1'); await dur.dispatchEvent('change');
  // середина перехода: второй клип начинается за 1 с до конца первого (3 с)
  await E(page, () => { window.formatboxApp.editor.time = 2.5; });
  await page.waitForTimeout(300);
}

test('переходы: в списке 24; в середине «Шторка влево» - слева первый клип, справа второй; «Круг из центра» - в центре второй, по углам первый', async ({ page }, testInfo) => {
  const errors = await load(page, testInfo);
  const opts = await page.locator('#edInsp .ed-field:has(> span:text-is("Переход в клип")) select option').count();
  expect(opts).toBe(25);
  await setTrans(page, 'wipeleft');
  expect(await E(page, () => window.formatboxApp.editor.project.video[1].trans)).toEqual({ type: 'wipeleft', dur: 1 });
  let [l, r] = await px(page, [[0.25, 0.5], [0.75, 0.5]]);
  expect(isRed(l), `слева ${l}`).toBe(true);
  expect(isBlue(r), `справа ${r}`).toBe(true);
  // четверть перехода: шторка прошла четверть - середина ещё первый клип, правый край уже второй
  await E(page, () => { window.formatboxApp.editor.time = 2.25; });
  await page.waitForTimeout(200);
  [l, r] = await px(page, [[0.5, 0.5], [0.9, 0.5]]);
  expect(isRed(l), `середина ${l}`).toBe(true);
  expect(isBlue(r), `правый край ${r}`).toBe(true);
  await setTrans(page, 'circleopen');
  const [c, tl, br] = await px(page, [[0.5, 0.5], [0.03, 0.05], [0.97, 0.95]]);
  expect(isBlue(c), `центр ${c}`).toBe(true);
  expect(isRed(tl) && isRed(br), `углы ${tl} ${br}`).toBe(true);
  // до перехода - только первый, после - только второй
  await E(page, () => { window.formatboxApp.editor.time = 1.5; });
  [l, r] = await px(page, [[0.25, 0.5], [0.75, 0.5]]);
  expect(isRed(l) && isRed(r)).toBe(true);
  await E(page, () => { window.formatboxApp.editor.time = 4; });
  [l, r] = await px(page, [[0.25, 0.5], [0.75, 0.5]]);
  expect(isBlue(l) && isBlue(r)).toBe(true);
  expect(errors).toEqual([]);
});

test('экспорт в браузере (ffmpeg.wasm) с переходом «По кругу»: MP4 собирается, длина = длине проекта', async ({ page }, testInfo) => {
  test.setTimeout(300000);
  await load(page, testInfo);
  await setTrans(page, 'radial');
  const d0 = await E(page, () => { const p = window.formatboxApp.editor.project; return 3 + 3 - 1; });
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  const d = await E(page, async (url) => { const v = document.createElement('video'); v.src = url; await new Promise((r) => { v.onloadedmetadata = r; }); return v.duration; }, await E(page, () => document.querySelector('#editorRoot').dataset.exportUrl));
  expect(Math.abs(d - d0)).toBeLessThan(0.3);
});
