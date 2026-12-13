// Законы рабочего места редакторов (П-705, Алексей 12.12: «фоторедактор и видеоредактор выглядят, будто дополнение
// к проекту, а не отдельные режимы»; «элемент, чтобы листать дорожки ... выглядит не очень»; планка - полноценный
// видео- и фоторедактор). Видеоредактор во всё окно без прокрутки страницы: просмотр, свойства, кнопки, дорожки и полоса
// дорожек видны сразу; граница просмотра и дорожек тянется, помнится, ходит стрелками; много дорожек - прокрутка внутри,
// подписи не отстают. Фоторедактор: холст на всё место, масштаб кнопками, колёсиком и клавишами, сдвиг пробелом.
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';

test.describe.configure({ timeout: 180_000 });
const box = (page, sel) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; });
const tlh = (page) => page.locator('#edTimeline').evaluate((e) => e.getBoundingClientRect().height);

async function editor(page, w, h, files = ['scenes.mp4', 'clip.mp4']) {
  await page.setViewportSize({ width: w, height: h });
  await openApp(page, { query: 'view=editor' });
  if (files.length) {
    await page.setInputFiles('#edFile', files.map(fixture));
    await page.waitForFunction((n) => window.formatboxApp.editor.project.video.length === n, files.length, { timeout: 30000 });
  }
}

for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]]) {
  test(`видеоредактор ${w}x${h}: во всё окно без прокрутки, всё видно сразу, кадр в своих пропорциях`, async ({ page }) => {
    await editor(page, w, h);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.body.classList.contains('ws'))).toBe(true);
    // страница не прокручивается и колёсиком, даже если что-то внутри выросло (на 900x700 - наоборот, закон ниже)
    expect(await page.evaluate(() => getComputedStyle(document.body).overflowY)).toBe('hidden');
    const top = await box(page, '.ed-top'), bar = await box(page, '.ed-bar'), tl = await box(page, '#edTimeline');
    const hb = await box(page, '#edHbar'), scr = await box(page, '.ed-screen'), stage = await box(page, '.ed-stage');
    // по порядку сверху вниз, без наложений, низ дорожек и полоса - в окне
    expect(top.b).toBeLessThanOrEqual(bar.y + 0.5);
    expect(bar.b).toBeLessThanOrEqual(tl.y + 0.5);
    expect(tl.b).toBeLessThanOrEqual(h + 0.5);
    expect(hb.y).toBeGreaterThanOrEqual(tl.y);
    expect(hb.b).toBeLessThanOrEqual(tl.b + 0.5);
    expect(hb.h).toBeGreaterThan(10);
    // рабочее место шире прежней страницы (1240): на широком экране не остаётся пустых полей по бокам
    expect(tl.w).toBeGreaterThan(Math.min(w, 1920) - 60);
    // кадр внутри просмотра, пропорции 16:9, просмотр не ниже TOP_MIN
    expect(scr.x).toBeGreaterThanOrEqual(stage.x - 0.5); expect(scr.r).toBeLessThanOrEqual(stage.r + 0.5);
    expect(scr.y).toBeGreaterThanOrEqual(stage.y - 0.5); expect(scr.b).toBeLessThanOrEqual(stage.b + 0.5);
    expect(Math.abs(scr.w / scr.h - 16 / 9)).toBeLessThan(0.02);
    expect(top.h).toBeGreaterThanOrEqual(219);
    // время и кнопка просмотра видны
    const play = await box(page, '#edPlay');
    expect(play.b).toBeLessThanOrEqual(stage.b);
  });
}

test('кадр 9:16 в рабочем месте: высокий кадр вписан по высоте просмотра, не растянут', async ({ page }) => {
  await editor(page, 1440, 900, ['scenes.mp4']);
  await page.selectOption('#edAspect', '9:16');
  await expect.poll(async () => { const s = await box(page, '.ed-screen'); return Math.abs(s.w / s.h - 9 / 16) < 0.02; }).toBe(true);
  const s = await box(page, '.ed-screen'), fit = await box(page, '.ed-fit');
  expect(Math.abs(s.h - fit.h)).toBeLessThan(2);
  expect(s.b).toBeLessThanOrEqual((await box(page, '.ed-stage')).b);
});

