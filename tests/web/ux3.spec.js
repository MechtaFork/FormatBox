// UI/UX П-677, заход 3: шапка в среднем и узком окне (ничего не падает на второй ряд, кроме вкладок; надписи вкладок
// целиком), очередь - видимая панель с краями ровно по зоне файлов, «Обрезать края» и «Кусок, секунды» - числа в ряд
// с подписью над полем.
import { test, expect } from '@playwright/test';
import { openApp, addFiles, selectJob } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);

const header = (page) => E(page, () => {
  const top = document.querySelector('.top').getBoundingClientRect();
  const vis = (e) => e && e.getClientRects().length && getComputedStyle(e).display !== 'none';
  const ctl = (sel) => { const s = document.querySelector(sel); const e = s?.closest('.dd') || s; return vis(e) ? e.getBoundingClientRect() : null; };
  const row = ['#brandBtn', '#themeBtn', '#langSel', '#helpBtn'].map((s) => [s, ctl(s)]).filter(([, r]) => r).map(([s, r]) => ({ s, top: Math.round(r.top), left: r.left, right: r.right }));
  const tabs = document.querySelector('.tabs').getBoundingClientRect();
  const btns = [...document.querySelectorAll('.tabs button')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, clip: b.scrollWidth - b.clientWidth, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
  const out = [...document.querySelector('.top').children].filter(vis).filter((e) => { const r = e.getBoundingClientRect(); return r.left < top.left - 0.5 || r.right > top.right + 0.5; }).map((e) => e.id || e.className);
  return { top: { left: top.left, right: top.right }, row, tabs: { left: tabs.left, right: tabs.right, top: tabs.top, bottom: tabs.bottom }, btns, out, docW: document.documentElement.scrollWidth, w: innerWidth };
});

for (const lang of ['ru', 'en']) {
  for (const w of [380, 480, 600, 761, 900, 1000, 1040, 1100, 1280, 1400]) {
    test(`шапка ${w} px (${lang}): кнопки шапки в одном ряду, вкладки целиком внутри своей полосы, ничего не вылезает`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await openApp(page, { lang });
      const h = await header(page);
      expect(h.out, 'вылезает за шапку').toEqual([]);
      expect(h.docW).toBeLessThanOrEqual(h.w);
      expect(new Set(h.row.map((r) => r.top)).size, JSON.stringify(h.row)).toBe(1);   // язык и «?» не падают на второй ряд
      expect(h.row.find((r) => r.s === '#helpBtn').right).toBeGreaterThan(h.top.right - 40);  // «?» - у правого края
      for (const b of h.btns) {
        expect(b.clip, `${b.t}: надпись обрезана`).toBeLessThanOrEqual(1);
        expect(b.left).toBeGreaterThanOrEqual(h.tabs.left - 0.5);
        expect(b.right).toBeLessThanOrEqual(h.tabs.right + 0.5);
        expect(b.bottom).toBeLessThanOrEqual(h.tabs.bottom + 0.5);
      }
    });
  }
}

for (const w of [1400, 900, 380]) {
  test(`очередь ${w} px: видимая панель, края ровно по зоне файлов`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await openApp(page, { theme: 'brand-dark' });
    await addFiles(page, 'photo.jpg', 'tone.wav');
    const r = await E(page, () => {
      const q = document.querySelector('#queueBox'); const d = document.querySelector('#drop');
      const a = q.getBoundingClientRect(); const b = d.getBoundingClientRect(); const cs = getComputedStyle(q);
      return { ql: a.left, qr: a.right, dl: b.left, dr: b.right, bg: cs.backgroundColor, border: parseFloat(cs.borderTopWidth) };
    });
    expect(Math.abs(r.ql - r.dl)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.qr - r.dr)).toBeLessThanOrEqual(1);
    expect(r.bg).not.toBe('rgba(0, 0, 0, 0)');          // панель видна - иначе её отступ выглядит как сдвиг списка
    expect(r.border).toBeGreaterThanOrEqual(1);
  });
}

const fieldsOf = (page, ids) => E(page, (ids) => ids.map((id) => {
  const i = document.querySelector(`#opt-${id}`); const l = document.querySelector(`label[for="opt-${id}"]`);
  const a = i.getBoundingClientRect(); const b = l.getBoundingClientRect();
  return { id, top: Math.round(a.top), w: a.width, left: a.left, right: a.right, lb: b.bottom, ll: b.left, lr: b.right };
}), ids);

