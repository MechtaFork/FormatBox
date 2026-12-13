// Видеоредактор, этап 5 (цвет) - законы окна: фильтр «Чёрно-белый» делает кадр серым, сила 0 - как было; ползунок
// «Яркость» светлит кадр сразу, в историю - одна правка; LUT .cube (обратный) выворачивает цвета в просмотре и в
// готовом видео; битый LUT - сообщение, проект не меняется; «Сбросить цвет»
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
async function load(page) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', [fixture('clip.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await E(page, () => { const e = window.formatboxApp.editor; e.time = 1; e.select('video', e.project.video[0].id); });
  await page.waitForTimeout(300);
  return errors;
}
// точки кадра (доли) - RGB
const px = (page, pts) => E(page, (list) => { const cv = document.querySelector('#edCanvas'); const g = cv.getContext('2d'); return list.map(([a, c]) => [...g.getImageData(Math.round(a * cv.width), Math.round(c * cv.height), 1, 1).data].slice(0, 3)); }, pts);
const PTS = [[0.3, 0.5], [0.42, 0.3], [0.55, 0.6], [0.66, 0.5], [0.5, 0.85]];
const colorful = (list) => list.filter(([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) > 40).length;
async function filter(page, id) {
  await page.locator('#edInsp .ed-field:has-text("Фильтр") select').selectOption(id);
}
async function slide(page, key, v) {
  const r = page.locator(`#edInsp .ed-slider[data-adj="${key}"] input[type="range"]`);
  await r.evaluate((el, val) => { el.value = String(val); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, v);
}
const cube = (n, fn) => { const l = [`LUT_3D_SIZE ${n}`]; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) l.push(fn(r / (n - 1), g / (n - 1), b / (n - 1)).join(' ')); return l.join('\n'); };

test('фильтр «Чёрно-белый»: в кадре серое; сила 0 - снова цветное; «Сбросить цвет» - без фильтра', async ({ page }) => {
  const errors = await load(page);
  await expect.poll(async () => colorful(await px(page, PTS)), { timeout: 10000 }).toBeGreaterThanOrEqual(3);
  await filter(page, 'bw');
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].filter)).toEqual({ id: 'bw', k: 100 });
  await expect.poll(async () => colorful(await px(page, PTS)), { timeout: 10000 }).toBe(0);
  for (const [r, g, b] of await px(page, PTS)) expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(6);
  await slide(page, 'filterK', 0);
  await expect.poll(async () => colorful(await px(page, PTS)), { timeout: 10000 }).toBeGreaterThanOrEqual(3);
  await page.locator('#edColorReset').click();
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].filter)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('ползунок «Яркость»: кадр светлее сразу, в историю - одна правка, Ctrl+Z - как было; «Насыщенность» -100 - серое', async ({ page }) => {
  await load(page);
  const mean = async () => (await px(page, PTS)).flat().reduce((a, b) => a + b, 0);
  await expect.poll(mean, { timeout: 10000 }).toBeGreaterThan(300);
  const m0 = await mean();
  const past = await E(page, () => window.formatboxApp.editor.history.past.length);
  await slide(page, 'bright', 60);
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].color)).toEqual({ bright: 60 });
  expect(await E(page, () => window.formatboxApp.editor.history.past.length)).toBe(past + 1);
  await expect.poll(mean, { timeout: 10000 }).toBeGreaterThan(m0 + 100);
  await page.locator('#edCanvas').click({ position: { x: 3, y: 3 } });
  await page.keyboard.press('Control+z');
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].color)).toBeUndefined();
  await expect.poll(mean, { timeout: 10000 }).toBeLessThan(m0 + 20);
  await E(page, () => { const e = window.formatboxApp.editor; e.select('video', e.project.video[0].id); });
  await slide(page, 'sat', -100);
  await expect.poll(async () => colorful(await px(page, PTS)), { timeout: 10000 }).toBe(0);
});

