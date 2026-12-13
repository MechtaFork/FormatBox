import { test, expect } from '@playwright/test';
import { openApp, addFiles, selectJob } from './helpers.js';

// Закон «у каждого окна и панели внутренний отступ >= 20 px до текста и полей» (Алексей 18.11 вечер: в «Текст в 3D»
// подписи стояли вплотную к левому краю окна). Меряем настоящие прямоугольники: текст (Range по текстовым узлам),
// поля, кнопки. Учитывается только то, что целиком видно внутри окна (прокрученное за край не считается).
export const PAD = 20;

export async function tightSpots(page, sel) {
  return page.evaluate(([sel, PAD]) => {
    const out = [];
    for (const box of document.querySelectorAll(sel)) {
      if (!box.getClientRects().length || getComputedStyle(box).visibility === 'hidden') continue;
      const b = box.getBoundingClientRect();
      const cs = getComputedStyle(box);
      const inner = { left: b.left + parseFloat(cs.borderLeftWidth), top: b.top + parseFloat(cs.borderTopWidth), right: b.right - parseFloat(cs.borderRightWidth), bottom: b.bottom - parseFloat(cs.borderBottomWidth) };
      const view = { left: Math.max(inner.left, 0), top: Math.max(inner.top, 0), right: Math.min(inner.right, innerWidth), bottom: Math.min(inner.bottom, innerHeight) };
      const rects = [];
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.trim()) continue;
        const host = n.parentElement;
        if (host.closest('option, script, style, [hidden], .sr-only') || !host.getClientRects().length) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        for (const q of r.getClientRects()) rects.push({ q, host, what: n.textContent.trim().slice(0, 30) });
      }
      for (const e of box.querySelectorAll('input:not([type="hidden"]), select, textarea, button, canvas, img, video, audio, progress')) {
        if (!e.getClientRects().length || e.closest('[hidden], .sr-only') || getComputedStyle(e).visibility === 'hidden' || +getComputedStyle(e).opacity === 0) continue;
        rects.push({ q: e.getBoundingClientRect(), host: e.parentElement, what: `<${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}>` });
      }
      // видимая часть: окно и все прокручиваемые/обрезающие предки между элементом и окном
      const clipOf = (el) => {
        let v = { ...view };
        for (let a = el; a && a !== box; a = a.parentElement) {
          const st = getComputedStyle(a);
          if (st.overflowX !== 'visible' || st.overflowY !== 'visible') {
            const ar = a.getBoundingClientRect();
            v = { left: Math.max(v.left, ar.left), top: Math.max(v.top, ar.top), right: Math.min(v.right, ar.right), bottom: Math.min(v.bottom, ar.bottom) };
          }
        }
        return v;
      };
      for (const { q, host, what } of rects) {
        if (q.width < 1 || q.height < 1) continue;
        const vis = clipOf(host);
        if (q.left < vis.left - 0.5 || q.right > vis.right + 0.5 || q.top < vis.top - 0.5 || q.bottom > vis.bottom + 0.5) continue;
        // только целиком видимое (не уехавшее прокруткой)
        if (q.left < view.left - 0.5 || q.right > view.right + 0.5 || q.top < view.top - 0.5 || q.bottom > view.bottom + 0.5) continue;
        const gaps = { left: q.left - inner.left, right: inner.right - q.right, top: q.top - inner.top, bottom: inner.bottom - q.bottom };
        for (const [side, g] of Object.entries(gaps)) {
          if (g < PAD - 0.5) out.push(`${box.id || box.className.split(' ')[0]}: «${what}» ${side} ${g.toFixed(1)} px`);
        }
      }
    }
    return [...new Set(out)];
  }, [sel, PAD]);
}

const SIZES = [{ width: 1920, height: 1080 }, { width: 360, height: 640 }];
for (const theme of ['brand-dark', 'cotton']) {
  for (const size of SIZES) {
    test(`окна с воздухом: «Текст в 3D» и справка - отступ >= ${PAD} px (${theme} ${size.width})`, async ({ page }) => {
      await page.setViewportSize(size);
      await openApp(page, { theme });
      await page.evaluate(() => document.getElementById('text3dDlg').showModal());
      expect(await tightSpots(page, '#text3dDlg')).toEqual([]);
      await page.keyboard.press('Escape');
      await page.evaluate(() => window.formatboxApp.openHelp());
      expect(await tightSpots(page, '#helpDlg')).toEqual([]);
    });

    test(`панели с воздухом: очередь и настройки файла - отступ >= ${PAD} px (${theme} ${size.width})`, async ({ page }) => {
      await page.setViewportSize(size);
      await openApp(page, { theme });
      await addFiles(page, 'photo.jpg', 'tone.wav');
      await selectJob(page, 0);
      expect(await tightSpots(page, '.surface, .queue, .panel')).toEqual([]);
    });
  }
}
