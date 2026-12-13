import { test, expect } from '@playwright/test';
import { openApp, addFiles, selectJob } from './helpers.js';

// Законы вида по замечаниям главной к макету 18.11 (п.1-10). Каждый сначала был красным.
const PHONE = { width: 360, height: 780 };
const WIDE = { width: 1920, height: 1080 };

// 1. Фон без шва: при настоящей прокрутке длинной страницы в полосе у края нет скачка яркости
test('фон без шва по всей высоте документа (360, прокрутка сверху донизу)', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openApp(page, { theme: 'brand-dark' });
  await addFiles(page, 'clip.mp4', 'photo.jpg', 'tone.wav');
  await selectJob(page, 1);
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(H).toBeGreaterThan(PHONE.height * 1.5);
  for (const f of [0, 0.5, 1]) {
    await page.evaluate((y) => scrollTo(0, y), Math.round((H - PHONE.height) * f));
    await page.waitForTimeout(150);
    const png = (await page.screenshot()).toString('base64');
    const jump = await page.evaluate(async (png) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const cx = c.getContext('2d'); cx.drawImage(img, 0, 0);
      const d = cx.getImageData(2, 0, 1, img.height).data;
      let max = 0;
      for (let y = 1; y < img.height; y++) {
        const a = d[(y - 1) * 4] + d[(y - 1) * 4 + 1] + d[(y - 1) * 4 + 2];
        const b = d[y * 4] + d[y * 4 + 1] + d[y * 4 + 2];
        max = Math.max(max, Math.abs(a - b) / 3);
      }
      return max;
    }, png);
    expect(jump, `скачок яркости у края при прокрутке ${f}`).toBeLessThan(10);
  }
});

// 2. Нет системных элементов в настройках файла и в редакторе
async function systemBits(page) {
  return page.evaluate(() => {
    const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only, [hidden]');
    const bad = [];
    for (const e of document.querySelectorAll('fieldset, legend, details, summary, video[controls], audio[controls], input[type="color"]')) if (vis(e)) bad.push(e.tagName.toLowerCase() + (e.type ? `[${e.type}]` : ''));
    for (const e of document.querySelectorAll('input[type="checkbox"], input[type="range"]')) if (vis(e) && getComputedStyle(e).appearance !== 'none') bad.push(`${e.type} ${e.id}`);
    for (const e of document.querySelectorAll('select')) if (vis(e) && !e.classList.contains('sr-only')) bad.push(`select ${e.id}`);
    return bad;
  });
}

for (const theme of ['brand-dark', 'cotton']) {
  test(`нет системных элементов: флажки, рамки групп, details, плеер, выбор цвета (${theme})`, async ({ page }) => {
    await page.setViewportSize(WIDE);
    await openApp(page, { theme });
    await addFiles(page, 'photo.jpg', 'clip.mp4', 'tone.wav');
    for (const i of [0, 1, 2]) { await selectJob(page, i); await page.waitForTimeout(250); expect(await systemBits(page), `файл ${i}`).toEqual([]); }
    await page.click('#tabEditor');
    await page.setInputFiles('#edFile', [`tests/fixtures/clip.mp4`]);
    await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
    await page.click('#edAddText');
    expect(await systemBits(page), 'редактор').toEqual([]);
  });
}

// Пустые поля чисел - с подсказкой
test('у пустых полей чисел есть подсказка (placeholder)', async ({ page }) => {
  await openApp(page);
  await addFiles(page, 'photo.jpg');
  await selectJob(page, 0);
  const empty = await page.evaluate(() => [...document.querySelectorAll('#panelBody input[type="number"], #panelBody input[type="text"]')].filter((i) => !i.value && !i.placeholder).map((i) => i.id));
  expect(empty).toEqual([]);
});

// 3. 1920: предпросмотр слева, поля справа
test('1920: предпросмотр слева, поля справа рядом с ним', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await openApp(page);
  await addFiles(page, 'photo.jpg');
  await selectJob(page, 0);
  await page.waitForSelector('#previewSize');
  const r = await page.evaluate(() => {
    const p = document.querySelector('#preview').getBoundingClientRect();
    const fields = [...document.querySelectorAll('#panelBody .field:not(.sr-only)')].map((f) => f.getBoundingClientRect());
    return { pRight: p.right, pTop: p.top, pBottom: p.bottom, left: Math.min(...fields.map((f) => f.left)), first: Math.min(...fields.map((f) => f.top)), cols: new Set(fields.map((f) => Math.round(f.left))).size };
  });
  expect(r.left).toBeGreaterThanOrEqual(r.pRight);
  expect(r.first).toBeLessThan(r.pBottom);
  expect(r.cols).toBeGreaterThanOrEqual(2);
});

