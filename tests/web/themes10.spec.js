// Законы 10 тем и режимов FormatBox (П-705, Алексей 12.12.2026: «ПОЧЕМУ СТАРЫЕ ТЕМЫ, их больше нигде не должно быть»;
// «фоторедактор и видеоредактор выглядят, будто дополнение к проекту, а не отдельные режимы»; «элемент, чтобы листать
// дорожки ... выглядит не очень»). Набор тем и тема по умолчанию, перенос старых имён, карточки выбора темы с мини-окном
// в цветах темы, читаемость КАЖДОЙ видимой надписи во всех 10 темах на всех экранах, галочка списков в 13-15 px от края,
// эффекты (не над рабочей областью, выключаются), шапка режима, равные карточки режимов, своя полоса дорожек.
import { test, expect } from '@playwright/test';
import { openApp, fixture } from './helpers.js';
import { textAudit } from './themes-audit.js';

export const IDS = ['emerald-glass', 'sunset', 'ocean-glass', 'cotton', 'brand-dark', 'winter-night', 'oled', 'term-amber', 'mac84', 'retro95'];
const OLD = { glass: 'emerald-glass', formal: 'brand-dark', light: 'cotton', night: 'oled', warm: 'sunset' };
test.describe.configure({ timeout: 240_000 });

const audit = (page) => page.evaluate(`(${textAudit.toString()})({ shell: 'body', popups: '.pop' })`);
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 250)))));

test('10 тем по порядку выбора Алексея; первый запуск - MechtaFork тёмная (подача brand)', async ({ page }) => {
  const errors = await openApp(page);
  expect(await page.evaluate(() => window.AppTheme.THEMES.map((t) => t.id))).toEqual(IDS);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'brand-dark');
  await expect(page.locator('html')).toHaveAttribute('data-style', 'brand');
  await expect(page.locator('#themeSel option')).toHaveCount(10);
  expect(errors).toEqual([]);
});

for (const [old, now] of Object.entries(OLD)) {
  test(`старая тема «${old}» переходит в «${now}» и пересохраняется один раз`, async ({ page }) => {
    await openApp(page, { theme: old });
    await expect(page.locator('html')).toHaveAttribute('data-theme', now);
    expect(await page.evaluate(() => localStorage.getItem('fb.theme'))).toBe(now);
  });
}

test('мусор в настройке темы - тема по умолчанию; __proto__ и toString - не темы', async ({ page }) => {
  for (const bad of ['__proto__', 'toString', '', 'neon']) {
    await page.goto('about:blank');
    await openApp(page, { theme: bad });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'brand-dark');
  }
});

test('старых тем нигде нет: ни в списке, ни в подписях, ни в классах страницы', async ({ page }) => {
  await openApp(page);
  const found = await page.evaluate((old) => {
    const out = [];
    for (const o of document.querySelectorAll('#themeSel option, #menuTheme option')) if (old.includes(o.value)) out.push(o.value);
    for (const sh of document.styleSheets) {
      let rules; try { rules = sh.cssRules; } catch { continue; }
      for (const r of rules) for (const o of old) if (r.cssText && r.cssText.includes(`data-theme="${o}"`)) out.push(r.cssText.slice(0, 60));
    }
    return out;
  }, Object.keys(OLD));
  expect(found).toEqual([]);
});

