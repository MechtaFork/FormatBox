// Браузер, фоторедактор: ИИ-вырез и ИИ-увеличение - только в ПК-версии; здесь нет выбора вида выреза и галочки
// ИИ-увеличения, подсказка честно говорит про ПК-версию; «Убрать фон» по однотонному фону работает.
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';

test('браузер: ИИ-вырез и ИИ-увеличение - только в ПК-версии (подсказка), простой «Убрать фон» работает', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const errors = await openApp(page, { query: 'view=photo' });
  await page.setInputFiles('#phFile', [fixture('photo.jpg')]);
  await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.loaded === 'photo.jpg');
  await page.evaluate(() => window.formatboxApp.photo.setTab('retouch'));
  await expect(page.locator('#phCutMode')).toHaveCount(0);
  await expect(page.locator('#phPanel')).toContainText('в ПК-версии');
  await page.locator('#phCutout').check();
  expect((await page.evaluate(() => window.formatboxApp.photo.doc)).cutout).toBe(true);
  await page.evaluate(() => window.formatboxApp.photo.setTab('export'));
  await page.locator('#phLong').selectOption('x2');
  await expect(page.locator('#phUpAi')).toHaveCount(0);
  await expect(page.locator('#phAiJob')).toBeHidden();
  expect(errors).toEqual([]);
});