// 4. Всплывающее окно - внутри окна с отступом >= 20 px и не шире страницы
for (const size of [WIDE, { width: 1280, height: 800 }, { width: 700, height: 800 }]) {
  test(`список форматов внутри окна с отступом >= 20 px (${size.width})`, async ({ page }) => {
    await page.setViewportSize(size);
    await openApp(page);
    await addFiles(page, 'clip.mp4', 'tone.wav');   // у видео и звука есть общие цели - видна и «Всё в»
    for (const sel of ['#queue .job >> nth=0 >> .job-to', '#queue .job >> nth=1 >> .job-to', '#allTo']) {
      await page.locator(sel).click();
      const r = await page.evaluate(() => {
        const p = document.querySelector('.pop').getBoundingClientRect();
        const v = document.querySelector('#viewConvert').getBoundingClientRect();
        return { left: p.left, right: p.right, top: p.top, bottom: p.bottom, vl: v.left, vr: v.right };
      });
      expect(r.left).toBeGreaterThanOrEqual(Math.max(20, r.vl) - 0.5);
      expect(r.right).toBeLessThanOrEqual(Math.min(size.width - 20, r.vr) + 0.5);
      expect(r.top).toBeGreaterThanOrEqual(20);
      expect(r.bottom).toBeLessThanOrEqual(size.height - 20);
      await page.keyboard.press('Escape');
    }
  });
}

// 6. 360: состояние одной строкой, × в правом верхнем углу строки
test('360: строка файла - состояние не рвётся, × в правом верхнем углу', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openApp(page);
  await addFiles(page, 'clip.mp4', 'photo.jpg', 'tone.wav');
  const rows = await page.evaluate(() => [...document.querySelectorAll('#queue .job')].map((li) => {
    const r = li.getBoundingClientRect();
    const x = li.querySelector('.job-remove').getBoundingClientRect();
    const st = li.querySelector('.state');
    return { lines: st.getClientRects().length, top: x.top - r.top, right: r.right - x.right };
  }));
  for (const r of rows) {
    expect(r.lines).toBe(1);
    expect(r.top).toBeLessThanOrEqual(20);
    expect(r.right).toBeLessThanOrEqual(20);
  }
});

// 7. 360: карточки инструментов строкой, невысокие
test('360: карточка инструмента не выше 100 px', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openApp(page, { query: 'view=tools' });
  const hs = await page.evaluate(() => [...document.querySelectorAll('.tool-card')].map((c) => c.getBoundingClientRect().height));
  expect(hs.length).toBeGreaterThan(10);
  expect(Math.max(...hs)).toBeLessThanOrEqual(100);
});

// 8. Редактор: «Кадр» рядом с 16:9, метки шкалы не слипаются, масштаб и прокрутка дорожек
for (const size of [WIDE, PHONE]) {
  test(`редактор ${size.width}: «Кадр» рядом с кнопками, метки шкалы не налезают, масштаб растягивает`, async ({ page }) => {
    await page.setViewportSize(size);
    await openApp(page, { query: 'view=editor' });
    await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4', 'tests/fixtures/photo.jpg']);
    await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 2);
    const r = await page.evaluate(() => {
      const lab = document.querySelector('[data-t="ed.aspect"]').getBoundingClientRect();
      const seg = (document.querySelector('#edAspect').closest('.dd') || document.querySelector('#edAspect')).getBoundingClientRect();
      const marks = [...document.querySelectorAll('#edRuler span')].map((m) => m.getBoundingClientRect());
      let overlap = 0;
      // метки с воздухом: между соседними не меньше 28 px (0:00.5 через 50 px сливались - главная 18.11)
      for (let i = 1; i < marks.length; i++) if (marks[i].left < marks[i - 1].right + 28) overlap++;
      return { sameLine: Math.abs((lab.top + lab.bottom) / 2 - (seg.top + seg.bottom) / 2) < 6, gap: seg.left - lab.right, overlap, clipW: document.querySelector('.ed-clip.video').getBoundingClientRect().width };
    });
    expect(r.sameLine).toBe(true);
    expect(r.gap).toBeLessThanOrEqual(16);
    expect(r.overlap).toBe(0);
    await page.click('#edZoomIn');
    await page.click('#edZoomIn');
    const w2 = await page.evaluate(() => document.querySelector('.ed-clip.video').getBoundingClientRect().width);
    expect(w2).toBeGreaterThan(r.clipW * 1.5);
    const scrolls = await page.evaluate(() => { const s = document.querySelector('.ed-scroll'); return s.scrollWidth > s.clientWidth; });
    expect(scrolls).toBe(true);
  });
}

