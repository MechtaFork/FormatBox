// Видеоредактор, этап 1 (шкала) - законы окна: магнит при перетаскивании, миниатюры кадров, волна звука, J/K/L,
// выделение нескольких и Del со сдвигом, клавиши S/Ctrl+Z по таблице (в т.ч. в русской раскладке)
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';

async function load(page, { music = true } = {}) {
  const errors = await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', [fixture('clip.mp4'), fixture('photo.jpg')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 2);
  if (music) {
    await page.setInputFiles('#edMusic', [fixture('tone.wav')]);
    await page.waitForFunction(() => window.formatboxApp.editor.project.audio.length === 1);
  }
  return errors;
}

// Перетащить клип звука так, чтобы его начало встало на шкале в секунду at (мышью, шагами, как человек)
async function dragAudioTo(page, at) {
  await page.locator('.ed-clip.audio').scrollIntoViewIfNeeded();
  const box = await page.locator('.ed-clip.audio').boundingBox();
  const { k, start } = await page.evaluate(() => ({ k: window.formatboxApp.editor.pxPerSec(), start: window.formatboxApp.editor.project.audio[0].start }));
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const dx = (at - start) * k;
  for (let i = 1; i <= 8; i++) await page.mouse.move(x + (dx * i) / 8, y);
  const shown = await page.evaluate(() => document.querySelector('#edSnap').hidden ? null : document.querySelector('#editorRoot').dataset.snapTo);
  await page.mouse.up();
  return { shown, start: await page.evaluate(() => window.formatboxApp.editor.project.audio[0].start), k };
}

test('магнит: звук, отпущенный в 5 px от края клипа, встаёт ровно на край; дальше допуска и без магнита - где отпустили', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const errors = await load(page);
  await page.evaluate(() => { window.formatboxApp.editor.time = 0.5; });
  const { k } = await page.evaluate(() => ({ k: window.formatboxApp.editor.pxPerSec() }));
  // конец clip.mp4 - 3 с; отпускаем на 5 px правее
  let r = await dragAudioTo(page, 3 + 5 / k);
  expect(r.start).toBe(3);
  expect(r.shown).toBe('3');
  await expect(page.locator('#edSnap')).toBeHidden();
  // 30 px от края - не липнет (допуск 8 px)
  r = await dragAudioTo(page, 3 + 30 / k);
  expect(Math.abs(r.start - (3 + 30 / k))).toBeLessThan(2 / k);
  // магнит выключен клавишей N - в 5 px не липнет
  await page.keyboard.press('n');
  expect(await page.evaluate(() => window.formatboxApp.editor.magnet)).toBe(false);
  await expect(page.locator('#edMagnet')).toHaveAttribute('aria-pressed', 'false');
  r = await dragAudioTo(page, 3 + 5 / k);
  expect(r.start).not.toBe(3);
  expect(Math.abs(r.start - (3 + 5 / k))).toBeLessThan(2 / k);
  // к отметке тоже липнет
  await page.click('#edMagnet');
  r = await dragAudioTo(page, 0.5 + 4 / k);
  expect(r.start).toBe(0.5);
  expect(errors).toEqual([]);
});

test('магнит: край клипа видео, обрезанный у отметки, встаёт ровно на неё', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await load(page, { music: false });
  await page.evaluate(() => { window.formatboxApp.editor.time = 2; });
  const k = await page.evaluate(() => window.formatboxApp.editor.pxPerSec());
  // дорожка перерисовывается, когда догружаются кадры и волна, - край ловим, пока он на месте (12.12 плавало под нагрузкой)
  let h = null;
  await expect.poll(async () => (h = await page.locator('.ed-clip.video').first().locator('.h.r').boundingBox()) !== null, { timeout: 10000 }).toBe(true);
  const x = h.x + h.width / 2, y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(x - ((1 - 4 / k) * k * i) / 6, y);   // к 2 с + 4 px
  await page.mouse.up();
  const c = await page.evaluate(() => window.formatboxApp.editor.project.video[0]);
  expect(c.out).toBeCloseTo(2, 6);
});

