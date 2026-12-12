// Видеоредактор, этап 4 (ключевые кадры) - законы окна: ◆ ставит ключ, поле в другой момент - второй ключ, между
// ними «поверх» в кадре посередине и поле показывает середину; ромбики на клипе на своих местах; ◀ ▶ переходят;
// плавность «Без перехода» держит; сброс и Ctrl+Z; мышь в просмотре правит ключ; наклон виден в кадре; громкость
// звука в просмотре по ключам; галочки списков свойств с воздухом (Алексей 12.12)
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
const ed = 'window.formatboxApp.editor';
async function load(page) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', [fixture('clip.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  return errors;
}
// фото «поверх» с 0 с, размер 30 %, главная дорожка скрыта (фон чёрный)
async function overlay(page, start = 0) {
  await E(page, (v) => { window.formatboxApp.editor.time = v; }, start);
  await page.setInputFiles('#edOverlayFile', [fixture('photo.jpg')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.overlay.length === 1);
  await page.locator('.ed-th.main .ed-tbtn.hidden').click();
  const o = await E(page, () => window.formatboxApp.editor.project.overlay[0]);
  await E(page, (id) => window.formatboxApp.editor.select('overlay', id), o.id);
  await setField(page, 'scale', 30);
  return o;
}
async function setField(page, prop, v) {
  const f = page.locator(`#edInsp .ed-field[data-prop="${prop}"] input`);
  await f.fill(String(v));
  await f.dispatchEvent('change');
}
const fieldVal = (page, prop) => page.locator(`#edInsp .ed-field[data-prop="${prop}"] input`).inputValue().then(Number);
const seek = (page, t) => E(page, (v) => { window.formatboxApp.editor.time = v; }, t);
// яркость точки кадра (доли)
const lum = (page, fx, fy) => E(page, ([a, c]) => { const cv = document.querySelector('#edCanvas'); const d = cv.getContext('2d').getImageData(Math.round(a * cv.width), Math.round(c * cv.height), 1, 1).data; return d[0] + d[1] + d[2]; }, [fx, fy]);

test('ключевые кадры: «поверх» с 0,4 с; ◆ в 0,6 с, место X в 2,4 с - второй ключ; в 1,5 с поле и кадр посередине; ромбики на клипе; ◀ ▶; «Без перехода»; сброс; Ctrl+Z', async ({ page }) => {
  const errors = await load(page);
  const S = 0.4;                      // начало «поверх» на шкале: ключи считаются от него
  await overlay(page, S);
  await seek(page, S + 0.2);
  await setField(page, 'x', 25);
  await page.locator('#edKey').click();
  await expect(page.locator('#edKey')).toHaveAttribute('aria-pressed', 'true');
  await seek(page, S + 2);
  await expect(page.locator('#edKey')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#edInsp .ed-field[data-prop="x"]')).toHaveClass(/keyed/);
  await setField(page, 'x', 75);
  const kf = await E(page, () => window.formatboxApp.editor.project.overlay[0].kf);
  expect(kf.x.map((k) => [Math.round(k.t * 100) / 100, k.v])).toEqual([[0.2, 0.25], [2, 0.75]]);
  expect(kf.scale.length, 'ромбик ставит ключи всех свойств').toBe(1);
  // между ключами: поле и кадр
  await seek(page, S + 1.1);
  expect(await fieldVal(page, 'x')).toBeCloseTo(50, 0);
  await expect.poll(() => lum(page, 0.5, 0.5), { timeout: 10000 }).toBeGreaterThan(60);
  expect(await lum(page, 0.15, 0.5)).toBeLessThan(30);
  expect(await lum(page, 0.85, 0.5)).toBeLessThan(30);
  await seek(page, S + 2);
  await expect.poll(() => lum(page, 0.75, 0.5), { timeout: 10000 }).toBeGreaterThan(60);
  expect(await lum(page, 0.4, 0.5)).toBeLessThan(30);
  // ромбики на клипе «поверх» - в моменты ключей (от начала клипа)
  const marks = await page.locator('.ed-clip.overlay .kf').evaluateAll((els) => els.map((e) => +e.dataset.local));
  expect(marks.map((x) => Math.round(x * 100) / 100)).toEqual([0.2, 2]);
  const px = await E(page, () => window.formatboxApp.editor.pxPerSec());
  const box = await page.locator('.ed-clip.overlay').boundingBox();
  const d2 = await page.locator('.ed-clip.overlay .kf').nth(1).boundingBox();
  expect(Math.abs(d2.x + d2.width / 2 - (box.x + 2 * px))).toBeLessThan(3);
  // переходы по ключам и щелчок по ромбику
  await seek(page, S + 1.1);
  await page.locator('#edNextKey').click();
  expect(await E(page, () => window.formatboxApp.editor.time)).toBeCloseTo(S + 2, 2);
  await page.locator('#edPrevKey').click();
  expect(await E(page, () => window.formatboxApp.editor.time)).toBeCloseTo(S + 0.2, 2);
  await expect(page.locator('#edPrevKey')).toBeDisabled();
  await seek(page, S + 1);
  await page.locator('.ed-clip.overlay .kf').nth(1).click();
  expect(await E(page, () => window.formatboxApp.editor.time)).toBeCloseTo(S + 2, 2);
  // плавность первого ключа - «Без перехода»: в 1,1 с от начала всё ещё 25
  await seek(page, S + 0.2);
  await page.locator('#edInsp .ed-field:has-text("Плавность") select').selectOption('hold');
  expect(await E(page, () => window.formatboxApp.editor.project.overlay[0].kf.x[0].e)).toBe('hold');
  await seek(page, S + 1.1);
  expect(await fieldVal(page, 'x')).toBeCloseTo(25, 0);
  // сброс во втором ключе: ключей нет, место - то, что было видно (75); Ctrl+Z - ключи вернулись
  await seek(page, S + 2);
  await page.locator('#edClearKeys').click();
  expect(await E(page, () => window.formatboxApp.editor.project.overlay[0].kf)).toBeUndefined();
  expect(await E(page, () => window.formatboxApp.editor.project.overlay[0].x)).toBeCloseTo(0.75, 3);
  await page.locator('#edCanvas').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  expect((await E(page, () => window.formatboxApp.editor.project.overlay[0].kf)).x.length).toBe(2);
  expect(errors).toEqual([]);
});

test('мышь в просмотре при ключах: перетаскивание правит ключ в момент отметки (ключей столько же), без ключей - обычное место', async ({ page }) => {
  await load(page);
  await overlay(page);
  await seek(page, 0.5);
  await page.locator('#edKey').click();
  await seek(page, 2);
  await setField(page, 'y', 30);
  const before = await E(page, () => window.formatboxApp.editor.project.overlay[0].kf.y.length);
  const b = await page.locator('#edCanvas').boundingBox();
  const x0 = await E(page, () => window.formatboxApp.editor.project.overlay[0].x);
  await page.mouse.move(b.x + x0 * b.width, b.y + 0.3 * b.height);
  await page.mouse.down();
  await page.mouse.move(b.x + x0 * b.width, b.y + 0.6 * b.height, { steps: 6 });
  await page.mouse.up();
  const kf = await E(page, () => window.formatboxApp.editor.project.overlay[0].kf);
  expect(kf.y.length).toBe(before);
  expect(kf.y.at(-1).v).toBeCloseTo(0.6, 2);
  expect(kf.y[0].v).toBeCloseTo(0.5, 2);
  // главный клип без ключей: перетаскивание - обычное место
  await page.locator('.ed-th.main .ed-tbtn.hidden').click();
  await E(page, () => { const e = window.formatboxApp.editor; e.select('video', e.project.video[0].id); });
  await setField(page, 'scale', 50);
  // клип 320x240 на 50 %: по ширине 0,31..0,69 кадра, по высоте 0,25..0,75; «поверх» ниже 0,45 - не задеваем
  await page.mouse.move(b.x + 0.45 * b.width, b.y + 0.3 * b.height);
  await page.mouse.down();
  await page.mouse.move(b.x + 0.55 * b.width, b.y + 0.3 * b.height, { steps: 6 });
  await page.mouse.up();
  const v = await E(page, () => window.formatboxApp.editor.project.video[0]);
  expect(v.kf).toBeUndefined();
  expect(v.x).toBeCloseTo(0.6, 2);
});

test('наклон: «Наклон, °» 90 у широкого фото - в кадре оно стоит торчком; в плане экспорта - perspective', async ({ page }) => {
  await load(page);
  await overlay(page);
  await seek(page, 0.5);
  await setField(page, 'scale', 60);
  // фото 320x240 на 60 %: по высоте кадра 0,6, по ширине 0,6 * 4/3 * 9/16 = 0,45 кадра
  await expect.poll(() => lum(page, 0.5 + 0.2, 0.5), { timeout: 10000 }).toBeGreaterThan(60);
  expect(await lum(page, 0.5, 0.5 - 0.36)).toBeLessThan(30);
  await setField(page, 'angle', 90);
  // торчком: по горизонтали 0,6 * 9/16 = 0,34 кадра, по вертикали 0,8 кадра
  await expect.poll(() => lum(page, 0.5, 0.5 - 0.36), { timeout: 10000 }).toBeGreaterThan(60);
  expect(await lum(page, 0.5 + 0.2, 0.5)).toBeLessThan(30);
  // щелчок по торчащему концу выбирает «поверх» (точка поворачивается вместе с ним)
  await E(page, () => { const e = window.formatboxApp.editor; e.select('video', e.project.video[0].id); });
  const b = await page.locator('#edCanvas').boundingBox();
  await page.mouse.click(b.x + 0.5 * b.width, b.y + (0.5 - 0.36) * b.height);
  expect(await E(page, () => window.formatboxApp.editor.selection.map((x) => x.track))).toEqual(['overlay']);
  const plan = await E(page, () => window.formatboxApp.editor.exportPlanNow());
  expect(plan.args.join(' ')).toMatch(/perspective=.*eval=frame/);
});

test('громкость с ключами: звук в просмотре тихий у ключа 0 и громкий у ключа 100', async ({ page }) => {
  await load(page);
  await page.setInputFiles('#edMusic', [fixture('tone.wav')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.audio.length === 1);
  const a = await E(page, () => window.formatboxApp.editor.project.audio[0]);
  await E(page, (id) => window.formatboxApp.editor.select('audio', id), a.id);
  await seek(page, a.start + 0.05);
  await page.locator('#edKey').click();
  await setField(page, 'volume', 0);
  await seek(page, a.start + 1.5);
  await setField(page, 'volume', 100);
  const level = async (t) => {
    await seek(page, t);
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
    const v = await E(page, (src) => window.formatboxApp.editor.audioLevel(src), a.src);
    await page.keyboard.press('Space');
    return v;
  };
  await page.locator('#edCanvas').click({ position: { x: 5, y: 5 } });
  expect(await level(a.start + 0.1)).toBeLessThan(0.15);
  expect(await level(a.start + 1.6)).toBeGreaterThan(0.9);
});

test('галочки списков в свойствах редактора: 13-15 px от правого края, >= 8 px от текста (Алексей 12.12: «золотую середину», П-696)', async ({ page }) => {
  await load(page);
  await overlay(page);
  await seek(page, 0.5);
  await page.locator('#edKey').click();
  const list = await page.evaluate(() => [...document.querySelectorAll('#edInsp .dd-btn')].filter((b) => b.getClientRects().length).map((b) => {
    const r = b.getBoundingClientRect(), ch = b.querySelector('.chev').getBoundingClientRect(), v = b.querySelector('.v').getBoundingClientRect();
    return { right: r.right - ch.right - parseFloat(getComputedStyle(b).borderRightWidth), gap: ch.left - v.right, inside: r.right <= document.querySelector('#edInsp').getBoundingClientRect().right + 0.5 };
  }));
  expect(list.length, 'плавность и наложение').toBeGreaterThanOrEqual(2);
  for (const a of list) { expect(a.right).toBeGreaterThanOrEqual(13); expect(a.right).toBeLessThanOrEqual(15); expect(a.gap).toBeGreaterThanOrEqual(8); expect(a.inside).toBe(true); }
});

test('экспорт в браузере (ffmpeg.wasm) с ключами: MP4 собирается, «поверх» в готовом видео там же, где в просмотре', async ({ page }) => {
  test.setTimeout(300000);
  await load(page);
  await overlay(page);
  await seek(page, 0.2);
  await setField(page, 'x', 25);
  await page.locator('#edKey').click();
  await seek(page, 2.2);
  await setField(page, 'x', 75);
  await setField(page, 'angle', 30);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  // кадры готового видео: яркая точка там, где «поверх» (главная скрыта - фон чёрный)
  const probe = await E(page, async (url) => {
    const v = document.createElement('video');
    v.src = url; v.muted = true;
    await new Promise((r) => { v.onloadeddata = r; });
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180;
    const g = cv.getContext('2d');
    const at = async (t) => {
      await new Promise((r) => { v.onseeked = r; v.currentTime = t; });
      g.drawImage(v, 0, 0, 320, 180);
      const lum = (fx, fy) => { const d = g.getImageData(Math.round(fx * 320), Math.round(fy * 180), 1, 1).data; return d[0] + d[1] + d[2]; };
      return [lum(0.25, 0.5), lum(0.5, 0.5), lum(0.75, 0.5)];
    };
    return { d: v.duration, a: await at(0.25), b: await at(2.15) };
  }, await E(page, () => document.querySelector('#editorRoot').dataset.exportUrl));
  expect(probe.a[0]).toBeGreaterThan(60);
  expect(probe.a[2]).toBeLessThan(40);
  expect(probe.b[2]).toBeGreaterThan(60);
  expect(probe.b[0]).toBeLessThan(40);
});