// 9. 360 главный: «в [формат]» одной строкой
test('360 главный экран: «в» и кнопка формата на одной строке', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openApp(page, { menu: true, query: 'manual=1' });
  const r = await page.evaluate(() => {
    const line = document.querySelector('#menu .convert-line');
    const into = [...line.querySelectorAll('span')].find((s) => s.dataset.i18n === 'home.into').getBoundingClientRect();
    const btn = line.querySelector('#homeToSlot .fmt-btn').getBoundingClientRect();
    return Math.abs((into.top + into.bottom) / 2 - (btn.top + btn.bottom) / 2);
  });
  expect(r).toBeLessThan(8);
});

// 10. Светлая тема: поля светлее панели и с заметной рамкой
test('светлая тема: поля ввода не темнее панели, рамка видна', async ({ page }) => {
  await openApp(page, { theme: 'cotton' });
  await addFiles(page, 'photo.jpg');
  await selectJob(page, 0);
  const r = await page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d');
    const rgb = (css) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1, 1); ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = (c) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const base = getComputedStyle(document.querySelector('.job-settings')).backgroundColor;
    const out = [];
    for (const e of document.querySelectorAll('#panelBody input[type="number"], #panelBody .dd-btn')) {
      const cs = getComputedStyle(e);
      out.push({ bg: lum(rgb(cs.backgroundColor)), panel: lum(rgb(base)), border: lum(rgb(cs.borderTopColor)) });
    }
    return out;
  });
  expect(r.length).toBeGreaterThan(2);
  for (const x of r) {
    // П-705: у «Хлопка» панель #fcfcfc почти белая - поле белое не темнее панели, отличие даёт рамка (ниже)
    expect(x.bg).toBeGreaterThanOrEqual(x.panel - 0.001);
    expect((x.bg + 0.05) / (x.border + 0.05)).toBeGreaterThan(1.35);
  }
});

// 11. Мелочи 18.11 (главная): «Экспорт MP4» один на второй строке, цвета подписи переносом, линия времени на подписях
// шкалы. Законы на 4 ширинах и обоих языках: кнопки проекта и экспорт всегда в одной строке (и с 1400 вся панель -
// одна строка), образцы цвета - одной строкой, линия времени начинается под шкалой.
for (const lang of ['ru', 'en']) {
  for (const size of [WIDE, { width: 1400, height: 900 }, { width: 1100, height: 800 }, { width: 1000, height: 700 }]) {
    test(`редактор ${lang} ${size.width}: экспорт не один в строке, цвета одной строкой, линия времени под шкалой`, async ({ page }) => {
      await page.setViewportSize(size);
      await openApp(page, { lang, query: 'view=editor' });
      await page.setInputFiles('#edFile', ['tests/fixtures/clip.mp4']);
      await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
      await page.click('#edAddText');
      await page.evaluate(() => { window.formatboxApp.editor.time = 0.5; });
      await page.waitForTimeout(200);
      const r = await page.evaluate(() => {
        const mid = (el) => { const b = el.getBoundingClientRect(); return Math.round((b.top + b.bottom) / 2); };
        const bar = [...document.querySelectorAll('.ed-bar button')].filter((b) => b.getClientRects().length);
        const rowOf = (el) => bar.filter((b) => Math.abs(mid(b) - mid(el)) < 6).length;
        // этап 6: у подписи четыре ряда образцов (цвет, обводка, тень, подложка) - каждый одной строкой
        const groups = [...document.querySelectorAll('#edInsp .swatches')].map((g) => [...g.querySelectorAll('.swatch')].map(mid));
        const head = document.querySelector('#edHead').getBoundingClientRect();
        const ruler = document.querySelector('#edRuler').getBoundingClientRect();
        return { exportRow: rowOf(document.querySelector('#edExport')), rows: new Set(bar.map(mid)).size,
          groups: groups.map((g) => [g.length, new Set(g).size]), headTop: head.top, rulerBottom: ruler.bottom };
      });
      expect(r.exportRow).toBeGreaterThanOrEqual(3);
      if (size.width >= 1400) expect(r.rows).toBe(1);
      expect(r.groups.length).toBe(4);
      for (const [n, rows] of r.groups) { expect(n).toBe(8); expect(rows).toBe(1); }
      expect(r.headTop).toBeGreaterThanOrEqual(r.rulerBottom);
    });
  }
}
