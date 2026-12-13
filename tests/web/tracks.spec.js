// Видеоредактор, этап 2 (дорожки) - законы окна: «поверх» в кадре там, где x/y/размер, скрыть - пропало;
// шапки дорожек на одной высоте со своими полосами; замок; заглушить; отделить звук; перенос между дорожками;
// экспорт с «поверх» в браузере (ffmpeg.wasm) нужной длины
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
async function load(page) {
  const errors = await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', [fixture('clip.mp4'), fixture('photo.jpg')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 2);
  await page.setInputFiles('#edMusic', [fixture('tone.wav')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.audio.length === 1);
  return errors;
}
async function addOverlay(page, file = 'short.mp4') {
  const n = await E(page, () => window.formatboxApp.editor.project.overlay.length);
  await page.setInputFiles('#edOverlayFile', [fixture(file)]);
  await page.waitForFunction((k) => window.formatboxApp.editor.project.overlay.length === k + 1, n);
  return E(page, () => window.formatboxApp.editor.project.overlay.at(-1));
}
// Средний цвет кадра просмотра в прямоугольнике (доли кадра)
const patch = (page, [x0, y0, x1, y1]) => E(page, ([a, b, c, d]) => {
  const cv = document.querySelector('#edCanvas');
  const g = cv.getContext('2d');
  const px = g.getImageData(Math.round(a * cv.width), Math.round(b * cv.height), Math.round((c - a) * cv.width), Math.round((d - b) * cv.height)).data;
  const s = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) { s[0] += px[i]; s[1] += px[i + 1]; s[2] += px[i + 2]; }
  return s.map((v) => v / (px.length / 4));
}, [x0, y0, x1, y1]);
const diff = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

test('поверх: в кадре там, где место и размер (белая рамка фото поверх чёрных полей), скрыть дорожку - пропало', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors = await load(page);
  await E(page, () => { window.formatboxApp.editor.time = 0.5; });
  // фото (цветные полосы) поверх, маленькое, в левом верхнем углу - там у clip.mp4 (4:3 в 16:9) чёрное поле
  const o = await addOverlay(page, 'photo.jpg');
  expect(o.start).toBeCloseTo(0.5, 6);
  await E(page, (id) => window.formatboxApp.editor.select('overlay', id), o.id);
  const set = async (n, v) => { const i = page.locator('#edInsp input[type="number"]').nth(n); await i.fill(String(v)); await i.dispatchEvent('change'); };
  // поля фото: начало, длина, X, Y, размер, непрозрачность
  await set(2, 6); await set(3, 10); await set(4, 15);
  await E(page, () => { window.formatboxApp.editor.time = 1; });
  await page.waitForTimeout(300);
  const inBox = await patch(page, [0.03, 0.04, 0.09, 0.16]);       // внутри прямоугольника «поверх» (центр 6 %, 10 %)
  const outBox = await patch(page, [0.03, 0.6, 0.09, 0.7]);        // то же поле ниже - чёрное
  expect(diff(inBox, outBox)).toBeGreaterThan(120);
  // скрыть дорожку «поверх» - на том месте снова чёрное поле
  await page.locator('.ed-th.overlay .ed-tbtn.hidden').click();
  await page.waitForTimeout(200);
  const hidden = await patch(page, [0.03, 0.04, 0.09, 0.16]);
  expect(diff(hidden, outBox)).toBeLessThan(30);
  // непрозрачность 0 - тоже не видно
  await page.locator('.ed-th.overlay .ed-tbtn.hidden').click();
  await E(page, (id) => window.formatboxApp.editor.select('overlay', id), o.id);
  await set(5, 0);
  await page.waitForTimeout(200);
  expect(diff(await patch(page, [0.03, 0.04, 0.09, 0.16]), outBox)).toBeLessThan(30);
  expect(errors).toEqual([]);
});

for (const width of [1600, 380]) {
  test(`шапки дорожек на одной высоте со своими полосами, сколько дорожек ни добавь (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await load(page);
    await addOverlay(page);
    for (const kind of ['overlay', 'audio', 'text', 'audio']) await page.locator(`.ed-tplus[data-kind="${kind}"]`).click();
    const r = await E(page, () => {
      const heads = [...document.querySelectorAll('#edLabels .ed-th')];
      const lanes = [...document.querySelectorAll('#edLanes .ed-lane')];
      const mid = (e) => { const b = e.getBoundingClientRect(); return (b.top + b.bottom) / 2; };
      const btns = heads.flatMap((h) => [...h.querySelectorAll('button')]).filter((b) => b.getClientRects().length && getComputedStyle(b).display !== 'none').map((b) => b.getBoundingClientRect());
      return {
        n: [heads.length, lanes.length], kinds: [heads.map((h) => h.dataset.tid).join(), lanes.map((l) => l.dataset.tid).join()],
        off: Math.max(...heads.map((h, i) => Math.abs(mid(h) - mid(lanes[i])))),
        tiny: btns.filter((b) => b.width < 18 || b.height < 18).length,
        cols: ['locked', 'muted', 'hidden'].map((k) => new Set([...document.querySelectorAll(`#edLabels .ed-tbtn.${k}`)].map((b) => Math.round(b.getBoundingClientRect().left))).size),
        tracks: window.formatboxApp.editor.project.tracks.length,
      };
    });
    expect(r.n[0]).toBe(r.tracks);
    expect(r.n[1]).toBe(r.tracks);
    expect(r.kinds[0]).toBe(r.kinds[1]);
    expect(r.off).toBeLessThan(2);
    expect(r.tiny).toBe(0);
    expect(r.cols).toEqual([1, 1, 1]);                               // каждый значок - в своём столбце
  });
}

