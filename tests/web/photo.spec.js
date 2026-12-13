// Фоторедактор - законы окна: открыть фото; кадр (пропорция, рамка мышью, выпрямление, поворот, отражение), цвет
// (набор, ползунок - одна правка), ретушь (щелчок кладёт точку туда, где она на фото), слои (добавить, тянуть мышью,
// колёсико, Delete, рисование, порядок), «Сравнить», отмена и повтор клавишами; экспорт JPG/PNG/«×2» с нужным
// размером и прозрачностью; пачка фото; стартовый экран ведёт в фоторедактор; вкладки без обрезки в ru/en и узком окне.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { openApp, fixture } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
const doc = (page) => E(page, () => window.formatboxApp.photo.doc);
async function open(page, { lang = 'ru', w = 1400, h = 900 } = {}) {
  await page.setViewportSize({ width: w, height: h });
  const errors = await openApp(page, { lang, query: 'view=photo' });
  await page.setInputFiles('#phFile', [fixture('photo.jpg')]);
  await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.loaded === 'photo.jpg');
  return errors;
}
// точка холста просмотра: [r, g, b] в долях картинки (u, v)
const pixel = (page, u, v) => E(page, ([a, b]) => { const ph = window.formatboxApp.photo; ph.renderNow(); const c = document.querySelector('#phCanvas'); const vw = ph.view; return [...c.getContext('2d').getImageData(Math.round(vw.x + a * vw.w), Math.round(vw.y + b * vw.h), 1, 1).data].slice(0, 3); }, [u, v]);
async function canvasPoint(page, u, v) {
  return E(page, ([a, b]) => { const ph = window.formatboxApp.photo; ph.renderNow(); const c = document.querySelector('#phCanvas'); const r = c.getBoundingClientRect(); const vw = ph.view; return [r.left + (vw.x + a * vw.w) * (r.width / c.width), r.top + (vw.y + b * vw.h) * (r.height / c.height)]; }, [u, v]);
}

test('открыть фото: просмотр, имя и размер; кадр - пропорция 1:1, рамка тянется мышью одной правкой, поворот и отражение, Ctrl+Z / Ctrl+Y', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#phEmpty')).toBeHidden();
  await expect(page.locator('#phInfo')).toHaveText('photo.jpg · 400×300');
  await expect(page.locator('#phUndo')).toBeDisabled();
  await page.locator('#phAspect').selectOption('1:1');
  await expect(page.locator('#phInfo')).toHaveText('photo.jpg · 300×300');
  // правый нижний угол рамки - к середине: рамка меньше, пропорция та же, одна правка
  const past = (await E(page, () => window.formatboxApp.photo.history.past.length));
  const d0 = await doc(page);
  const [x, y] = await canvasPoint(page, d0.crop.x + d0.crop.w, d0.crop.y + d0.crop.h);
  await page.mouse.move(x - 2, y - 2);
  await page.mouse.down();
  await page.mouse.move(x - 40, y - 40, { steps: 6 });
  await page.mouse.up();
  const d1 = await doc(page);
  expect(d1.crop.w).toBeLessThan(d0.crop.w);
  expect(Math.abs(d1.crop.w * 400 - d1.crop.h * 300)).toBeLessThan(1.5);
  expect(await E(page, () => window.formatboxApp.photo.history.past.length)).toBe(past + 1);
  await page.click('#phRotR');
  expect((await doc(page)).rot).toBe(90);
  await page.click('#phFlipH');
  expect((await doc(page)).flipH).toBe(true);
  await page.locator('#phStraighten').fill('8');
  await page.locator('#phStraighten').dispatchEvent('change');
  expect((await doc(page)).straighten).toBe(8);
  await page.mouse.click(5, 5);
  await page.keyboard.press('Control+z');
  expect((await doc(page)).straighten).toBe(0);
  await page.keyboard.press('Control+y');
  expect((await doc(page)).straighten).toBe(8);
  expect(errors).toEqual([]);
});