for (const [w, rows] of [[1400, 1], [900, 1], [380, 2]]) {
  test(`«Обрезать края» ${w} px: четыре поля в ${rows} ряд(а), подпись над своим полем`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await openApp(page);
    await addFiles(page, 'photo.jpg');
    await selectJob(page, 0);
    const f = await fieldsOf(page, ['crop-left', 'crop-top', 'crop-right', 'crop-bottom']);
    expect(new Set(f.map((x) => x.top)).size, JSON.stringify(f)).toBe(rows);
    for (const x of f) {
      expect(x.w).toBeGreaterThanOrEqual(56);
      expect(x.lb).toBeLessThanOrEqual(x.top + 0.5);                  // подпись выше поля
      expect(x.ll).toBeGreaterThanOrEqual(x.left - 0.5);               // и над ним, а не в другом столбце
      expect(x.ll).toBeLessThan(x.right);
      expect(x.lr).toBeLessThanOrEqual(x.right + 0.5);                // подпись не залезает на соседний столбец
    }
  });
}

test('«Кусок, секунды» у видео: «с» и «по» в один ряд, подпись над полем', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await addFiles(page, 'clip.mp4');
  await selectJob(page, 0);
  const f = await fieldsOf(page, ['trimFrom', 'trimTo']);
  expect(f[0].top).toBe(f[1].top);
  for (const x of f) { expect(x.lb).toBeLessThanOrEqual(x.top + 0.5); expect(x.lr).toBeLessThanOrEqual(x.right + 0.5); }
});

for (const [theme, scheme] of [['brand-dark', 'dark'], ['emerald-glass', 'dark'], ['oled', 'dark'], ['sunset', 'dark'], ['cotton', 'light'], ['retro95', 'light'], ['mac84', 'light']]) {
  test(`полосы прокрутки в цвет темы ${theme}: схема ${scheme}, тонкие, свой цвет (не белые системные)`, async ({ page }) => {
    await openApp(page, { theme, query: 'view=photo' });
    const r = await E(page, () => { const cs = getComputedStyle(document.querySelector('#phInsp')); return { scheme: getComputedStyle(document.documentElement).colorScheme, w: cs.scrollbarWidth, c: cs.scrollbarColor }; });
    expect(r.scheme).toBe(scheme);
    expect(r.w).toBe('thin');
    expect(r.c).not.toBe('auto');
  });
}

test('ошибка в очереди - словами на языке окна, не сырым английским текстом браузера; сырой текст - в подсказке', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await page.setInputFiles('#fileInput', [{ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a png at all') }]);
  await expect(page.locator('#queue .job')).toHaveCount(1);
  await page.click('#startAll');
  await page.waitForFunction(() => window.formatboxApp.jobs[0].state === 'failed', null, { timeout: 60000 });
  const meta = page.locator('#queue .job .meta span').first();
  await expect(meta).toContainText('повреждён');
  expect(await meta.textContent()).not.toMatch(/[A-Za-z]{4,}/);
  expect((await meta.getAttribute('title')).length).toBeGreaterThan(3);
});

test('телефон 380: в строке готового файла сведения не ломаются в столбик (не больше 3 строк), крестик в углу, кнопки рядом снизу', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 900 });
  await openApp(page);
  await addFiles(page, 'note.md', 'tone.wav');
  await page.click('#startAll');
  await page.waitForFunction(() => window.formatboxApp.jobs.every((j) => j.state === 'done'), null, { timeout: 60000 });
  const r = await E(page, () => [...document.querySelectorAll('#queue .job')].map((j) => {
    const R = (s) => j.querySelector(s).getBoundingClientRect();
    const meta = j.querySelector('.meta'); const lh = parseFloat(getComputedStyle(meta).lineHeight) || 18;
    return { card: j.getBoundingClientRect().toJSON(), metaH: R('.meta').height, lh, x: R('.job-remove').toJSON(), conv: R('.j-conv').toJSON(), save: R('.acts a.save, .acts .primary').toJSON() };
  }));
  for (const j of r) {
    expect(j.metaH, 'сведения в столбик').toBeLessThanOrEqual(j.lh * 3.3);
    expect(j.card.right - j.x.right).toBeLessThanOrEqual(24);
    expect(j.x.top - j.card.top).toBeLessThanOrEqual(24);
    expect(j.save.top).toBeGreaterThanOrEqual(j.conv.bottom - 1);      // кнопки - рядом под форматом
  }
});

test('настройки без полей (документ в PDF): одна строка словами во всю ширину, а не пустое место', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await addFiles(page, 'note.md');
  await selectJob(page, 0);
  const p = page.locator('.job-settings .no-settings');
  await expect(p).toContainText('нет настроек');
  const h = await p.evaluate((e) => e.getBoundingClientRect().height / (parseFloat(getComputedStyle(e).lineHeight) || 18));
  expect(h).toBeLessThan(1.6);
  await addFiles(page, 'photo.jpg');
  await selectJob(page, 1);
  await expect(page.locator('.job-settings .no-settings')).toHaveCount(0);
});