test('граница просмотра и дорожек: тянуть мышью, помнится после перезапуска, стрелки, Home/End, двойной щелчок', async ({ page }) => {
  await editor(page, 1440, 900);
  const h0 = await tlh(page);
  const sp = await box(page, '#edDivider');
  expect(sp.h).toBeGreaterThan(8);
  expect(await page.locator('#edDivider').evaluate((e) => getComputedStyle(e).cursor)).toBe('row-resize');
  await page.mouse.move(sp.x + sp.w / 2, sp.y + sp.h / 2);
  await page.mouse.down(); await page.mouse.move(sp.x + sp.w / 2, sp.y + sp.h / 2 - 120, { steps: 8 }); await page.mouse.up();
  const h1 = await tlh(page);
  expect(Math.abs(h1 - (h0 + 120))).toBeLessThan(3);
  const stored = await page.evaluate(() => localStorage.getItem('fb.tlh'));
  expect(Number(stored)).toBeGreaterThan(0);
  // перезапуск: та же высота
  await page.reload(); await page.waitForSelector('body[data-ready="1"]');
  await expect.poll(() => tlh(page)).toBeGreaterThan(h1 - 3);
  expect(Math.abs((await tlh(page)) - h1)).toBeLessThan(3);
  // клавиши
  await page.focus('#edDivider');
  const a = await tlh(page);
  await page.keyboard.press('ArrowDown');
  expect(Math.abs((await tlh(page)) - (a - 24))).toBeLessThan(2);
  await page.keyboard.press('End');
  expect(Math.abs((await tlh(page)) - 150)).toBeLessThan(2);
  await page.keyboard.press('Home');
  const top = await box(page, '.ed-top');
  expect(Math.abs(top.h - 220)).toBeLessThan(3);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  // клавиши границы не уходят в клавиши монтажа (стрелка не двигает время)
  const t0 = await page.evaluate(() => window.formatboxApp.editor.time ?? 0);
  await page.keyboard.press('ArrowUp');
  expect(await page.evaluate(() => window.formatboxApp.editor.time ?? 0)).toBe(t0);
  // двойной щелчок - по умолчанию (40 % рабочего места)
  const s2 = await box(page, '#edDivider');
  await page.mouse.dblclick(s2.x + s2.w / 2, s2.y + s2.h / 2);
  expect(Math.abs((await tlh(page)) - h0)).toBeLessThan(3);
});

test('окно меньше: граница остаётся в пределах (просмотр >= 220 px), дорожки не уходят за окно', async ({ page }) => {
  await editor(page, 1440, 900);
  await page.focus('#edDivider');
  await page.keyboard.press('Home');
  await page.setViewportSize({ width: 1280, height: 640 });
  await expect.poll(async () => (await box(page, '#edTimeline')).b).toBeLessThanOrEqual(640.5);
  expect((await box(page, '.ed-top')).h).toBeGreaterThanOrEqual(219);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
});