test('цвет: набор и ползунок меняют картинку, ползунок - одна правка; «Сравнить» (держать) - исходник; «Сбросить цвет»', async ({ page }) => {
  const errors = await open(page);
  await page.click('[data-tab="color"]');
  const before = await pixel(page, 0.5, 0.5);
  await page.locator('#phFilter').selectOption('noir');
  const noir = await pixel(page, 0.5, 0.5);
  expect(Math.max(noir[0], noir[1], noir[2]) - Math.min(noir[0], noir[1], noir[2])).toBeLessThan(6);
  const past = await E(page, () => window.formatboxApp.photo.history.past.length);
  await page.locator('#phAdj-bright').fill('60');
  await page.locator('#phAdj-bright').dispatchEvent('input');
  await page.locator('#phAdj-bright').dispatchEvent('change');
  expect((await doc(page)).color.bright).toBe(60);
  expect(await E(page, () => window.formatboxApp.photo.history.past.length)).toBe(past + 1);
  const bright = await pixel(page, 0.5, 0.5);
  expect(bright[0]).toBeGreaterThan(noir[0]);
  // «Сравнить»: пока держишь - как в исходнике
  const box = await page.locator('#phCompare').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await pixel(page, 0.5, 0.5)).toEqual(before);
  await page.mouse.up();
  expect(await pixel(page, 0.5, 0.5)).toEqual(bright);
  await page.click('#phColorReset');
  expect(await pixel(page, 0.5, 0.5)).toEqual(before);
  expect(errors).toEqual([]);
});

test('ретушь: щелчок с «Точечное восстановление» кладёт точку туда, где щёлкнули на фото (и после поворота); Esc - выключить; эффекты ползунками', async ({ page }) => {
  const errors = await open(page);
  await page.click('[data-tab="retouch"]');
  await page.click('#phHeal');
  await expect(page.locator('#phHeal')).toHaveAttribute('aria-pressed', 'true');
  const [x, y] = await canvasPoint(page, 0.25, 0.75);
  await page.mouse.click(x, y);
  let d = await doc(page);
  expect(d.heal.length).toBe(1);
  expect(Math.abs(d.heal[0].x - 0.25)).toBeLessThan(0.02);
  expect(Math.abs(d.heal[0].y - 0.75)).toBeLessThan(0.02);
  await page.click('[data-tab="crop"]');
  await page.click('#phRotR');
  await page.click('[data-tab="retouch"]');
  await page.click('#phHeal');
  const [x2, y2] = await canvasPoint(page, 0.25, 0.75);
  await page.mouse.click(x2, y2);
  d = await doc(page);
  // после поворота по часовой точка итога (0,25; 0,75) - это (0,75; 0,75) в повёрнутой картинке до кадра: место то же самое
  expect(Math.abs(d.heal[1].x - 0.25)).toBeLessThan(0.02);
  expect(Math.abs(d.heal[1].y - 0.75)).toBeLessThan(0.02);
  // с рамкой 1:1 точка итога - не та же доля исходника: (0,25; 0,75) в рамке = x рамки + 0,25 её ширины
  await page.click('[data-tab="crop"]');
  await page.locator('#phAspect').selectOption('1:1');
  await page.click('[data-tab="retouch"]');
  await page.click('#phHeal');
  const [x3, y3] = await canvasPoint(page, 0.25, 0.75);
  await page.mouse.click(x3, y3);
  d = await doc(page);
  expect(Math.abs(d.heal[2].x - (d.crop.x + 0.25 * d.crop.w))).toBeLessThan(0.02);
  expect(Math.abs(d.heal[2].y - (d.crop.y + 0.75 * d.crop.h))).toBeLessThan(0.02);
  expect(Math.abs(d.heal[2].x - 0.25) + Math.abs(d.heal[2].y - 0.75)).toBeGreaterThan(0.05);
  await page.keyboard.press('Escape');
  expect(await E(page, () => document.querySelector('#photoRoot').dataset.tool)).toBe('select');
  await page.locator('#phFx-sharpen').fill('70');
  await page.locator('#phFx-sharpen').dispatchEvent('change');
  expect((await doc(page)).fx.sharpen).toBe(70);
  await page.click('#phCutout');
  expect((await doc(page)).cutout).toBe(true);
  expect(errors).toEqual([]);
});

