// UI/UX FormatBox (задание 79, П-677) - законы вида и удобства: «меньше движения» в системе гасит переходы;
// Esc закрывает окна стикеров и настроек экспорта (фокус - на их кнопку); узкое окно: свойства редактора не длиннее
// полэкрана, шкала рядом; карточка видеоредактора на главной говорит, что он умеет сейчас
import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
const dur = (page) => E(page, () => getComputedStyle(document.querySelector('#edAddMedia')).transitionDuration.split(',').map((s) => parseFloat(s)).reduce((a, b) => Math.max(a, b), 0));

test('«меньше движения»: переходы кнопок гаснут; без него - плавные', async ({ page }) => {
  await openApp(page, { query: 'view=editor' });
  expect(await dur(page)).toBeGreaterThanOrEqual(0.1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await dur(page)).toBeLessThan(0.01);
});

test('Esc закрывает окно стикеров и окно настроек экспорта, фокус возвращается на их кнопку', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4']);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  for (const [btn, box] of [['#edAddSticker', '#edStickers'], ['#edExportOpts', '#edExportBox']]) {
    await page.click(btn);
    await expect(page.locator(box)).toBeVisible();
    // фокус внутри окна (как после Tab): иначе он и так остаётся на кнопке после щелчка, и закон не видит возврата
    await page.locator(`${box} button, ${box} input, ${box} select, ${box} [tabindex]`).first().focus();
    expect(await E(page, (b) => document.querySelector(b).contains(document.activeElement), box)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator(box)).toBeHidden();
    await expect(page.locator(btn)).toBeFocused();
    await expect(page.locator(btn)).toHaveAttribute('aria-expanded', 'false');
  }
  expect(await E(page, () => window.formatboxApp.editor.project.video.length)).toBe(1);
});

test('узкое окно 760: свойства выбранного клипа не длиннее полэкрана, дорожки сразу под ними', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 900 });
  await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4']);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await E(page, () => { const e = window.formatboxApp.editor; e.select('video', e.project.video[0].id); });
  const r = await E(page, () => ({ insp: document.querySelector('#edInsp').getBoundingClientRect().height, scroll: document.querySelector('#edInsp').scrollHeight, h: innerHeight }));
  expect(r.insp).toBeLessThanOrEqual(r.h * 0.46 + 2);
  expect(r.scroll).toBeGreaterThan(r.insp);          // длинные свойства прокручиваются внутри
});

test('главная: карточка видеоредактора называет то, что он умеет (ключевые кадры, 4K)', async ({ page }) => {
  await openApp(page, { menu: true });
  const text = await page.locator('body').innerText();
  expect(text).toContain('ключевые кадры');
  expect(text).toContain('до 4K');
});

test('первое открытие редактора: в пустом кадре - что делать и главные клавиши', async ({ page }) => {
  await openApp(page, { query: 'view=editor' });
  await expect(page.locator('#edEmpty')).toBeVisible();
  const hint = await page.locator('#edKeysHint').textContent();
  for (const k of ['пробел', 'S', 'Delete', 'Ctrl+Z', 'J/K/L']) expect(hint).toContain(k);
  await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4']);
  await expect(page.locator('#edEmpty')).toBeHidden();
});
