import { test, expect } from '@playwright/test';
import { openApp, addFiles, setOpt, runSelected, selectJob } from './helpers.js';

const THEMES = ['brand-dark', 'emerald-glass', 'sunset', 'ocean-glass', 'cotton', 'winter-night', 'oled', 'term-amber', 'mac84', 'retro95'];

// Контраст по WCAG: текст на непрозрачной основе темы (стекло поверх неё почти не меняет яркость)
async function contrasts(page) {
  return page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d');
    const rgb = (css) => { ctx.fillStyle = '#000'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1); const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; return { r, g, b, a: a / 255 }; };
    const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
    const lum = ({ r, g, b }) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    const base = rgb(v('--app-base'));
    const glass = over(rgb(v('--glass-bg')), base);
    return {
      text: ratio(over(rgb(v('--text')), glass), glass),
      dim: ratio(over(rgb(v('--text-dim')), glass), glass),
      primary: ratio(rgb(v('--on-accent')), rgb(v('--accent'))),
      danger: ratio(rgb(v('--danger')), glass),
      success: ratio(rgb(v('--success')), glass),
    };
  });
}

for (const theme of THEMES) {
  test(`тема ${theme}: применяется и читается (контраст текста >= 4.5, второстепенного >= 3)`, async ({ page }) => {
    const errors = await openApp(page, { theme });
    await expect(page.locator('#themeSel')).toHaveValue(theme);
    const c = await contrasts(page);
    expect(c.text).toBeGreaterThanOrEqual(4.5);
    expect(c.dim).toBeGreaterThanOrEqual(3);
    expect(c.primary).toBeGreaterThanOrEqual(3);
    expect(c.danger).toBeGreaterThanOrEqual(3);
    expect(c.success).toBeGreaterThanOrEqual(3);
    expect(errors).toEqual([]);
  });
}

test('переключение темы и языка запоминается', async ({ page }) => {
  await openApp(page, { lang: 'en' });
  await expect(page.locator('#addFiles')).toHaveText('Choose files');
  await page.selectOption('#langSel', 'ru');
  await expect(page.locator('#addFiles')).toHaveText('Выбрать файлы');
  await page.selectOption('#themeSel', 'cotton');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'cotton');
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'cotton');
  await expect(page.locator('#addFiles')).toHaveText('Выбрать файлы');
  await expect(page.locator('#themeSel option')).toHaveCount(10);
});

for (const theme of ['brand-dark', 'cotton']) {
  test(`узкое окно 380 px (${theme}): нет горизонтальной прокрутки, настройки под своим файлом`, async ({ page }) => {
    await page.setViewportSize({ width: 380, height: 760 });
    await openApp(page, { theme });
    await addFiles(page, 'clip.mp4', 'photo.jpg', 'tone.wav');
    for (const i of [0, 1, 2]) {
      await selectJob(page, i);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over).toBeLessThanOrEqual(0);
    }
    const q = await page.locator('#queue .job').nth(2).boundingBox();
    const p = await page.locator('#panel').boundingBox();
    expect(p.y).toBeGreaterThanOrEqual(q.y + q.height - 10);
    // 11.12: строка файла на телефоне - имя целиком (не «...»), формат своей строкой под именем, а не втиснут рядом
    const rows = await page.locator('#queue .job').evaluateAll((jobs) => jobs.map((j) => {
      const n = j.querySelector('.name'), c = j.querySelector('.j-conv');
      return { name: n.textContent, cut: n.scrollWidth - n.clientWidth, under: c.getBoundingClientRect().top - n.getBoundingClientRect().bottom, conv: c.scrollWidth - c.clientWidth };
    }));
    for (const r of rows) {
      expect(r.cut, `${r.name}: имя обрезано`).toBeLessThanOrEqual(1);
      expect(r.under, `${r.name}: формат не под именем`).toBeGreaterThanOrEqual(-1);
      expect(r.conv, `${r.name}: строка формата не влезает в свою колонку`).toBeLessThanOrEqual(1);
    }
    for (const sel of ['#addFiles', '#startAll', '#queue .job >> nth=0 >> .job-to']) {
      const b = await page.locator(sel).boundingBox();
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(380);
    }
  });
}