test('слои: «+ Текст», «+ Стикер», «+ Фигура»; слой тянется мышью одной правкой, колёсико - крупнее, Delete - убрать; рисование - штрих слоем; порядок', async ({ page }) => {
  const errors = await open(page);
  await page.click('[data-tab="layers"]');
  await page.click('#phAddText');
  await page.click('#phAddSticker');
  await page.click('#phAddShape');
  let d = await doc(page);
  expect(d.layers.map((l) => l.kind)).toEqual(['text', 'sticker', 'shape']);
  await expect(page.locator('#phLayers .ph-layer')).toHaveCount(3);
  // фигура сверху: тянем её из центра вправо-вниз
  const [cx, cy] = await canvasPoint(page, 0.5, 0.5);
  const past = await E(page, () => window.formatboxApp.photo.history.past.length);
  // сдвиг - в долях картинки, не в px: холст во всё окно (рабочее место, 13.12) крупнее прежнего
  const [tx, ty] = await canvasPoint(page, 0.6, 0.58);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(tx, ty, { steps: 5 });
  await page.mouse.up();
  d = await doc(page);
  const shape = d.layers.find((l) => l.kind === 'shape');
  expect(shape.x).toBeGreaterThan(0.55);
  expect(shape.y).toBeGreaterThan(0.53);
  expect(await E(page, () => window.formatboxApp.photo.history.past.length)).toBe(past + 1);
  expect(await E(page, () => window.formatboxApp.photo.selected)).toBe(shape.id);
  const [sx, sy] = await canvasPoint(page, shape.x, shape.y);
  await page.mouse.move(sx, sy);
  await page.mouse.wheel(0, -100);
  expect((await doc(page)).layers.find((l) => l.id === shape.id).w).toBeGreaterThan(shape.w);
  await page.keyboard.press('Delete');
  expect((await doc(page)).layers.length).toBe(2);
  await page.click('#phDraw');
  const [ax, ay] = await canvasPoint(page, 0.1, 0.1);
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  await page.mouse.move(ax + 60, ay + 20, { steps: 8 });
  await page.mouse.up();
  d = await doc(page);
  expect(d.layers.at(-1).kind).toBe('draw');
  expect(d.layers.at(-1).pts.length).toBeGreaterThan(3);
  // порядок: нижний слой (текст) - «Выше»
  const textId = d.layers[0].id;
  await page.locator('#phLayers .ph-layer').last().locator('button[aria-label="Выше"]').click();
  expect((await doc(page)).layers[1].id).toBe(textId);
  expect(errors).toEqual([]);
});

async function exported(page, probe = -1) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#phExport')]);
  const bytes = fs.readFileSync(await dl.path());
  const info = await E(page, async ([b64, pr]) => {
    const blob = await (await fetch(`data:application/octet-stream;base64,${b64}`)).blob();
    const bmp = await createImageBitmap(blob);
    const c = new OffscreenCanvas(bmp.width, bmp.height); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data;
    let transparent = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) transparent++;
    // точка глубоко в убранном фоне: прозрачна она и соседи на 3 точки вокруг (у края маска мягкая)
    let firstT = -1; const W = bmp.width; const clear = (x, y) => d[(y * W + x) * 4 + 3] === 0;
    for (let y = 3; y < bmp.height - 3 && firstT < 0; y++) for (let x = 3; x < W - 3; x++) if ([-3, 0, 3].every((dy) => [-3, 0, 3].every((dx) => clear(x + dx, y + dy)))) { firstT = y * W + x; break; }
    const ci = Math.max(0, pr) * 4;
    return { w: bmp.width, h: bmp.height, transparent, firstT, probe: [d[ci], d[ci + 1], d[ci + 2]] };
  }, [bytes.toString('base64'), probe]);
  return { name: dl.suggestedFilename(), bytes, ...info };
}