test('много дорожек: прокрутка внутри дорожек, подписи идут вместе с дорожками, полоса дорожек на месте', async ({ page }) => {
  await editor(page, 1280, 720, ['scenes.mp4']);
  for (let i = 0; i < 6; i++) await page.locator('.ed-tplus').first().click();
  const vs = page.locator('#edVscroll');
  await expect.poll(() => vs.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeGreaterThan(40);
  const hb0 = await box(page, '#edHbar');
  // колёсиком над подписями: дорожки прокручиваются сами (r6: scrollTop из кода двигал и overflow: hidden)
  // щелчки по «+» уже прокрутили дорожки (Playwright подводит кнопку к глазам и через overflow: hidden) - с нуля
  await vs.evaluate((e) => { e.scrollTop = 0; });
  const lb = await box(page, '#edLabels');
  await page.mouse.move(lb.x + lb.w / 2, Math.max(lb.y, (await box(page, '#edVscroll')).y) + 20);
  await page.mouse.wheel(0, 3000);
  await expect.poll(() => vs.evaluate((e) => e.scrollTop)).toBeGreaterThan(20);
  await vs.evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await page.waitForTimeout(100);
  // каждая подпись на одной высоте со своей дорожкой
  const pairs = await page.evaluate(() => {
    const L = [...document.querySelectorAll('#edLabels > :not(.ed-tadd)')], R = [...document.querySelectorAll('#edLanes > .ed-lane')];
    return { n: [L.length, R.length], d: R.map((r, i) => Math.abs(r.getBoundingClientRect().top + r.getBoundingClientRect().height / 2 - (L[i].getBoundingClientRect().top + L[i].getBoundingClientRect().height / 2))) };
  });
  expect(pairs.n[0]).toBe(pairs.n[1]);
  expect(Math.max(...pairs.d)).toBeLessThan(4);
  const hb1 = await box(page, '#edHbar');
  expect(Math.abs(hb1.y - hb0.y)).toBeLessThan(1);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
});

test('маленькое окно (900x700): прежняя страница с прокруткой, границы нет', async ({ page }) => {
  await editor(page, 900, 700, ['scenes.mp4']);
  await expect(page.locator('#edDivider')).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.body).overflowY)).not.toBe('hidden');
});

// ---------- фоторедактор ----------
async function photo(page, w = 1440, h = 900) {
  await page.setViewportSize({ width: w, height: h });
  await openApp(page, { query: 'view=photo' });
  await page.setInputFiles('#phFile', fixture('photo.jpg'));
  await expect(page.locator('#photoRoot')).toHaveAttribute('data-loaded', 'photo.jpg');
}
const zl = (page) => page.locator('#phZoomFit').textContent().then((s) => parseInt(s, 10));
const drawnView = (page) => page.evaluate(() => {
  // где картинка на холсте: ищем по пикселям не-фон (фон холста прозрачный)
  const c = document.querySelector('#phCanvas'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, x1 = -1, y0 = c.height, y1 = -1;
  for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, x1, y0, y1, cw: c.width, ch: c.height };
});

