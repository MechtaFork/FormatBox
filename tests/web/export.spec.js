// Видеоредактор, этап 10 (экспорт) - законы окна: окно настроек над кнопкой, выбор запоминается, на кнопке формат;
// в браузере (ffmpeg.wasm) WEBM 1080p, GIF и MP3 собираются с нужным размером и длиной; «Остановить экспорт» -
// без файла, кнопка снова «Экспорт», следующий экспорт собирается
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { openApp } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
async function load(page, { fresh = true } = {}) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  if (fresh) await E(page, () => localStorage.removeItem('fb.exportOpts'));
  await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4']);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  return errors;
}
async function opts(page, patch) {
  if (await page.locator('#edExportBox').isHidden()) await page.click('#edExportOpts');
  for (const [id, v] of Object.entries(patch)) await page.locator(`#edExportBox #${id}`).selectOption(String(v));
}
const media = (page, kind) => E(page, async (k) => {
  const url = document.querySelector('#editorRoot').dataset.exportUrl;
  if (k === 'img') { const i = new Image(); i.src = url; await i.decode(); return { w: i.naturalWidth, h: i.naturalHeight }; }
  const el = document.createElement(k); el.src = url; el.preload = 'metadata';
  await new Promise((r, j) => { el.onloadedmetadata = r; el.onerror = () => j(new Error('не открылся')); });
  return { w: el.videoWidth || 0, h: el.videoHeight || 0, d: el.duration };
}, kind);

test('настройки экспорта: окно над кнопкой; WEBM, 720p, 25 к/с - на кнопке «Экспорт WEBM», ниже готовый размер; после перезагрузки - то же', async ({ page }) => {
  const errors = await load(page);
  await expect(page.locator('#edExport')).toHaveText('Экспорт MP4');
  await page.click('#edExportOpts');
  const box = page.locator('#edExportBox');
  await expect(box).toBeVisible();
  const [b, btn] = [await box.boundingBox(), await page.locator('#edExportOpts').boundingBox()];
  expect(b.y + b.height).toBeLessThanOrEqual(btn.y);
  expect(b.x + b.width).toBeLessThanOrEqual(1600 - 8);
  await opts(page, { edExportFormat: 'webm', edExportRes: 720, edExportFps: 25 });
  await expect(box).toBeVisible();
  await expect(page.locator('#edExport')).toHaveText('Экспорт WEBM');
  await expect(page.locator('#edExportSum')).toHaveText('Готовое видео: 1280×720, 25 к/с, WEBM');
  await opts(page, { edExportRes: 2160 });
  await expect(page.locator('#edExportSum')).toHaveText('Готовое видео: 3840×2160, 25 к/с, WEBM');
  await opts(page, { edExportFormat: 'mp3' });
  await expect(page.locator('#edExportRes')).toHaveCount(0);
  await expect(page.locator('#edExportSum')).toHaveText('Только звук, MP3');
  await opts(page, { edExportFormat: 'webm', edExportRes: 720 });
  await page.mouse.click(5, 5);
  await expect(box).toBeHidden();
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page.locator('#edExport')).toHaveText('Экспорт WEBM');
  expect(errors).toEqual([]);
});

test('экспорт в браузере: WEBM 1080p, GIF и MP3 собираются - размер и длина те, что обещаны', async ({ page }) => {
  test.setTimeout(400000);
  await load(page);
  for (const [o, kind, check] of [
    // 1080p - не размер проекта (1280×720): закон видит, что «Разрешение» дошло до сборки
    [{ edExportFormat: 'webm', edExportRes: 1080 }, 'video', (m) => { expect([m.w, m.h]).toEqual([1920, 1080]); expect(Math.abs(m.d - 3)).toBeLessThan(0.3); }],
    [{ edExportFormat: 'gif' }, 'img', (m) => expect([m.w, m.h]).toEqual([854, 480])],
    [{ edExportFormat: 'mp3' }, 'audio', (m) => expect(Math.abs(m.d - 3)).toBeLessThan(0.3)],
  ]) {
    await opts(page, o);
    await page.mouse.click(5, 5);
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${o.edExportFormat}$`));
    check(await media(page, kind));
  }
});

test('«Остановить экспорт»: файла нет, сообщение, кнопка снова «Экспорт MP4»; следующий экспорт собирается', async ({ page }) => {
  test.setTimeout(300000);
  await load(page);
  await opts(page, { edExportRes: 2160, edExportFps: 60 });
  await page.mouse.click(5, 5);
  let downloads = 0;
  page.on('download', () => { downloads++; });
  await page.click('#edExport');
  await expect(page.locator('#edExportCancel')).toBeVisible();
  await expect(page.locator('#edExportOpts')).toBeHidden();
  // остановка, когда ffmpeg уже считает (есть ход): остановить должен сам ffmpeg, не только проверка до запуска
  await page.waitForFunction(() => Number(document.querySelector('#editorRoot').dataset.exportProgress) > 0, null, { timeout: 120000 });
  await page.click('#edExportCancel');
  await expect(page.locator('#toast')).toHaveText('Экспорт остановлен', { timeout: 30000 });
  await expect(page.locator('#edExport')).toHaveText('Экспорт MP4');
  await expect(page.locator('#edExport')).toBeEnabled();
  await expect(page.locator('#edExportCancel')).toBeHidden();
  expect(downloads).toBe(0);
  // сбой ffmpeg.wasm (VP9 в этой сборке падает) не ломает следующие запуски: экземпляр начинается заново
  await E(page, async () => { const { ffmpegRun } = await import('/app/ffmpeg-web.js'); try { await ffmpegRun([], ['-f', 'lavfi', '-i', 'testsrc2=s=320x240:d=1', '-c:v', 'libvpx-vp9', 'x.webm'], 'x.webm'); } catch { /* ждём сбой */ } });
  await opts(page, { edExportRes: 'project', edExportFps: 30 });
  await page.mouse.click(5, 5);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  expect(fs.statSync(await download.path()).size).toBeGreaterThan(2000);
});