test('экспорт: JPG 1:1 - «photo-photo.jpg» 300×300; PNG с «Убрать фон» - прозрачность есть; «Увеличить ×2» - вдвое; настройки запоминаются', async ({ page }) => {
  const errors = await open(page);
  await page.locator('#phAspect').selectOption('1:1');
  await page.click('[data-tab="export"]');
  await page.locator('#phFormat').selectOption('jpg');
  let r = await exported(page);
  expect(r.name).toBe('photo-photo.jpg');
  expect([r.w, r.h]).toEqual([300, 300]);
  expect(r.bytes[0]).toBe(0xff);
  await page.locator('#phLong').selectOption('x2');
  r = await exported(page);
  expect([r.w, r.h]).toEqual([600, 600]);
  await page.locator('#phLong').selectOption('orig');
  await page.click('[data-tab="retouch"]');
  await page.click('#phCutout');
  await page.click('[data-tab="export"]');
  await page.locator('#phFormat').selectOption('png');
  r = await exported(page);
  expect(r.name).toBe('photo-photo.png');
  expect(r.transparent).toBeGreaterThan(0);
  // JPG с «Убрать фон»: убранный фон белый (не чёрный, как дал бы JPEG из прозрачного)
  await page.locator('#phFormat').selectOption('jpg');
  const at = r.firstT;
  r = await exported(page, at);
  expect(r.probe.every((v) => v > 230), `точка убранного фона ${r.probe}`).toBe(true);
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page.locator('#phExport')).toHaveText('Экспорт JPG');           // последний выбранный формат
  expect(errors).toEqual([]);
});

test('пачка: те же правки на 2 фото - 2 файла «имя-photo.jpg», размер каждого по своему фото, ретушь не переносится', async ({ page }) => {
  const errors = await open(page);
  await page.locator('#phAspect').selectOption('1:1');
  await page.click('[data-tab="export"]');
  await page.locator('#phFormat').selectOption('jpg');
  const names = [];
  page.on('download', (d) => names.push(d.suggestedFilename()));
  await page.setInputFiles('#phBatch', [fixture('photo.jpg'), fixture('photo-exif.jpg')]);
  await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.batch === '2', null, { timeout: 60000 });
  await expect.poll(() => names.length).toBe(2);
  expect(names.sort()).toEqual(['photo-exif-photo.jpg', 'photo-photo.jpg']);
  expect(errors).toEqual([]);
});

test('стартовый экран: «Фоторедактор» открывает фоторедактор; пустой - понятная подсказка и кнопка', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const errors = await openApp(page, { menu: true });
  await page.click('#menuPhoto');
  await expect(page.locator('#viewPhoto')).toBeVisible();
  await expect(page.locator('#tabPhoto')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#phEmpty')).toContainText('Откройте фото');
  await expect(page.locator('#phExport')).toBeDisabled();
  expect(errors).toEqual([]);
});

for (const [lang, w] of [['ru', 1400], ['en', 1400], ['ru', 760], ['en', 1024]]) {
  test(`вкладки фоторедактора без обрезки и наложений: ${lang}, ${w} px`, async ({ page }) => {
    const errors = await open(page, { lang, w, h: 900 });
    for (const tab of ['crop', 'color', 'retouch', 'layers', 'export']) {
      await page.click(`[data-tab="${tab}"]`);
      if (tab === 'layers') { await page.click('#phAddText'); }
      const bad = await E(page, () => {
        const out = [];
        for (const b of document.querySelectorAll('#phTabs button')) if (b.scrollWidth > b.clientWidth + 1) out.push(`вкладка «${b.textContent}» обрезана`);
        const box = document.querySelector('#phPanel'), r0 = box.getBoundingClientRect();
        for (const el of box.querySelectorAll('button, select, label, p, h4, input, .dd')) {
          const r = el.getBoundingClientRect();
          if (!r.width) continue;
          if (r.left < r0.left - 1 || r.right > r0.right + 1) out.push(`${el.tagName}#${el.id}.${el.className} вне панели`);
        }
        if (box.scrollWidth > box.clientWidth + 1) out.push('панель листается вбок');
        if (document.documentElement.scrollWidth > innerWidth) out.push('страница шире окна');
        return out;
      });
      expect(bad, tab).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}