test('фоторедактор во всё окно: холст на всё место над кнопками, без прокрутки страницы', async ({ page }) => {
  await photo(page, 1440, 900);
  expect(await page.evaluate(() => document.body.classList.contains('ws'))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  const st = await box(page, '#phStage'), bar = await box(page, '.ph-bar');
  expect(st.b).toBeLessThanOrEqual(bar.y + 0.5);
  expect(bar.b).toBeLessThanOrEqual(900.5);
  expect(st.h).toBeGreaterThan(900 - 300);
  const cv = await box(page, '#phCanvas');
  expect(cv.w).toBeGreaterThan(st.w - 30); expect(cv.h).toBeGreaterThan(st.h - 30);
});

test('масштаб фото: + и − меняют, «1:1» - 100 %, подпись - вписать; картинка по центру, пока меньше холста', async ({ page }) => {
  await photo(page);
  await page.click('.ph-tabs [data-tab="color"]');
  const fit = await zl(page);
  expect(fit).toBeGreaterThan(0); expect(fit).toBeLessThan(400);
  const v0 = await drawnView(page);
  expect(Math.abs((v0.x0 + v0.x1) / 2 - v0.cw / 2)).toBeLessThan(4);
  expect(Math.abs((v0.y0 + v0.y1) / 2 - v0.ch / 2)).toBeLessThan(4);
  // подпись обновляется в кадре перерисовки - ждём её
  await page.click('#phZoomIn');
  await expect.poll(() => zl(page)).toBeGreaterThan(fit);
  await page.click('#phZoomOut'); await page.click('#phZoomOut');
  await expect.poll(() => zl(page)).toBeLessThan(fit);
  await page.click('#phZoom1');
  await expect.poll(() => zl(page)).toBe(100);
  await page.click('#phZoomFit');
  await expect.poll(() => zl(page)).toBe(fit);
  // клавиши
  await page.locator('#phCanvas').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+Equal');
  await expect.poll(() => zl(page)).toBeGreaterThan(fit);
  await page.keyboard.press('Control+0');
  await expect.poll(() => zl(page)).toBe(fit);
  await page.keyboard.press('Control+1');
  await expect.poll(() => zl(page)).toBe(100);
});

test('колёсико с Ctrl: крупнее вокруг курсора (точка под курсором стоит); пробел + мышь двигает, пустых полос нет', async ({ page }) => {
  await photo(page);
  await page.click('.ph-tabs [data-tab="color"]');
  const cv = await box(page, '#phCanvas');
  // точка картинки у курсора: левая четверть
  const ax = cv.x + cv.w * 0.3, ay = cv.y + cv.h * 0.4;
  const v0 = await drawnView(page);
  const k = await page.evaluate(() => { const c = document.querySelector('#phCanvas'); return c.width / c.getBoundingClientRect().width; });
  const u0 = ((ax - cv.x) * k - v0.x0) / (v0.x1 - v0.x0);
  await page.mouse.move(ax, ay);
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -100); await page.mouse.wheel(0, -100); await page.keyboard.up('Control');
  await page.waitForTimeout(150);
  const z1 = await zl(page);
  expect(z1).toBeGreaterThan(0);
  // после увеличения картинка шире холста: нет пустых полос по горизонтали
  const v1 = await page.evaluate(() => window.formatboxApp.photo.view);
  expect(v1.x).toBeLessThanOrEqual(0.5);
  expect(v1.x + v1.w).toBeGreaterThanOrEqual(v1.cw - 0.5);
  const u1 = ((ax - cv.x) * k - v1.x) / v1.w;
  expect(Math.abs(u1 - u0)).toBeLessThan(0.02);
  // пробел + левая кнопка - сдвиг
  await page.keyboard.down('Space');
  await expect(page.locator('#phCanvas')).toHaveCSS('cursor', 'grab');
  await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(ax + 150, ay, { steps: 5 }); await page.mouse.up();
  await page.keyboard.up('Space');
  await page.waitForTimeout(150);
  const v2 = await page.evaluate(() => window.formatboxApp.photo.view);
  expect(v2.x).toBeGreaterThan(v1.x + 50);
  expect(v2.x).toBeLessThanOrEqual(0.5);
  // фото не поменялось от сдвига: правок в истории нет
  expect(await page.evaluate(() => window.formatboxApp.photo.history.past.length)).toBe(0);
  // тянуть дальше края - картинка упирается, пустой полосы нет
  await page.keyboard.down('Space');
  await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(ax + 3000, ay, { steps: 5 }); await page.mouse.up();
  await page.keyboard.up('Space');
  await page.waitForTimeout(150);
  const v3 = await page.evaluate(() => window.formatboxApp.photo.view);
  expect(Math.abs(v3.x)).toBeLessThan(0.5);
});

test('пробел на кнопке фоторедактора нажимает кнопку (сдвиг просмотра пробелом не отнимает клавиатуру)', async ({ page }) => {
  await photo(page);
  await page.focus('#phZoomIn');
  const z0 = await zl(page);
  await page.keyboard.press('Space');
  await expect.poll(() => zl(page)).toBeGreaterThan(z0);
});

test('без фото кнопки масштаба недоступны и подпись 100 %', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page, { query: 'view=photo' });
  for (const id of ['#phZoomIn', '#phZoomOut', '#phZoomFit', '#phZoom1']) await expect(page.locator(id)).toBeDisabled();
  await expect(page.locator('#phZoomFit')).toHaveText('100 %');
});

test('id на странице не повторяются (13.12: граница дорожек получила id кнопки «Разрезать» - кнопка перестала гаснуть)', async ({ page }) => {
  await editor(page, 1440, 900, ['scenes.mp4']);
  await page.click('#tabPhoto');
  const dup = await page.evaluate(() => {
    const seen = new Map();
    for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
    return [...seen].filter(([, n]) => n > 1).map(([id, n]) => `${id} x${n}`);
  });
  expect(dup).toEqual([]);
});