test('миниатюры: на клипе видео полоса кадров во всю ширину, кадры не пустые и разные; у фото - сама картинка', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await load(page, { music: false });
  await page.click('#edZoomIn');
  await page.click('#edZoomIn');
  const clip = page.locator('.ed-clip.video').first();
  await page.waitForFunction(() => { const im = [...document.querySelectorAll('.ed-clip.video:not(.image) .thumbs img')]; return im.length && im.every((i) => i.dataset.ok === '1' && i.complete); }, null, { timeout: 30000 });
  const r = await clip.evaluate((b) => {
    const imgs = [...b.querySelectorAll('.thumbs img')];
    const c = document.createElement('canvas');
    const g = c.getContext('2d', { willReadFrequently: true });
    const stats = imgs.map((im) => {
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let s = 0, s2 = 0, n = 0;
      for (let i = 0; i < d.length; i += 16) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; s += v; s2 += v * v; n++; }
      const mean = s / n;
      return { sd: Math.sqrt(s2 / n - mean * mean), src: im.src };
    });
    const w = imgs.reduce((a, im) => a + im.getBoundingClientRect().width, 0);
    return { n: imgs.length, width: b.getBoundingClientRect().width, w, minSd: Math.min(...stats.map((x) => x.sd)), distinct: new Set(stats.map((x) => x.src)).size };
  });
  expect(r.n).toBeGreaterThanOrEqual(4);
  expect(r.w).toBeGreaterThanOrEqual(r.width - 2);            // кадры до правого края клипа
  expect(r.minSd).toBeGreaterThan(20);                          // не чёрные и не однотонные
  expect(r.distinct).toBeGreaterThanOrEqual(2);                 // разные места исходника
  const img = await page.locator('.ed-clip.video.image .thumbs').evaluate((s) => getComputedStyle(s).backgroundImage);
  expect(img).toMatch(/^url\("blob:/);
});

test('волна: у tone.wav не плоская и высокая, у звука из видео - своя полоса волны на клипе; громкость 0 - волны нет', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await load(page);
  await page.waitForFunction(() => { const e = window.formatboxApp.editor; return e.project.audio[0] && e.wave(e.project.audio[0].src) > 0 && e.wave(e.project.video[0].src) > 0; }, null, { timeout: 20000 });
  const r = await page.evaluate(() => {
    const cv = document.querySelector('.ed-clip.audio canvas.wave');
    const g = cv.getContext('2d');
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    // закрашенные точки по строкам: волна занимает больше трети высоты
    let rows = 0;
    for (let y = 0; y < cv.height; y++) { let any = false; for (let x = 0; x < cv.width; x += 2) if (d[(y * cv.width + x) * 4 + 3] > 40) { any = true; break; } if (any) rows++; }
    let cols = 0;
    for (let x = 0; x < cv.width; x++) if (d[((cv.height >> 1) * cv.width + x) * 4 + 3] > 40) cols++;
    const vw = document.querySelector('.ed-clip.video:not(.image) canvas.wave');
    return { rows: rows / cv.height, cols: cols / cv.width, peak: +cv.dataset.peak, videoPeak: vw ? +vw.dataset.peak : -1 };
  });
  expect(r.peak).toBeGreaterThan(0.4);
  expect(r.rows).toBeGreaterThan(0.33);
  expect(r.cols).toBeGreaterThan(0.3);                          // столбцы по всей длине, не одна щёлочка
  expect(r.videoPeak).toBeGreaterThan(0.3);
  // громкость 0 - волна пустая (видно, что звук выключен)
  await page.locator('.ed-clip.audio').click();
  const vol = page.locator('#edInsp input[type="number"]').nth(3);
  await vol.fill('0');
  await vol.dispatchEvent('change');
  await expect.poll(() => page.evaluate(() => +document.querySelector('.ed-clip.audio canvas.wave').dataset.peak)).toBe(0);
});

test('J/K/L: L - вперёд, ещё L - вдвое быстрее, K - стоп, J - назад; время идёт в ту сторону', async ({ page }) => {
  await load(page, { music: false });
  await page.evaluate(() => { window.formatboxApp.editor.time = 3; });
  const st = () => page.evaluate(() => ({ t: window.formatboxApp.editor.time, r: window.formatboxApp.editor.rate }));
  await page.keyboard.press('l');
  let a = await st();
  expect(a.r).toBe(1);
  await expect(page.locator('#edRate')).toBeHidden();               // ×1 - метки нет
  await page.waitForTimeout(300);
  let b = await st();
  expect(b.t).toBeGreaterThan(a.t);
  await page.keyboard.press('l');
  expect((await st()).r).toBe(2);
  await expect(page.locator('#edRate')).toBeVisible();
  await expect(page.locator('#edRate')).toHaveText('×2');
  await page.keyboard.press('k');
  a = await st();
  expect(a.r).toBe(0);
  await page.waitForTimeout(250);
  expect((await st()).t).toBe(a.t);
  await page.keyboard.press('j');
  a = await st();
  expect(a.r).toBe(-1);
  await page.waitForTimeout(300);
  b = await st();
  expect(b.t).toBeLessThan(a.t);
  await expect(page.locator('#edRate')).toHaveText('◀ ×1');
  // русская раскладка: «л» на месте L
  await page.keyboard.press('k');
  await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'д', code: 'KeyL', bubbles: true })));
  expect((await st()).r).toBe(1);
  await page.keyboard.press('k');
});