test('выбор темы - карточки: 10 штук, мини-окно в цветах СВОЕЙ темы, ✓ у текущей, щелчок меняет и запоминает', async ({ page }) => {
  await openApp(page);
  await page.click('#themeBtn');
  const cards = page.locator('.theme-pop .tcard');
  await expect(cards).toHaveCount(10);
  const info = await page.evaluate(() => [...document.querySelectorAll('.theme-pop .tcard')].map((c) => {
    const t = window.AppTheme.find(c.dataset.themeId), pv = c.querySelector('.tprev');
    const cs = getComputedStyle(pv), acc = getComputedStyle(pv.querySelector('.tp-bar u')).backgroundColor;
    const toRgb = (h) => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`;
    return { id: t.id, bg: cs.backgroundColor === toRgb(t.sw[0]), acc: acc === toRgb(t.sw[2]), sel: c.getAttribute('aria-selected'), check: getComputedStyle(c.querySelector('.tc-check')).visibility, name: c.querySelector('b').textContent };
  }));
  for (const c of info) {
    expect(c.bg, `${c.id}: фон мини-окна`).toBe(true);
    expect(c.acc, `${c.id}: акцент мини-окна`).toBe(true);
    expect(c.check, c.id).toBe(c.id === 'brand-dark' ? 'visible' : 'hidden');
  }
  await page.click('.tcard[data-theme-id="mac84"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'mac84');
  await expect(page.locator('html')).toHaveAttribute('data-style', 'mac84');
  await expect(page.locator('#themeBtn .v')).toHaveText('Макинтош 84');
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'mac84');
});

test('карточки тем с клавиатуры: стрелки ходят по сетке, Enter выбирает, Esc закрывает и возвращает фокус', async ({ page }) => {
  await openApp(page);
  await page.click('#themeBtn');
  await expect(page.locator('.tcard[data-theme-id="brand-dark"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.tcard[data-theme-id="winter-night"]')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.tcard[data-theme-id="cotton"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'cotton');
  await page.keyboard.press('Escape');
  await expect(page.locator('.theme-pop')).toHaveCount(0);
  await expect(page.locator('#themeBtn')).toBeFocused();
});

test('мини-значок кнопки темы - в цветах текущей темы, в шапке и на стартовом экране одинаковый', async ({ page }) => {
  await openApp(page, { menu: true, theme: 'sunset', query: 'manual=1' });
  const sw = await page.evaluate(() => [...document.querySelectorAll('#themeBtn .tsw, #menuThemeBtn .tsw')].map((s) => s.getAttribute('style')));
  const t = await page.evaluate(() => window.AppTheme.find('sunset').sw);
  expect(sw).toHaveLength(2);
  expect(sw[0]).toBe(sw[1]);
  for (const c of t) expect(sw[0]).toContain(c);
});

// экраны для закона читаемости
async function screens(page) {
  const out = [];
  await page.evaluate(() => window.formatboxApp.closeMenu('convert'));
  await settle(page); out.push(['конвертер', await audit(page)]);
  await page.evaluate(() => window.formatboxApp.setView('tools'));
  await settle(page); out.push(['инструменты', await audit(page)]);
  await page.evaluate(() => window.formatboxApp.setView('editor'));
  await page.setInputFiles('#edFile', [fixture('scenes.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1, null, { timeout: 30000 });
  await settle(page); out.push(['видеоредактор', await audit(page)]);
  await page.evaluate(() => window.formatboxApp.setView('photo'));
  await page.locator('#photoRoot input[type=file]').first().setInputFiles(fixture('photo.jpg'));
  await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.loaded, null, { timeout: 30000 });
  await settle(page); out.push(['фоторедактор', await audit(page)]);
  await page.click('#themeBtn');
  await settle(page); out.push(['выбор темы', await audit(page)]);
  await page.keyboard.press('Escape');
  return out;
}

for (const id of IDS) {
  test(`каждая видимая надпись читается: тема ${id}, все режимы и выбор темы`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    const errors = await openApp(page, { menu: true, theme: id, query: 'manual=1' });
    await settle(page);
    const res = [['стартовый экран', await audit(page)], ...await screens(page)];
    const bad = res.filter(([, b]) => b.length).map(([w, b]) => `${w}: ${b.slice(0, 6).join('; ')}`);
    expect(bad, id).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('галочка списков: правый край в 13-15 px от края кнопки, до текста >= 8 px (кнопка темы, списки)', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page, { query: 'view=editor' });
  const bad = await page.evaluate(() => {
    const out = [];
    for (const b of document.querySelectorAll('.dd-btn, .theme-btn, .fmt-btn')) {
      const r = b.getBoundingClientRect();
      if (!r.width) continue;
      const ch = b.querySelector('.chev'), v = b.querySelector('.v');
      if (!ch) continue;
      const c = ch.getBoundingClientRect(), gap = r.right - c.right;
      if (gap < 13 || gap > 15) out.push(`${b.className}: ${gap.toFixed(1)} px от края`);
      if (v) { const range = document.createRange(); range.selectNodeContents(v); const tr = range.getBoundingClientRect(); if (c.left - Math.min(tr.right, v.getBoundingClientRect().right) < 8) out.push(`${b.className}: тесно до текста`); }
    }
    return out;
  });
  expect(bad).toEqual([]);
});

test('эффекты: снег зимы за панелями и не над просмотром, дорожками, холстом; выключатель прячет слой и запоминается', async ({ page }) => {
  await openApp(page, { theme: 'winter-night', query: 'view=editor' });
  await settle(page);
  const st = await page.evaluate(() => {
    const l = document.getElementById('fx-layer'), cs = getComputedStyle(l);
    // середина элемента вне многоугольника слоя (чётно-нечётно) - значит, над ним дыра
    const poly = l.style.clipPath.replace(/^polygon\(evenodd,\s*/, '').replace(/\)$/, '').split(',').map((p) => p.trim().split(/\s+/).map(parseFloat));
    const inside = (x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
    const hole = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return !inside(r.left + r.width / 2, r.top + r.height / 2); };
    return { on: l.classList.contains('fx-snow'), z: cs.zIndex, scr: hole('.ed-screen'), lanes: hole('.ed-scroll') };
  });
  expect(st.on).toBe(true);
  expect(st.z).toBe('0');
  expect(st.scr, 'дыра над просмотром').toBe(true);
  expect(st.lanes, 'дыра над дорожками').toBe(true);
  await page.click('#themeBtn');
  await page.locator('.tp-fx input').uncheck();
  await expect(page.locator('#fx-layer')).toBeHidden();
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page.locator('html')).toHaveClass(/no-fx/);
});

test('нет бесконечного движения, кроме снега зимы (Алексей 11.12: «волна идет сверху постоянно - все такие элементы вырезай»)', async ({ page }) => {
  for (const id of IDS) {
    await page.goto('about:blank');
    await openApp(page, { theme: id, query: 'view=editor' });
    const anims = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations === Infinity)
      .map((a) => ({ name: a.animationName, el: a.effect.target?.id || a.effect.target?.className })));
    for (const a of anims) expect(id === 'winter-night' && /fb-snow/.test(a.name), `${id}: ${a.name} на ${a.el}`).toBe(true);
  }
});

const VIEWS = { convert: 'Конвертер', editor: 'Видеоредактор', photo: 'Фоторедактор', tools: 'Инструменты' };
test('шапка режима: название, строка, значок режима, выбранный переход; заголовок окна по режиму', async ({ page }) => {
  await openApp(page);
  for (const [v, name] of Object.entries(VIEWS)) {
    await page.evaluate((x) => window.formatboxApp.setView(x), v);
    await expect(page.locator('#modeName')).toHaveText(name);
    await expect(page.locator('#modeSub')).not.toBeEmpty();
    await expect(page.locator('#modeBadge svg')).toHaveCount(1);
    await expect(page.locator(`.mode-switch [data-view="${v}"]`)).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveTitle(`${name} - FormatBox`);
  }
  // переход значком
  await page.click('.mode-switch [data-view="photo"]');
  await expect(page.locator('#viewPhoto')).toBeVisible();
  await expect(page.locator('#modeName')).toHaveText('Фоторедактор');
});

for (const [w, h] of [[1440, 900], [1000, 760], [390, 800]]) {
  test(`стартовый экран: 4 режима равными карточками (${w}x${h}), у каждого картинка, «что умеет» и «Открыть»`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openApp(page, { menu: true, query: 'manual=1' });
    const cards = await page.evaluate(() => [...document.querySelectorAll('#menu .mode')].map((c) => {
      const r = c.getBoundingClientRect();
      return { mode: c.dataset.mode, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), art: !!c.querySelector('.mode-art')?.getBoundingClientRect().height, go: c.querySelector('.mode-go')?.textContent.trim() };
    }));
    expect(cards.map((c) => c.mode)).toEqual(['convert', 'editor', 'photo', 'tools']);
    for (const c of cards) {
      expect(Math.abs(c.w - cards[0].w), `ширина ${c.mode}`).toBeLessThanOrEqual(1);
      expect(c.art, `картинка ${c.mode}`).toBe(true);
      expect(c.go).toMatch(/Открыть/);
    }
    // в одном ряду - одной высоты
    for (const c of cards) for (const d of cards) if (c.top === d.top) expect(Math.abs(c.h - d.h)).toBeLessThanOrEqual(1);
    // режимы выше быстрого конвертера: это главное на экране
    const dropTop = await page.locator('#menuDrop').evaluate((e) => e.getBoundingClientRect().top);
    expect(Math.max(...cards.map((c) => c.top))).toBeLessThan(dropTop);
  });
}

test('файл, брошенный на карточку режима, открывается в этом режиме: видео - на дорожку, фото - в фоторедактор', async ({ page }) => {
  await openApp(page, { menu: true, query: 'manual=1' });
  const drop = async (sel, file, type) => {
    const dt = await page.evaluateHandle(async ([b64, name, t]) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const d = new DataTransfer(); d.items.add(new File([bin], name, { type: t })); return d;
    }, [(await import('node:fs')).readFileSync(fixture(file)).toString('base64'), file, type]);
    await page.dispatchEvent(sel, 'drop', { dataTransfer: dt });
  };
  await drop('#menuEditor', 'short.mp4', 'video/mp4');
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#viewEditor')).toBeVisible();
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1, null, { timeout: 30000 });
  await page.click('#brandBtn');
  await drop('#menuPhoto', 'photo.jpg', 'image/jpeg');
  await expect(page.locator('#viewPhoto')).toBeVisible();
  await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.loaded === 'photo.jpg', null, { timeout: 30000 });
  expect(await page.locator('#queue .job').count()).toBe(0);
});

test('полоса дорожек: своя (системная скрыта), ползунок = видимая часть, тянуть - листать, край - масштаб, щелчок - перейти', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', [fixture('scenes.mp4'), fixture('clip.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 2, null, { timeout: 30000 });
  expect(await page.locator('.ed-scroll').evaluate((e) => getComputedStyle(e).scrollbarWidth)).toBe('none');
  await expect(page.locator('#edHbar')).toHaveAttribute('data-full', '1');
  for (let i = 0; i < 4; i++) await page.click('#edZoomIn');
  const g = () => page.evaluate(() => {
    const sc = document.querySelector('.ed-scroll'), th = document.querySelector('#edHthumb'), bar = document.querySelector('#edHbar');
    return { sl: sc.scrollLeft, sw: sc.scrollWidth, cw: sc.clientWidth, left: th.offsetLeft, w: th.offsetWidth, bw: bar.clientWidth, full: bar.dataset.full };
  });
  await expect.poll(async () => { const x = await g(); return x.full === '' && Math.abs(x.w / x.bw - x.cw / x.sw) < 0.02 + 28 / x.bw; }).toBe(true);
  let a = await g();
  expect(Math.abs(a.w / a.bw - a.cw / a.sw)).toBeLessThan(0.02 + 28 / a.bw);
  // тянуть ползунок вправо - шкала листается вправо
  await page.evaluate(() => { document.querySelector('.ed-scroll').scrollLeft = 0; });
  a = await g();
  await page.locator('#edHbar').scrollIntoViewIfNeeded();
  const tb = await page.locator('#edHthumb .ed-hgrip').boundingBox();
  await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
  await page.mouse.down(); await page.mouse.move(tb.x + 120, tb.y + 3, { steps: 6 }); await page.mouse.up();
  const b = await g();
  expect(b.sl).toBeGreaterThan(a.sl + 50);
  expect(Math.abs(b.left - (a.left + 120 - tb.width / 2 + tb.width / 2))).toBeLessThan(8);
  // правый край вправо - мельче (видно больше), левый край стоит
  const zoom0 = b.cw / b.sw;
  const r = await page.locator('#edHthumb .ed-hh.r').boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down(); await page.mouse.move(r.x + 80, r.y + 3, { steps: 6 }); await page.mouse.up();
  const c = await g();
  expect(c.cw / c.sw).toBeGreaterThan(zoom0 * 1.1);
  expect(Math.abs(c.left - b.left)).toBeLessThan(6);
  // щелчок у правого конца полосы - шкала в конце
  const bar = await page.locator('#edHbar').boundingBox();
  await page.mouse.click(bar.x + bar.width - 4, bar.y + bar.height / 2);
  const d = await g();
  expect(d.sl).toBeGreaterThan(d.sw - d.cw - 3);
});

for (const id of IDS) {
  test(`полоса дорожек видна в теме ${id}: ползунок отличим от дорожки (>= 1,6:1), дорожка - от фона панели`, async ({ page }) => {
    await openApp(page, { theme: id, query: 'view=editor' });
    await page.setInputFiles('#edFile', [fixture('scenes.mp4')]);
    await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1, null, { timeout: 30000 });
    await page.click('#edZoomIn'); await page.click('#edZoomIn');
    await page.locator('#edHbar').scrollIntoViewIfNeeded();
    const shot = await page.locator('#edHbar').screenshot();
    const ratio = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const th = document.querySelector('#edHthumb'), bar = document.querySelector('#edHbar');
      const k = img.width / bar.getBoundingClientRect().width;
      const px = (u, v) => { const d = x.getImageData(Math.round(u * k), Math.round(v * k), 1, 1).data; return d; };
      const L = (d) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(d[0]) + 0.7152 * f(d[1]) + 0.0722 * f(d[2]); };
      const tl = th.offsetLeft, tw = th.offsetWidth, h = bar.clientHeight;
      const thumb = px(tl + tw * 0.25, h / 2), track = px(tl + tw + 6 < bar.clientWidth ? tl + tw + 6 : Math.max(2, tl - 6), h / 2);
      const a = L(thumb), b = L(track);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }, shot.toString('base64'));
    expect(ratio, id).toBeGreaterThanOrEqual(1.6);
  });
}