test('LUT .cube: обратный LUT выворачивает цвета в просмотре, сила 50 - серединка; в плане lut3d своим файлом; «Убрать LUT»; битый файл - сообщение', async ({ page }) => {
  await load(page);
  await expect.poll(async () => colorful(await px(page, PTS)), { timeout: 10000 }).toBeGreaterThanOrEqual(3);
  const before = await px(page, PTS);
  await page.setInputFiles('#edLutFile', { name: 'invert.cube', mimeType: 'text/plain', buffer: Buffer.from(cube(2, (r, g, b) => [1 - r, 1 - g, 1 - b])) });
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.video[0].lut?.k), { timeout: 5000 }).toBe(100);
  await page.waitForTimeout(300);
  const inv = await px(page, PTS);
  inv.forEach((c, i) => c.forEach((v, j) => expect(Math.abs(v - (255 - before[i][j]))).toBeLessThanOrEqual(8)));
  await expect(page.locator('#edInsp .ed-lutname')).toHaveText('invert.cube');
  const plan = await E(page, () => window.formatboxApp.editor.exportPlanNow());
  expect(plan.args.join(' ')).toContain('lut3d=file=lutv0.cube:interp=trilinear');
  await slide(page, 'lutK', 50);
  await page.waitForTimeout(300);
  for (const c of await px(page, PTS)) for (const v of c) expect(Math.abs(v - 128)).toBeLessThanOrEqual(10);
  await page.locator('#edLutRemove').click();
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].lut)).toBeUndefined();
  const p0 = await E(page, () => JSON.stringify(window.formatboxApp.editor.project));
  await page.setInputFiles('#edLutFile', { name: 'bad.cube', mimeType: 'text/plain', buffer: Buffer.from('это не LUT') });
  await expect(page.locator('.toast')).toContainText('LUT');
  expect(await E(page, () => JSON.stringify(window.formatboxApp.editor.project))).toBe(p0);
});

test('экспорт в браузере (ffmpeg.wasm) с цветом и LUT: в готовом видео цвета вывернуты, как в просмотре', async ({ page }) => {
  test.setTimeout(300000);
  await load(page);
  await expect.poll(async () => colorful(await px(page, PTS)), { timeout: 10000 }).toBeGreaterThanOrEqual(3);
  const before = await px(page, PTS);
  await page.setInputFiles('#edLutFile', { name: 'invert.cube', mimeType: 'text/plain', buffer: Buffer.from(cube(3, (r, g, b) => [1 - r, 1 - g, 1 - b])) });
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.video[0].lut?.k), { timeout: 5000 }).toBe(100);
  await page.waitForTimeout(300);
  const want = await px(page, PTS);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  const got = await E(page, async ([url, pts]) => {
    const v = document.createElement('video');
    v.src = url; v.muted = true;
    await new Promise((r) => { v.onloadeddata = r; });
    await new Promise((r) => { v.onseeked = r; v.currentTime = 1; });
    const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720;
    const g = cv.getContext('2d');
    g.drawImage(v, 0, 0, 1280, 720);
    return pts.map(([a, c]) => [...g.getImageData(Math.round(a * 1280), Math.round(c * 720), 1, 1).data].slice(0, 3));
  }, [await E(page, () => document.querySelector('#editorRoot').dataset.exportUrl), PTS]);
  // сжатие в MP4 (yuv420p) съедает края насыщенных цветов и движущиеся края - сравниваем по сути: каждая точка
  // ближе к вывернутой из просмотра, чем к исходной, и в среднем почти та же
  const dist = (x, y) => x.reduce((s, v, j) => s + Math.abs(v - y[j]), 0);
  got.forEach((c, i) => expect(dist(c, want[i]), `точка ${i}`).toBeLessThan(dist(c, before[i])));
  expect(got.reduce((s, c, i) => s + dist(c, want[i]), 0) / (got.length * 3)).toBeLessThanOrEqual(25);
});