test('выделение нескольких: Ctrl+щелчок по двум клипам, Del - оба ушли, звук сдвинулся; Ctrl+Z - всё как было', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await load(page, { music: false });
  await page.setInputFiles('#edFile', [fixture('short.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 3);
  await page.setInputFiles('#edMusic', [fixture('tone.wav')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.audio.length === 1);
  // звук - под третьим клипом (с 6 с)
  await page.evaluate(() => { const e = window.formatboxApp.editor; e.select('audio', e.project.audio[0].id); });
  const st = page.locator('#edInsp input[type="number"]').first();
  await st.fill('6.2');
  await st.dispatchEvent('change');
  const before = await page.evaluate(() => JSON.stringify(window.formatboxApp.editor.project));
  const clips = page.locator('.ed-clip.video');
  await clips.nth(0).click();
  await clips.nth(1).click({ modifiers: ['Control'] });
  expect(await page.evaluate(() => window.formatboxApp.editor.selection.length)).toBe(2);
  await expect(page.locator('#edInsp .ed-name')).toHaveText(/2/);
  await page.keyboard.press('Delete');
  const p = await page.evaluate(() => window.formatboxApp.editor.project);
  expect(p.video.map((c) => c.name)).toEqual(['short.mp4']);
  expect(p.audio[0].start).toBeCloseTo(0.2, 6);                 // уехал вместе со своим клипом на 6 с влево
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => JSON.stringify(window.formatboxApp.editor.project))).toBe(before);
  // Ctrl+щелчок по выбранному - снимает
  await clips.nth(0).click();
  await clips.nth(0).click({ modifiers: ['Control'] });
  expect(await page.evaluate(() => window.formatboxApp.editor.selection.length)).toBe(0);
  // Ctrl+A - всё на всех дорожках, Esc - ничего
  await page.keyboard.press('Control+a');
  expect(await page.evaluate(() => window.formatboxApp.editor.selection.length)).toBe(4);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.formatboxApp.editor.selection.length)).toBe(0);
});

test('клавиши: S режет под отметкой (и «ы» в русской раскладке), Ctrl+S не режет', async ({ page }) => {
  await load(page, { music: false });
  await page.evaluate(() => { window.formatboxApp.editor.time = 1; });
  await page.keyboard.press('s');
  expect(await page.evaluate(() => window.formatboxApp.editor.project.video.length)).toBe(3);
  await page.evaluate(() => { window.formatboxApp.editor.time = 2; });
  await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'ы', code: 'KeyS', bubbles: true })));
  expect(await page.evaluate(() => window.formatboxApp.editor.project.video.length)).toBe(4);
  await page.evaluate(() => { window.formatboxApp.editor.time = 2.5; });
  const dl = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  expect((await dl).suggestedFilename()).toBe('project.fbproj');
  expect(await page.evaluate(() => window.formatboxApp.editor.project.video.length)).toBe(4);
});

test('«Разрезать» оживает после перемотки щелчком по шкале (раньше оставалась серой до любой правки)', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await load(page, { music: false });
  await expect(page.locator('#edSplit')).toBeDisabled();
  // масштаб дорожек устоялся (12.12 под нагрузкой щелчок уходил мимо клипа, пока дорожка ещё подстраивалась)
  let k = 0;
  await expect.poll(async () => { const k2 = await page.evaluate(() => window.formatboxApp.editor.pxPerSec()); const same = k2 === k; k = k2; return same; }, { intervals: [150] }).toBe(true);
  const ruler = await page.locator('#edRuler').boundingBox();
  const lane = await page.locator('#laneVideo').boundingBox();
  await page.mouse.click(lane.x + 1.5 * k, ruler.y + ruler.height / 2);
  await expect(page.locator('#edSplit')).toBeEnabled();
  await page.click('#edSplit');
  expect(await page.evaluate(() => window.formatboxApp.editor.project.video.length)).toBe(3);
});