// ---------- «Медиа» видеоредактора ----------
const binKeys = (page) => page.evaluate(() => [...document.querySelectorAll('#edBinList .ed-bin-item')].map((e) => e.title));
const proj = (page) => page.evaluate(() => { const p = window.formatboxApp.editor.project; return { v: p.video.length, o: p.overlay.length, a: p.audio.length, ov: p.overlay.map((x) => x.start), au: p.audio.map((x) => x.start) }; });

test('«Медиа»: импорт кладёт файлы только в «Медиа»; «+», двойной щелчок и Enter - на дорожку; ✓ у файла на дорожке', async ({ page }) => {
  await editor(page, 1440, 900, []);
  await expect(page.locator('#edBin')).toBeVisible();
  await expect(page.locator('#edBinList .ed-bin-empty')).toBeVisible();
  await page.setInputFiles('#edBinFile', [fixture('clip.mp4'), fixture('photo.jpg'), fixture('tone.wav')]);
  await expect(page.locator('#edBinList .ed-bin-item')).toHaveCount(3);
  expect(await binKeys(page)).toEqual(['clip.mp4', 'photo.jpg', 'tone.wav']);
  await expect(page.locator('#edBinCount')).toHaveText('3');
  expect(await proj(page)).toMatchObject({ v: 0, o: 0, a: 0 });
  // «+» у видео - в конец главной дорожки; ✓ появляется
  const vid = page.locator('#edBinList .ed-bin-item[title="clip.mp4"]');
  await vid.hover(); await vid.locator('.ed-bin-add').click();
  expect((await proj(page)).v).toBe(1);
  await expect(page.locator('#edBinList .ed-bin-item[title="clip.mp4"] .ed-bin-used')).toHaveCount(1);
  // двойной щелчок по фото - второй клип; Enter по звуку - звук в отметку времени
  await page.locator('#edBinList .ed-bin-item[title="photo.jpg"]').dblclick();
  expect((await proj(page)).v).toBe(2);
  await page.evaluate(() => { window.formatboxApp.editor.time = 1.5; });
  const t0 = await page.evaluate(() => window.formatboxApp.editor.time);
  await page.locator('#edBinList .ed-bin-item[title="tone.wav"]').focus();
  await page.keyboard.press('Enter');
  const p = await proj(page);
  expect(p.a).toBe(1);
  expect(Math.abs(p.au[0] - t0)).toBeLessThan(0.05);
  // плитки остались в «Медиа»
  await expect(page.locator('#edBinList .ed-bin-item')).toHaveCount(3);
});

test('«Медиа»: перетащить на дорожку «поверх» - поверх в точку броска; звук на дорожку звука - в точку броска', async ({ page }) => {
  await editor(page, 1440, 900, ['scenes.mp4']);
  await page.locator('.ed-tplus[data-kind="overlay"]').click();
  await page.setInputFiles('#edBinFile', [fixture('photo.jpg'), fixture('tone.wav')]);
  // scenes.mp4 тоже в «Медиа»: всё открытое через «Видео и фото» попадает и туда
  await expect(page.locator('#edBinList .ed-bin-item')).toHaveCount(3);
  const lane = page.locator('#edLanes .ed-lane[data-kind="overlay"]');
  const lb = await lane.boundingBox();
  await page.locator('#edBinList .ed-bin-item[title="photo.jpg"]').dragTo(lane, { targetPosition: { x: lb.width * 0.4, y: lb.height / 2 } });
  await expect.poll(async () => (await proj(page)).o).toBe(1);
  const want = await page.evaluate((x) => x / window.formatboxApp.editor.pxPerSec(), lb.width * 0.4);
  expect(Math.abs((await proj(page)).ov[0] - want)).toBeLessThan(0.15);
  const al = page.locator('#edLanes .ed-lane[data-kind="audio"]').first();
  const ab = await al.boundingBox();
  await page.locator('#edBinList .ed-bin-item[title="tone.wav"]').dragTo(al, { targetPosition: { x: ab.width * 0.25, y: ab.height / 2 } });
  await expect.poll(async () => (await proj(page)).a).toBe(1);
  const wantA = await page.evaluate((x) => x / window.formatboxApp.editor.pxPerSec(), ab.width * 0.25);
  expect(Math.abs((await proj(page)).au[0] - wantA)).toBeLessThan(0.15);
});

