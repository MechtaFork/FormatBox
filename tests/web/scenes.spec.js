// «Разрезать по сценам» в окне: клип из трёх планов (1,12 с, 1 с, 1 с - граница не на шаге выборки) -> три клипа,
// границы у 1,12 и 2,12 с (точность 0,06 с - без уточнения пополам было бы 0,13), одной
// правкой (Ctrl+Z возвращает один клип); у картинки кнопки нет.
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);

test('«Разрезать по сценам»: 3 плана -> 3 клипа с границами у 1,12 и 2,12 с, одной правкой; Ctrl+Z - снова один', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const errors = await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', [fixture('scenes.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await E(page, () => { const e = window.formatboxApp.editor; e.select('video', e.project.video[0].id); });
  await page.click('#edScenes');
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length > 1 || document.querySelector('#editorRoot').dataset.scenes !== undefined, null, { timeout: 60000 });
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 3, null, { timeout: 30000 });
  const cuts = (await E(page, () => document.querySelector('#editorRoot').dataset.scenes)).split(',').map(Number);
  expect(cuts.length).toBe(2);
  expect(Math.abs(cuts[0] - 1.12)).toBeLessThan(0.06);
  expect(Math.abs(cuts[1] - 2.12)).toBeLessThan(0.06);
  const v = await E(page, () => window.formatboxApp.editor.project.video.map((c) => [c.in, c.out]));
  expect(Math.abs(v[0][1] - cuts[0])).toBeLessThan(0.05);
  expect(Math.abs(v[2][0] - cuts[1])).toBeLessThan(0.05);
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  expect(errors).toEqual([]);
});

test('«Стабилизация»: кнопка клипа включает и выключает, пока включена - пояснение, что видно в готовом видео', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', [fixture('clip.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await E(page, () => { const e = window.formatboxApp.editor; e.select('video', e.project.video[0].id); });
  await expect(page.locator('#edStab')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#edStabNote')).toHaveCount(0);
  await page.click('#edStab');
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].stab)).toBe(true);
  await expect(page.locator('#edStab')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#edStabNote')).toContainText('в готовом видео');
  await page.click('#edStab');
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].stab)).toBe(false);
});
