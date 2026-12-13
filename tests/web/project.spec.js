// Видеоредактор, этап 11 (проект) - законы окна: правка сама сохраняется через секунду; после перезагрузки пустой
// редактор предлагает недавний проект, щелчок открывает его; пропавшие файлы - в свойствах, «Найти файлы...»
// возвращает их по имени (и звук тоже)
import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);

test('автосохранение и недавние: правка сохраняется сама, после перезагрузки - «Недавние проекты», щелчок открывает; «Найти файлы...» возвращает клип и звук', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  await E(page, () => { localStorage.removeItem('fb.recent'); localStorage.removeItem('fb.autosave'); });
  await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4']);
  await page.setInputFiles('#edMusic', ['tests/fixtures/tone.wav']);
  await page.waitForFunction(() => window.formatboxApp.editor.project.audio.length === 1);
  await page.click('#edAddText');
  await expect.poll(() => E(page, () => document.querySelector('#editorRoot').dataset.autosaved || ''), { timeout: 5000 }).not.toBe('');
  const saved = await E(page, () => JSON.parse(localStorage.getItem('fb.autosave')));
  expect(saved.name).toBe('clip');
  expect(JSON.parse(saved.json).text.length).toBe(1);
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page.locator('#edEmpty')).toBeVisible();
  await expect(page.locator('#edRecent .ed-recent-item')).toHaveCount(1);
  await expect(page.locator('#edRecent .ed-recent-item')).toContainText('clip');
  await page.locator('#edRecent .ed-recent-item').click();
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.video.length)).toBe(1);
  expect(await E(page, () => window.formatboxApp.editor.project.text.length)).toBe(1);
  await expect(page.locator('#edEmpty')).toBeHidden();
  await E(page, () => window.formatboxApp.editor.select('video', -1));
  await expect(page.locator('#edMissing')).toContainText('clip.mp4');
  await expect(page.locator('#edMissing')).toContainText('tone.wav');
  await page.setInputFiles('#edRelinkFile', ['tests/fixtures/clip.mp4', 'tests/fixtures/tone.wav']);
  await expect.poll(() => E(page, () => [window.formatboxApp.editor.project.video[0].src, window.formatboxApp.editor.project.audio[0].src].every(Boolean))).toBe(true);
  await expect(page.locator('#edMissing')).toHaveCount(0);
  expect(errors).toEqual([]);
});