test('20 прогонов без роста памяти', async ({ page }) => {
  await openApp(page);
  const heap = async () => page.evaluate(async () => { for (let i = 0; i < 3; i++) { window.gc?.(); await new Promise((r) => setTimeout(r, 50)); } return performance.memory.usedJSHeapSize; });
  let base = 0;
  for (let n = 0; n < 20; n++) {
    await addFiles(page, 'photo.jpg');
    await setOpt(page, 'to', 'png');
    const jobs = await runSelected(page);
    expect(jobs.at(-1).state).toBe('done');
    const url = await page.evaluate(() => window.formatboxApp.jobs.at(-1).result.url);
    await page.click('#clearDone');
    expect(await page.evaluate((u) => fetch(u).then(() => 'alive', () => 'revoked'), url)).toBe('revoked');
    await expect(page.locator('#queue .job')).toHaveCount(0);
    if (n === 4) base = await heap();
  }
  const end = await heap();
  expect(end - base).toBeLessThan(8 * 1024 * 1024);
});

// С 18.11 склейка - в видеоредакторе: «Склеить видео» в «Инструментах» кладёт выбранные видео на дорожку,
// экспорт даёт MP4 длиной в сумму клипов (без переходов)
test('склейка двух видео через «Инструменты» -> видеоредактор -> экспорт MP4 длиной 6 с', async ({ page }) => {
  test.setTimeout(240000);
  await openApp(page);
  await addFiles(page, 'clip.mp4', 'clip.mp4');
  await page.locator('#queue .job').nth(0).click({ position: { x: 10, y: 10 } });
  await page.locator('#queue .job').nth(1).click({ position: { x: 10, y: 10 }, modifiers: ['Control'] });
  await page.click('#toolsBtn');
  await page.click('#toolJoin');
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 2);
  expect(await page.evaluate(() => window.formatboxApp.view)).toBe('editor');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 200000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toBe('clip-edit.mp4');
  const d = await page.evaluate(async (url) => {
    const v = document.createElement('video');
    v.src = url;
    await new Promise((r) => { v.onloadedmetadata = r; });
    return v.duration;
  }, await page.evaluate(() => document.querySelector('#editorRoot').dataset.exportUrl));
  expect(Math.abs(d - 6)).toBeLessThan(0.3);
});

// Закон вёрстки: элементы панели не налезают друг на друга, между рядами полей - зазор не меньше 4 px
async function overlaps(page) {
  return page.evaluate(() => {
    const boxes = [...document.querySelectorAll('#panelBody select, #panelBody input:not([type="checkbox"]), #panelBody button, #panelBody label')]
      .filter((e) => e.offsetParent && !e.closest('.sr-only'))
      .map((e) => ({ id: e.id || e.textContent.trim().slice(0, 20), r: e.getBoundingClientRect() }));
    const bad = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r, b = boxes[j].r;
        if (a.contains?.(b)) continue;
        const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ix > 0 && iy > 0 && !(a.left <= b.left && a.right >= b.right && a.top <= b.top && a.bottom >= b.bottom) && !(b.left <= a.left && b.right >= a.right && b.top <= a.top && b.bottom >= a.bottom)) bad.push(`${boxes[i].id} × ${boxes[j].id}`);
      }
    }
    const rows = [...document.querySelectorAll('#panelBody .field')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect());
    for (let i = 1; i < rows.length; i++) {
      const gap = rows[i].top - rows[i - 1].bottom;
      if (rows[i].top > rows[i - 1].top && gap < 4) bad.push(`ряды ${i - 1}/${i}: зазор ${gap.toFixed(1)} px`);
    }
    return bad;
  });
}

for (const [w, theme] of [[1200, 'brand-dark'], [800, 'cotton'], [380, 'sunset']]) {
  test(`поля панели не налезают друг на друга (${w} px, ${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await openApp(page, { theme, lang: 'en' });
    await addFiles(page, 'clip.mp4', 'photo.jpg', 'tone.wav', 'torus.stl');
    for (let i = 0; i < 4; i++) {
      await selectJob(page, i);
      if (i === 2) await setOpt(page, 'to', 'wav');
      expect(await overlaps(page), `файл ${i}`).toEqual([]);
    }
  });
}