test('замок: клип не тянется, Del не удаляет, свойства серые; снял замок - правится', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await load(page);
  await page.locator('.ed-th.audio .ed-tbtn.locked').click();
  const before = await E(page, () => JSON.stringify(window.formatboxApp.editor.project.audio));
  const clip = page.locator('.ed-clip.audio');
  await clip.scrollIntoViewIfNeeded();
  const b = await clip.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 120, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.press('Delete');
  expect(await E(page, () => JSON.stringify(window.formatboxApp.editor.project.audio))).toBe(before);
  await expect(page.locator('#edInsp input[type="number"]').first()).toBeDisabled();
  await expect(page.locator('.ed-lane[data-kind="audio"]')).toHaveClass(/locked/);
  await page.locator('.ed-th.audio .ed-tbtn.locked').click();
  await page.locator('.ed-clip.audio').click();
  await page.keyboard.press('Delete');
  expect(await E(page, () => window.formatboxApp.editor.project.audio.length)).toBe(0);
});

test('заглушить дорожку: в экспорт звук не идёт; громкость дорожки множится; отделить звук - кусок на дорожке звука, Ctrl+Z - назад', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await load(page);
  const plan = () => E(page, () => { const p = window.formatboxApp.editor.exportPlanNow(); return { n: p.inputs, g: p.args[p.args.indexOf('-filter_complex') + 1] }; });
  const p0 = await plan();
  await page.locator('.ed-th.audio .ed-tbtn.muted').click();
  expect((await plan()).n).toBe(p0.n - 1);
  await page.locator('.ed-th.audio .ed-tbtn.muted').click();
  // громкость дорожки 50 % при громкости куска 100 %
  await page.locator('.ed-th.audio .ed-tname').click();
  const vol = page.locator('#edInsp input[type="number"]').first();
  await vol.fill('50'); await vol.dispatchEvent('change');
  expect((await plan()).g).toMatch(/\[\d+:a\]atrim=start=0:end=2,asetpts=PTS-STARTPTS,volume=0\.5/);
  // заглушить главную - звука clip.mp4 в смеси нет
  await page.locator('.ed-th.main .ed-tbtn.muted').click();
  expect((await plan()).g).not.toMatch(/\[0:a\]/);
  await page.locator('.ed-th.main .ed-tbtn.muted').click();
  // отделить звук clip.mp4
  await page.locator('.ed-clip.video').first().click();
  await page.locator('#edInsp [data-act="ed.detach"]').click();
  const p = await E(page, () => window.formatboxApp.editor.project);
  expect(p.video[0].audioOff).toBe(true);
  const a = p.audio.find((x) => x.name === 'clip.mp4');
  expect(a.start).toBe(0);
  expect(a.out - a.in).toBeCloseTo(3, 1);
  await expect(page.locator('.ed-clip.audio')).toHaveCount(2);
  expect((await plan()).g).not.toMatch(/\[0:a\]/);                  // у самого клипа звук выключен
  await page.keyboard.press('Control+z');
  expect(await E(page, () => window.formatboxApp.editor.project.video[0].audioOff)).toBeFalsy();
});

test('перенос: звук, отпущенный над другой дорожкой звука, переходит на неё; над главной - остаётся', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await load(page);
  await page.locator('.ed-tplus[data-kind="audio"]').click();
  const [t1, t2] = await E(page, () => window.formatboxApp.editor.project.tracks.filter((t) => t.kind === 'audio').map((t) => t.id));
  const drag = async (target) => {
    const clip = page.locator('.ed-clip.audio');
    await clip.scrollIntoViewIfNeeded();
    const b = await clip.boundingBox();
    const l = await page.locator(target).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, l.y + l.height / 2, { steps: 6 });
    await page.mouse.up();
    return E(page, () => window.formatboxApp.editor.project.audio[0].track);
  };
  expect(await drag(`.ed-lane[data-tid="${t2}"]`)).toBe(t2);
  expect(await drag('#laneVideo')).toBe(t2);
  expect(await drag(`.ed-lane[data-tid="${t1}"]`)).toBe(t1);
});

test('экспорт с «поверх» в браузере: MP4 собирается, длина = длине проекта', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await load(page);
  await E(page, () => { window.formatboxApp.editor.time = 1; });
  await addOverlay(page);
  const d0 = await E(page, () => { const e = window.formatboxApp.editor; const p = e.project; return Math.max(6, ...p.overlay.map((o) => o.start + (o.out - o.in) / o.speed)); });
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 200000 }), page.click('#edExport')]);
  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  const d = await E(page, async (url) => {
    const v = document.createElement('video');
    v.src = url;
    await new Promise((r) => { v.onloadedmetadata = r; });
    return v.duration;
  }, await E(page, () => document.querySelector('#editorRoot').dataset.exportUrl));
  expect(Math.abs(d - d0)).toBeLessThan(0.3);
});
