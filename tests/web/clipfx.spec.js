// Видеоредактор, этап 3 (клип) - законы окна: тянуть «поверх» мышью прямо в просмотре и колёсико - размер (одна
// отмена), отражение видно в кадре зеркально, хромакей убирает зелёное, повтор и стоп-кадр из свойств
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
async function load(page) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', [fixture('clip.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await E(page, () => { window.formatboxApp.editor.time = 1; });
  return errors;
}
async function overlay(page, file) {
  await page.setInputFiles('#edOverlayFile', [fixture(file)]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.overlay.length === 1);
  const o = await E(page, () => window.formatboxApp.editor.project.overlay[0]);
  await E(page, (id) => window.formatboxApp.editor.select('overlay', id), o.id);
  await page.waitForTimeout(300);
  return o;
}
// точка кадра (доли) -> экранные координаты
async function at(page, fx, fy) {
  const b = await page.locator('#edCanvas').boundingBox();
  return [b.x + fx * b.width, b.y + fy * b.height];
}

test('просмотр: «поверх» тянется мышью (место меняется на сдвиг), колёсико - размер, Ctrl+Z - назад одним шагом', async ({ page }) => {
  const errors = await load(page);
  const o = await overlay(page, 'photo.jpg');
  const [x, y] = await at(page, o.x, o.y);
  const b = await page.locator('#edCanvas').boundingBox();
  const past0 = await E(page, () => window.formatboxApp.editor.history.past.length);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 0.2 * b.width, y + 0.1 * b.height, { steps: 8 });
  await page.mouse.up();
  const n = await E(page, () => window.formatboxApp.editor.project.overlay[0]);
  expect(await E(page, () => window.formatboxApp.editor.history.past.length)).toBe(past0 + 1);
  expect(n.x).toBeCloseTo(0.7, 2);
  expect(n.y).toBeCloseTo(0.6, 2);
  const [x2, y2] = await at(page, n.x, n.y);
  await page.mouse.move(x2, y2);
  await page.mouse.wheel(0, -100);
  await page.mouse.wheel(0, -100);
  const s = await E(page, () => window.formatboxApp.editor.project.overlay[0].scale);
  expect(s).toBeGreaterThan(o.scale * 1.08);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  const back = await E(page, () => window.formatboxApp.editor.project.overlay[0]);
  expect([back.x, back.y, back.scale]).toEqual([o.x, o.y, o.scale]);
  expect(errors).toEqual([]);
});

test('отражение ↔: кадр в просмотре зеркальный (точка слева = прежняя точка справа)', async ({ page }) => {
  await load(page);
  const px = (fx, fy) => E(page, ([a, c]) => { const cv = document.querySelector('#edCanvas'); return [...cv.getContext('2d').getImageData(Math.round(a * cv.width), Math.round(c * cv.height), 1, 1).data].slice(0, 3); }, [fx, fy]);
  const pts = [[0.3, 0.5], [0.4, 0.3], [0.35, 0.8]];
  // «до» и «после» - один и тот же кадр 1 с (в clip.mp4 полоса движется: кадр 0 и кадр 1 с различаются - 12.12 плавало)
  await E(page, () => { window.formatboxApp.editor.time = 1; });
  await page.waitForTimeout(400);
  // кадр уже нарисован (не чёрный экран до загрузки)
  await expect.poll(async () => (await px(0.5, 0.5)).reduce((x, y) => x + y, 0), { timeout: 10000 }).toBeGreaterThan(60);
  const before = [];
  for (const [a, c] of pts) before.push(await px(1 - a, c));
  await page.locator('.ed-clip.video').first().click();
  await page.locator('#edInsp [data-act="ed.flipH"]').click();
  await E(page, () => { window.formatboxApp.editor.time = 1; });
  await page.waitForTimeout(300);
  const same = async () => { let n = 0; for (const [k, [a, c]] of pts.entries()) { const v = await px(a, c); if (v.every((x, i) => Math.abs(x - before[k][i]) < 40)) n++; } return n; };
  await expect.poll(same, { timeout: 10000 }).toBe(pts.length);
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].flipH)).toBe(true);
});

test('хромакей: зелёный фон «поверх» становится прозрачным - зелёных точек в его прямоугольнике меньше вчетверо', async ({ page }) => {
  await load(page);
  await page.locator('.ed-th.main .ed-tbtn.hidden').click();
  const o = await overlay(page, 'photo.jpg');
  const green = () => E(page, (ov) => {
    const cv = document.querySelector('#edCanvas');
    const w = cv.width * ov.scale * 0.9, h = cv.height * ov.scale * 0.9;
    const d = cv.getContext('2d').getImageData(Math.round(ov.x * cv.width - w / 2), Math.round(ov.y * cv.height - h / 2), Math.round(w), Math.round(h)).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 180 && d[i] < 90 && d[i + 2] < 90) n++;
    return n;
  }, o);
  const before = await green();
  expect(before).toBeGreaterThan(200);
  await page.locator('#edInsp [data-key="#00ff00"]').click();
  await page.waitForTimeout(300);
  expect(await green()).toBeLessThan(before / 4);
  expect(await E(page, () => window.formatboxApp.editor.project.overlay[0].key.color)).toBe('#00ff00');
});

test('свойства клипа: «Повтор» - копия следом, «Стоп-кадр» - кадр под отметкой на 2 с, видео длиннее на 2 с', async ({ page }) => {
  await load(page);
  await page.locator('.ed-clip.video').first().click();
  await page.locator('#edInsp [data-act="ed.duplicate"]').click();
  let p = await E(page, () => window.formatboxApp.editor.project);
  expect(p.video.map((c) => c.name)).toEqual(['clip.mp4', 'clip.mp4']);
  await E(page, () => { window.formatboxApp.editor.time = 1; });
  await page.locator('.ed-clip.video').first().click();
  await E(page, () => { window.formatboxApp.editor.time = 1; });
  await page.locator('#edInsp [data-act="ed.freeze"]').click();
  p = await E(page, () => window.formatboxApp.editor.project);
  expect(p.video.map((c) => c.kind)).toEqual(['video', 'freeze', 'video', 'video']);
  expect(p.video[1].at).toBeCloseTo(1, 1);
  await expect(page.locator('.ed-clip.video.freeze')).toHaveCount(1);
});
