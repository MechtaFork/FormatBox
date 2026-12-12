// Видеоредактор, этап 6 (текст) - законы окна: шаблон «Субтитры» кладёт тёмную подложку; появление «Вверх» - в
// начале подпись ниже и бледнее, потом на месте; подпись тянется мышью (одна правка); кнопки стиля; экспорт с
// анимацией в браузере; галочки списков подписи с воздухом
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
async function load(page, { hideMain = false } = {}) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', [fixture('clip.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  if (hideMain) await page.locator('.ed-th.main .ed-tbtn.hidden').click();
  await E(page, () => { window.formatboxApp.editor.time = 0.5; });
  await page.click('#edAddText');
  await page.locator('#edTextInput').fill('ТЕКСТ');
  await page.locator('#edTextInput').dispatchEvent('change');
  await E(page, () => { const e = window.formatboxApp.editor; e.select('text', e.project.text[0].id); });
  return errors;
}
const sel = (page, label) => page.locator(`#edInsp .ed-field:has(> span:text-is("${label}")) select`);
const seek = (page, t) => E(page, (v) => { window.formatboxApp.editor.time = v; }, t);
// белые точки кадра (меньший из каналов - жёлтая рамка выбранного не считается): сколько, центр, самая яркая;
// и средняя яркость в прямоугольнике (доли)
const bright = (page) => E(page, () => {
  const cv = document.querySelector('#edCanvas'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0, sx = 0, sy = 0, mx = 0;
  for (let i = 0; i < d.length; i += 4) { const v = Math.min(d[i], d[i + 1], d[i + 2]); mx = Math.max(mx, v); if (v > 200) { n++; const p = i / 4; sx += p % cv.width; sy += Math.floor(p / cv.width); } }
  return { n, cx: n ? sx / n / cv.width : 0, cy: n ? sy / n / cv.height : 0, max: mx };
});
const meanIn = (page, r) => E(page, ([x0, y0, x1, y1]) => {
  const cv = document.querySelector('#edCanvas'); const g = cv.getContext('2d');
  const d = g.getImageData(Math.round(x0 * cv.width), Math.round(y0 * cv.height), Math.round((x1 - x0) * cv.width), Math.round((y1 - y0) * cv.height)).data;
  let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3;
}, r);

test('шаблон «Субтитры»: под подписью тёмная подложка, шрифт и размер шаблона; текст и время те же', async ({ page }) => {
  const errors = await load(page);
  await seek(page, 1);
  await page.waitForTimeout(300);
  // полоса над буквами подписи «Снизу» размера 44 (центр 0,883 кадра, буквы от 0,853): у подложки там поле, букв нет
  const band = [0.45, 0.826, 0.55, 0.846];
  await expect.poll(() => meanIn(page, band), { timeout: 10000 }).toBeGreaterThan(70);
  const m0 = await meanIn(page, band);
  await sel(page, 'Шаблон').selectOption('subtitle');
  const x = await E(page, () => window.formatboxApp.editor.project.text[0]);
  expect([x.text, x.start, x.font, x.size, x.bg?.alpha]).toEqual(['ТЕКСТ', 0.5, 'sans', 44, 60]);
  await page.waitForTimeout(200);
  expect(await meanIn(page, band)).toBeLessThan(m0 * 0.6);
  expect(errors).toEqual([]);
});

test('появление «Вверх»: в начале подпись ниже и бледнее, после появления - на месте; исчезновение «Затухание» гасит к концу', async ({ page }) => {
  await load(page, { hideMain: true });
  await sel(page, 'Появление').selectOption('slideUp');
  await sel(page, 'Исчезновение').selectOption('fade');
  const x = await E(page, () => window.formatboxApp.editor.project.text[0]);
  expect(x.anim).toEqual({ in: { type: 'slideUp', d: 0.5 }, out: { type: 'fade', d: 0.5 } });
  await seek(page, x.start + 1.2);
  const mid = await bright(page);
  expect(mid.n).toBeGreaterThan(200);
  await seek(page, x.start + 0.15);
  const early = await bright(page);
  expect(early.max).toBeLessThan(mid.max);
  expect(early.n === 0 || early.cy > mid.cy + 0.01).toBe(true);
  await seek(page, x.end - 0.1);
  expect((await bright(page)).max).toBeLessThan(mid.max * 0.5);
});

test('подпись тянется мышью в просмотре: место меняется на сдвиг, одна правка; колёсико - размер; кнопки «Жирный», «Влево»', async ({ page }) => {
  await load(page);
  await seek(page, 1);
  const b = await page.locator('#edCanvas').boundingBox();
  const c0 = await E(page, () => { const x = window.formatboxApp.editor.project.text[0]; return x; });
  const past = await E(page, () => window.formatboxApp.editor.history.past.length);
  // подпись «Снизу»: её центр около 0,88 по высоте
  await page.mouse.move(b.x + 0.5 * b.width, b.y + 0.88 * b.height);
  await page.mouse.down();
  await page.mouse.move(b.x + 0.3 * b.width, b.y + 0.5 * b.height, { steps: 8 });
  await page.mouse.up();
  const x = await E(page, () => window.formatboxApp.editor.project.text[0]);
  expect(x.x).toBeCloseTo(0.3, 1);
  expect(x.y).toBeGreaterThan(0.45);
  expect(x.y).toBeLessThan(0.56);
  expect(await E(page, () => window.formatboxApp.editor.history.past.length)).toBe(past + 1);
  await page.mouse.move(b.x + 0.3 * b.width, b.y + x.y * b.height);
  await page.mouse.wheel(0, -100);
  expect(await E(page, () => window.formatboxApp.editor.project.text[0].size)).toBeGreaterThan(c0.size);
  await page.locator('#edInsp [data-act="ed.bold"]').click();
  await page.locator('#edInsp [data-act="ed.align.left"]').click();
  const y = await E(page, () => window.formatboxApp.editor.project.text[0]);
  expect([y.bold, y.align]).toEqual([false, 'left']);
  await expect(page.locator('#edInsp [data-act="ed.align.left"]')).toHaveAttribute('aria-pressed', 'true');
  const ow = page.locator('#edInsp .ed-field[data-prop="outlineW"] input');
  await ow.fill('0'); await ow.dispatchEvent('change');
  expect(await E(page, () => window.formatboxApp.editor.project.text[0].outline)).toBeNull();
});

test('экспорт в браузере (ffmpeg.wasm) с анимацией подписи: в начале подпись бледная, в середине яркая', async ({ page }) => {
  test.setTimeout(300000);
  await load(page, { hideMain: true });
  await sel(page, 'Появление').selectOption('fade');
  const x = await E(page, () => window.formatboxApp.editor.project.text[0]);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  const got = await E(page, async ([url, s]) => {
    const v = document.createElement('video');
    v.src = url; v.muted = true;
    await new Promise((r) => { v.onloadeddata = r; });
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180;
    const g = cv.getContext('2d');
    const max = async (t) => { await new Promise((r) => { v.onseeked = r; v.currentTime = t; }); g.drawImage(v, 0, 0, 320, 180); const d = g.getImageData(0, 0, 320, 180).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i]); return m; };
    return [await max(s + 0.08), await max(s + 1.5)];
  }, [await E(page, () => document.querySelector('#editorRoot').dataset.exportUrl), x.start]);
  expect(got[1]).toBeGreaterThan(200);
  expect(got[0]).toBeLessThan(got[1] * 0.6);
});

test('галочки списков подписи (шаблон, шрифт, место, анимации): 13-15 px от края (П-696), >= 8 px от текста', async ({ page }) => {
  await load(page);
  const list = await page.evaluate(() => [...document.querySelectorAll('#edInsp .dd-btn')].filter((b) => b.getClientRects().length).map((b) => {
    const r = b.getBoundingClientRect(), ch = b.querySelector('.chev').getBoundingClientRect(), v = b.querySelector('.v').getBoundingClientRect();
    return { right: r.right - ch.right - parseFloat(getComputedStyle(b).borderRightWidth), gap: ch.left - v.right };
  }));
  expect(list.length).toBeGreaterThanOrEqual(5);
  for (const a of list) { expect(a.right).toBeGreaterThanOrEqual(13); expect(a.right).toBeLessThanOrEqual(15); expect(a.gap).toBeGreaterThanOrEqual(8); }
});
