import { test, expect, _electron as electron } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Собранная программа (win-unpacked\FormatBox.exe из npm run dist): 20 запусков подряд без видимого окна -
// стартует, главный экран готов, окно прозрачно и без фокуса, закрывается. Путь - FB_EXE (иначе пропуск).
const EXE = process.env.FB_EXE;
test.skip(!EXE, 'FB_EXE не задан: проверка собранной программы идёт только после сборки');

test('собранная программа: 20 запусков подряд, окно невидимо, главный экран готов, память окна не растёт', async () => {
  test.setTimeout(600000);
  const heaps = [];
  for (let i = 0; i < 20; i++) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-exe-'));
    const app = await electron.launch({ executablePath: EXE, args: ['--no-sandbox'], env: { ...process.env, FORMATBOX_HIDDEN: '1', FORMATBOX_USER_DATA: dir } });
    const page = await app.firstWindow();
    await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
    expect(await page.locator('#menu .mode').count()).toBe(3);
    expect(await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return [w.getOpacity(), w.isFocused()]; })).toEqual([0, false]);
    heaps.push(await page.evaluate(() => performance.memory?.usedJSHeapSize || 0));
    await app.close();
  }
  const first = heaps.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
  const last = heaps.slice(-5).reduce((a, b) => a + b, 0) / 5;
  expect(last).toBeLessThan(first * 1.5 + 5e6);
});