test('«Медиа»: отбор по виду, файлы, брошенные на панель, - только в «Медиа»; в маленьком окне панели нет', async ({ page }) => {
  await editor(page, 1440, 900, []);
  await page.setInputFiles('#edBinFile', [fixture('clip.mp4'), fixture('photo.jpg'), fixture('tone.wav'), fixture('short.mp4')]);
  await expect(page.locator('#edBinList .ed-bin-item')).toHaveCount(4);
  await page.click('#edBinKinds [data-kind="audio"]');
  expect(await binKeys(page)).toEqual(['tone.wav']);
  await page.click('#edBinKinds [data-kind="video"]');
  expect(await binKeys(page)).toEqual(['clip.mp4', 'short.mp4']);
  await page.click('#edBinKinds [data-kind="image"]');
  expect(await binKeys(page)).toEqual(['photo.jpg']);
  await expect(page.locator('#edBinKinds [data-kind="image"]')).toHaveAttribute('aria-selected', 'true');
  await page.click('#edBinKinds [data-kind="all"]');
  // бросить файл на саму панель - в «Медиа», не на дорожку
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 36;
    const b = await new Promise((r) => c.toBlob(r));
    const dt = new DataTransfer(); dt.items.add(new File([b], 'drop.png', { type: 'image/png' }));
    document.querySelector('#edBinList').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('#edBinList .ed-bin-item')).toHaveCount(5);
  expect((await proj(page)).v).toBe(0);
  await page.setViewportSize({ width: 900, height: 700 });
  await expect(page.locator('#edBin')).toBeHidden();
});

test('большое фото (длинная сторона 2400 > копии просмотра 1600): «1:1» - пиксель фото на пиксель экрана, подпись 100 %', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page, { query: 'view=photo' });
  const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1600; const g = c.getContext('2d');
    g.fillStyle = '#3a7'; g.fillRect(0, 0, 2400, 1600); g.fillStyle = '#c33'; g.fillRect(1100, 700, 200, 200); return c.toDataURL('image/png').split(',')[1]; });
  await page.setInputFiles('#phFile', { name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
  await expect(page.locator('#photoRoot')).toHaveAttribute('data-loaded', 'big.png');
  expect(await page.evaluate(() => window.formatboxApp.photo.preview.width)).toBeLessThan(2400);
  await page.click('#phZoom1');
  await expect.poll(() => zl(page)).toBe(100);
  // пикселей экрана (CSS) на пиксель фото: масштаб копии * доля копии * CSS-ширина холста / его пиксели
  const k = await page.evaluate(() => { const v = window.formatboxApp.photo.view, p = window.formatboxApp.photo.preview;
    return v.k * (p.width / 2400) * (document.querySelector('#phCanvas').clientWidth / v.cw); });
  expect(Math.abs(k - 1)).toBeLessThan(0.02);
});

for (const theme of ['retro95', 'mac84']) {
  test(`ретро-подача ${theme}: кадр, дорожки, клипы и «Медиа» с прямыми углами`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page, { theme, query: 'view=editor' });
    await page.setInputFiles('#edFile', [fixture('scenes.mp4'), fixture('tone.wav')]);
    await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1, null, { timeout: 30000 });
    const round = await page.evaluate(() => [...document.querySelectorAll('.ed-screen, .ed-lane, .ed-clip, .ed-bin-item, .ed-bin-th, .ed-tplus, #viewEditor button')]
      .filter((e) => e.getClientRects().length && parseFloat(getComputedStyle(e).borderTopLeftRadius) > 0).map((e) => e.className || e.id));
    expect(round).toEqual([]);
  });
}
