// Видеоредактор, этап 7в (стикеры и фигуры) - законы окна: окно выбора над кнопкой, 22 стикера; выбранная фигура
// ложится «поверх» в отметку и видна в кадре своим цветом; цвет меняется у поставленной; проект сохраняется и
// открывается без поиска файла; экспорт со стикером в браузере собирается
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { openApp } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
async function load(page) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4']);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await E(page, () => { window.formatboxApp.editor.time = 0.5; });
  return errors;
}
// средний цвет в квадрате вокруг центра кадра (доли)
const mid = (page) => E(page, () => {
  const cv = document.querySelector('#edCanvas'); const g = cv.getContext('2d');
  const d = g.getImageData(Math.round(cv.width * 0.48), Math.round(cv.height * 0.47), Math.round(cv.width * 0.04), Math.round(cv.height * 0.06)).data;
  const s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) s[c] += d[i + c];
  return s.map((v) => Math.round(v / (d.length / 4)));
});
const near = (a, hex) => [1, 3, 5].every((o, i) => Math.abs(a[i] - parseInt(hex.slice(o, o + 2), 16)) < 30);

test('стикеры: окно над кнопкой; «Звезда» розовым - «поверх» в отметке, в центре кадра розовая; цвет меняется у поставленной; Esc-щелчок мимо закрывает окно', async ({ page }) => {
  const errors = await load(page);
  await page.click('#edAddSticker');
  const box = page.locator('#edStickers');
  await expect(box).toBeVisible();
  await expect(box.locator('.ed-stk')).toHaveCount(22);
  // окно ставится над кнопкой после раскладки - под нагрузкой ждём, пока встанет (прогон r2 13.12 мерил раньше)
  const btn = await page.locator('#edAddSticker').boundingBox();
  await expect.poll(async () => { const r = await box.boundingBox(); return r.y + r.height - btn.y; }).toBeLessThanOrEqual(0);
  const bb = await box.boundingBox();
  expect(bb.x).toBeGreaterThanOrEqual(0);
  expect(bb.x + bb.width).toBeLessThanOrEqual(1600);
  // щелчок мимо закрывает
  await page.mouse.click(5, 5);
  await expect(box).toBeHidden();
  await page.click('#edAddSticker');
  await box.locator('[data-sw="stickerPick"] .swatch[aria-label="#ff4d6d"]').click();
  await box.locator('.ed-stk[data-sticker="star"]').click();
  await expect(box).toBeHidden();
  // картинка стикера рисуется и читается не сразу
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.overlay.length)).toBe(1);
  const o = await E(page, () => window.formatboxApp.editor.project.overlay[0]);
  expect(o.name).toBe('sticker-star-ff4d6d.png');
  expect(o.start).toBeCloseTo(0.5, 2);
  expect(await E(page, () => window.formatboxApp.editor.selection)).toEqual([{ track: 'overlay', id: o.id }]);
  await expect.poll(() => mid(page).then((c) => near(c, '#ff4d6d')), { timeout: 5000 }).toBe(true);
  // цвет у поставленной
  await page.locator('#edInsp [data-sw="sticker"] .swatch[aria-label="#4cc9f0"]').click();
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.overlay[0].name)).toBe('sticker-star-4cc9f0.png');
  await expect.poll(() => mid(page).then((c) => near(c, '#4cc9f0')), { timeout: 5000 }).toBe(true);
  // смайл - без цвета фигуры
  await page.click('#edAddSticker');
  await box.locator('.ed-stk[data-sticker="e1f525"]').click();
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.overlay[1]?.name)).toBe('sticker-e1f525-emoji.png');
  await expect(page.locator('#edInsp [data-sw="sticker"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('проект со стикером: сохранить, открыть - стикер на месте без сообщения о пропавшем файле; экспорт в ffmpeg.wasm собирается', async ({ page }, testInfo) => {
  test.setTimeout(300000);
  await load(page);
  await page.click('#edAddSticker');
  await page.locator('#edStickers .ed-stk[data-sticker="heart"]').click();
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.overlay.length)).toBe(1);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#edSave')]);
  const file = testInfo.outputPath('p.fbproj');
  await dl.saveAs(file);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  expect(saved.overlay[0].name).toBe('sticker-heart-ffd60a.png');
  // открыть сохранённое в новом окне: видео надо выбрать заново (сообщение называет только его), стикер рисуется сам
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await page.setInputFiles('#edProj', file);
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.overlay[0]?.src ?? null)).not.toBeNull();
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].src)).toBeNull();
  const toast = await page.locator('#toast').textContent();
  expect(toast).toContain('clip.mp4');
  expect(toast).not.toContain('sticker');
  await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4']);
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.video[0].src)).not.toBeNull();
  await E(page, () => { window.formatboxApp.editor.time = 0.5; });
  await expect.poll(() => mid(page).then((c) => near(c, '#ffd60a')), { timeout: 5000 }).toBe(true);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
});
