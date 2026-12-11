import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

// Закон «текст не обрезан» (11.12, после мелочи 18.11 «подсказка обрезана»): ни у одного видимого элемента с
// собственным текстом содержимое не уходит за край, обрезанный overflow (кроме нарочного многоточия). Все экраны,
// оба языка, от телефона до 1920.
const VIEWS = { menu: 'manual=1', tools: 'view=tools', editor: 'view=editor', convert: '' };
for (const lang of ['ru', 'en']) {
  for (const size of [{ width: 1920, height: 1080 }, { width: 1280, height: 800 }, { width: 800, height: 600 }, { width: 360, height: 780 }]) {
    test(`текст не обрезан: ${lang} ${size.width}`, async ({ page }) => {
      await page.setViewportSize(size);
      const bad = [];
      for (const [view, query] of Object.entries(VIEWS)) {
        await openApp(page, { lang, menu: view === 'menu', query });
        if (view === 'menu') await page.evaluate(() => window.formatboxApp.menu.advance(3.3));
        if (view === 'editor') {
          await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4']);
          await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
          await page.click('#edAddText');
        }
        await page.waitForTimeout(200);
        bad.push(...(await page.evaluate((v) => {
          const out = [];
          for (const el of document.querySelectorAll('body *')) {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) continue;
            if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
            const x = el.scrollWidth > el.clientWidth + 1 && /hidden|clip/.test(cs.overflowX);
            const y = el.scrollHeight > el.clientHeight + 1 && /hidden|clip/.test(cs.overflowY);
            if ((x || y) && cs.textOverflow !== 'ellipsis') out.push(`${v}: ${el.tagName}.${el.className} «${el.textContent.trim().slice(0, 40)}»`);
          }
          return out;
        }, view)));
      }
      expect(bad).toEqual([]);
    });
  }
}
