// Стартовый экран и справка «Как пользоваться» (заход 14, 18.11): меню со своим характером - лента везёт
// карточки файлов в коробку FormatBox; меню читается над живым фоном (правило семейства menuBackdrop);
// справка называет каждое поле панели; стрелки списков и полей чисел с воздухом; телефон 360.
// Только headless Chromium.
import { test, expect } from '@playwright/test';
import { openApp, addFiles, setOpt, selectJob, menuBackdrop, fixture } from './helpers.js';

const THEMES = ['brand-dark', 'emerald-glass', 'sunset', 'ocean-glass', 'cotton', 'winter-night', 'oled', 'term-amber', 'mac84', 'retro95'];
const MAX_SD = 0.07;      // разброс L* в рамке +40 px вокруг карточки меню
const MIN_TITLE = 4.5;    // контраст заголовка к карточке под ним

test('старт - стартовый экран; «Начать» открывает конвертер, логотип возвращает, очередь цела', async ({ page }) => {
  const errors = await openApp(page, { menu: true });
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('#menuStart')).toBeFocused();
  await expect(page.locator('#menu h1')).toHaveText('FormatBox');
  // главный выбор: зона файлов, строка «из - в», четыре дороги (с 12.12 - и фоторедактор)
  await expect(page.locator('#menu .mode')).toHaveCount(4);
  await expect(page.locator('#menuDrop')).toBeVisible();
  await page.click('#menuStart');
  await expect(page.locator('#menu')).toBeHidden();
  await addFiles(page, 'photo.jpg');
  await page.click('#brandBtn');
  await expect(page.locator('#menu')).toBeVisible();
  expect(await page.evaluate(() => window.formatboxApp.menu.running || new URLSearchParams(location.search).get('manual') === '1')).toBe(true);
  await page.click('#menuStart');
  await expect(page.locator('#queue .job')).toHaveCount(1);
  expect(await page.evaluate(() => window.formatboxApp.menu.running)).toBe(false);
  expect(errors).toEqual([]);
});

test('«Добавить файлы» и перетаскивание на стартовом экране: файлы в очереди, меню закрыто', async ({ page }) => {
  await openApp(page, { menu: true });
  const chooser = page.waitForEvent('filechooser');
  await page.click('#menuAdd');
  await (await chooser).setFiles([fixture('tone.wav')]);
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#queue .job')).toHaveCount(1);
  await page.click('#brandBtn');
  // перетаскивание: событие drop с файлом на стартовом экране
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'a.png', { type: 'image/png' }));
    document.querySelector('#menu').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#queue .job')).toHaveCount(2);
});

test('тема и язык на стартовом экране - те же, что в верхней строке, и запоминаются', async ({ page }) => {
  await openApp(page, { menu: true });
  await page.selectOption('#menuTheme', 'oled');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'oled');
  await expect(page.locator('#themeSel')).toHaveValue('oled');
  await page.click('#menu .seg button[data-lang="en"]');
  await expect(page.locator('#menuStart b')).toHaveText('Converter');
  await expect(page.locator('#menuHelp')).toHaveAttribute('aria-label', 'How to use');
  await expect(page.locator('#langSel')).toHaveValue('en');
  await expect(page.locator('#menu .seg button[data-lang="en"]')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page.locator('#menuTheme')).toHaveValue('oled');
  await expect(page.locator('#menuStart b')).toHaveText('Converter');
  await expect(page.locator('#menuTheme option')).toHaveCount(10);
  // тема из верхней строки конвертера видна и на стартовом экране
  await page.click('#menuStart');
  await page.selectOption('#themeSel', 'cotton');
  await page.click('#brandBtn');
  await expect(page.locator('#menuTheme')).toHaveValue('cotton');
});

test('лента живая: без ?manual кадры идут сами, после «Начать» рисование останавливается', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });   // на 1280x800 под высоким главным выбором ленты нет
  await openApp(page, { menu: true });
  const shot = () => page.locator('#menuScene').screenshot({ animations: 'allow' });
  const a = await shot();
  await expect.poll(async () => Buffer.compare(a, await shot()) !== 0, { timeout: 15000 }).toBe(true);
  const t0 = await page.evaluate(() => window.formatboxApp.menu.conv.t);
  await page.click('#menuStart');
  const t1 = await page.evaluate(() => window.formatboxApp.menu.conv.t);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.formatboxApp.menu.conv.t)).toBe(t1);
  expect(t1).toBeGreaterThanOrEqual(t0);
});

for (const [w, h] of [[1920, 1080], [1280, 800], [360, 640], [360, 560]]) {
  test(`лента целиком под карточкой меню с запасом и в окне: ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openApp(page, { menu: true, query: 'manual=1' });
    const m = await page.evaluate(() => {
      const L = window.formatboxApp.menu.layout;
      const card = document.querySelector('#menu .menu-card').getBoundingClientRect();
      return { fits: L.fits, top: L.top, beltY: L.beltY, boxTop: L.beltY - L.boxH + 6, cardTop: L.beltY - L.cardH - 2, h: innerHeight, cardBottom: card.bottom, cardRight: card.right, w: innerWidth, sw: document.documentElement.scrollWidth };
    });
    // на большом экране лента есть; на низком (главный выбор высокий) её нет совсем - но никогда не налезает
    if (w === 1920) expect(m.fits, JSON.stringify(m)).toBe(true);
    if (m.fits) {
      expect(Math.min(m.boxTop, m.cardTop) - m.cardBottom, JSON.stringify(m)).toBeGreaterThanOrEqual(40 + 12);
      expect(m.beltY + 30, JSON.stringify(m)).toBeLessThanOrEqual(m.h);
    }
    expect(m.cardRight).toBeLessThanOrEqual(m.w);
    expect(m.sw).toBeLessThanOrEqual(m.w);
  });
}

for (const theme of ['brand-dark', 'cotton']) {
  for (const [w, h] of [[1920, 1080], [360, 640]]) {
    test(`меню читается над живым фоном: ${theme}, ${w}x${h}, 10 кадров ленты`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await openApp(page, { menu: true, theme, query: 'manual=1' });
      const frames = [];
      for (let i = 0; i < 10; i++) {
        await page.evaluate(() => window.formatboxApp.menu.advance(0.9));
        frames.push(await menuBackdrop(page));
      }
      const info = JSON.stringify(frames.map((f) => [f.sd, f.titleContrast]));
      expect(Math.max(...frames.map((f) => f.sd)), info).toBeLessThanOrEqual(MAX_SD);
      expect(Math.min(...frames.map((f) => f.titleContrast)), info).toBeGreaterThanOrEqual(MIN_TITLE);
      expect(frames.every((f) => f.n > 300)).toBe(true);
    });
  }
}

// закон должен видеть беду: лента вплотную к карточке (?menucalm=0) даёт пестроту в рамке - контроль измерения
test('меню над живым фоном: лента вплотную - закон видит пестроту (контроль измерения)', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openApp(page, { menu: true, theme: 'cotton', query: 'manual=1&menucalm=0' });
  let worst = 0;
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => window.formatboxApp.menu.advance(0.9));
    worst = Math.max(worst, (await menuBackdrop(page)).sd);
  }
  expect(worst).toBeGreaterThan(MAX_SD);
});

for (const theme of THEMES) {
  test(`стартовый экран и справка читаются: тема ${theme} (контраст текста >= 4.5, кегль >= 12)`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openApp(page, { menu: true, theme, query: 'manual=1' });
    const check = (root) => page.evaluate((sel) => {
      const ctx = document.createElement('canvas').getContext('2d');
      const rgb = (css) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1); const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; return { r, g, b, a: a / 255 }; };
      const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
      const lum = ({ r, g, b }) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const base = rgb(getComputedStyle(document.documentElement).getPropertyValue('--app-base').trim());
      // фон под текстом: слои от корня до элемента поверх основы темы
      // фоны под текстом: слои от корня до элемента поверх основы темы; у кнопки с градиентом - каждый цвет градиента
      const bgsOf = (el) => {
        const chain = [];
        for (let e = el; e && e !== document.documentElement; e = e.parentElement) chain.unshift(e);
        let cs = [base];
        for (const e of chain) {
          const s = getComputedStyle(e);
          if (e.tagName === 'BUTTON' && /gradient/.test(s.backgroundImage)) cs = (s.backgroundImage.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/gi) || []).map((x) => over(rgb(x), cs[0]));
          cs = cs.map((c) => over(rgb(s.backgroundColor), c));
        }
        return cs;
      };
      const bad = [];
      for (const el of document.querySelectorAll(`${sel} *`)) {
        if (!el.getClientRects().length || !el.childNodes.length) continue;
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!own) continue;
        const s = getComputedStyle(el);
        if (s.visibility === 'hidden') continue;
        const r = Math.min(...bgsOf(el).map((bg) => ratio(over(rgb(s.color), bg), bg)));
        const size = parseFloat(s.fontSize);
        if (r < 4.5 || size < 12) bad.push(`${el.tagName}.${el.className}: «${el.textContent.trim().slice(0, 30)}» ${r.toFixed(2)} ${size}px`);
      }
      return bad;
    }, root);
    expect(await check('#menu .menu-card')).toEqual([]);
    await page.click('#menuHelp');
    await expect(page.locator('#helpDlg')).toBeVisible();
    expect(await check('#helpDlg')).toEqual([]);
  });
}

test('справка: из меню, из «?» и по F1; Esc закрывает; ru и en; все разделы и оглавление', async ({ page }) => {
  await openApp(page, { menu: true, query: 'manual=1' });
  await page.click('#menuHelp');
  const dlg = page.locator('#helpDlg');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.help-title')).toHaveText('Как пользоваться');
  const n = await dlg.locator('.help-body section').count();
  expect(n).toBeGreaterThanOrEqual(10);
  await expect(dlg.locator('.help-toc button')).toHaveCount(n);
  await expect(dlg.locator('kbd').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await page.click('#menuStart');
  await page.click('#helpBtn');
  await expect(dlg).toBeVisible();
  await page.click('#helpClose');
  await expect(dlg).toBeHidden();
  await page.selectOption('#langSel', 'en');
  await page.keyboard.press('F1');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.help-title')).toHaveText('How to use');
  await expect(dlg.locator('#help-faq h3')).toHaveText('Questions');
  // оглавление ведёт к разделу
  await dlg.locator('.help-toc button').last().click();
  await expect.poll(() => dlg.locator('#help-faq').evaluate((s) => { const b = s.closest('.help-body').getBoundingClientRect(); const r = s.getBoundingClientRect(); return r.top >= b.top - 2 && r.top < b.bottom; })).toBe(true);
});

// каждое поле панели (по его подписи) есть в справке: новое поле без справки - красный
test('справка называет каждое поле панели настроек (все виды файлов и режимы), ru и en', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await openApp(page);
  await addFiles(page, 'clip.mp4', 'tone.wav', 'photo.jpg', 'torus.stl', 'part.gcode', 'pack.zip', 'note.md');
  const steps = [
    [0, []], [0, [['to', 'mp4'], ['resize', 'box'], ['width', '320'], ['height', '200']]], [0, [['to', 'gif']]], [0, [['resize', 'percent']]],
    [1, []], [1, [['to', 'wav']]], [1, [['to', 'mp3'], ['remix', true]]],
    [2, []], [2, [['to', 'png'], ['removeBg', true], ['wmText', 'X']]], [2, [['to', 'ico']]],
    [2, [['to3d', 'litho']]], [2, [['to3d', 'sign']]], [2, [['to3d', ''], ['to', 'jpg']]],
    [3, []], [4, []], [5, []], [6, []],
  ];
  const labels = new Map();
  for (const lang of ['ru', 'en']) {
    if (lang === 'en') await page.selectOption('#langSel', 'en');
    const seen = new Set();
    for (const [i, opts] of steps) {
      await selectJob(page, i);
      for (const [id, v] of opts) await setOpt(page, id, v);
      const got = await page.locator('#panelBody').evaluate((root) => [...root.querySelectorAll('.field > label, .group > h4')]
        .filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).filter((s) => s.length > 2 && !/^\d+$/.test(s)));
      for (const g of got) seen.add(g);
    }
    labels.set(lang, [...seen]);
    await page.click('#helpBtn');
    const text = await page.locator('#helpDlg .help-body').innerText();
    await page.keyboard.press('Escape');
    const missing = labels.get(lang).filter((l) => !text.includes(l));
    expect(missing, `${lang}: полей нет в справке`).toEqual([]);
    expect(labels.get(lang).length).toBeGreaterThan(30);
  }
});

// Алексей 15.11: системные стрелки прилипают к тексту и к краю - у списков своя галочка с воздухом, у чисел без счётчика;
// 12.12: «стрелочки слишком близко, надо чуть левее, везде об этом прошу» - галочка не ближе 20 px к правому краю
test('стрелки с воздухом: галочка списков в 13-15 px от края (П-696) и >= 8 px от текста, у полей чисел нет счётчика', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openApp(page, { menu: true, query: 'manual=1' });
  // с 18.11 системных списков на виду нет: у каждого своя кнопка (.dd-btn, .fmt-btn) - меряем её галочку
  const measure = () => page.evaluate(() => [...document.querySelectorAll('select')].filter((s) => s.getClientRects().length && !s.classList.contains('sr-only')).map((s) => ({ id: s.id, system: true }))
    .concat([...document.querySelectorAll('.dd-btn, .fmt-btn, .theme-btn')].filter((b) => b.getClientRects().length).map((b) => {
      const r = b.getBoundingClientRect();
      const ch = b.querySelector('.chev').getBoundingClientRect();
      const v = b.querySelector('.v').getBoundingClientRect();
      const id = b.parentElement.querySelector('select')?.id || b.id || b.className;
      return { id, system: false, right: r.right - ch.right - parseFloat(getComputedStyle(b).borderRightWidth), gap: ch.left - v.right };
    })));
  const ok = (list) => { for (const a of list) { expect(a.system, a.id).toBe(false); expect(a.right, a.id).toBeGreaterThanOrEqual(13); expect(a.right, a.id).toBeLessThanOrEqual(15); expect(a.gap, a.id).toBeGreaterThanOrEqual(8); } };
  const menu = await measure();
  expect(menu.map((a) => a.id)).toContain('menuTheme');
  ok(menu);
  await page.click('#menuStart');
  await addFiles(page, 'photo.jpg', 'tone.wav');
  await selectJob(page, 0);
  await setOpt(page, 'resize', 'box');
  const panel = await measure();
  expect(panel.length).toBeGreaterThan(5);
  ok(panel);
  const spin = await page.locator('input[type="number"]').evaluateAll((els) => els.map((e) => getComputedStyle(e).appearance));
  expect(spin.length).toBeGreaterThan(5);
  for (const a of spin) expect(a).toBe('textfield');
});

for (const theme of ['brand-dark', 'cotton']) {
  test(`телефон 360x640 (${theme}): стартовый экран целиком, справка во весь экран, конвертер без прокрутки вбок`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await openApp(page, { menu: true, theme, query: 'manual=1' });
    const card = await page.locator('#menu .menu-card').boundingBox();
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(360);
    // П-705: главное меню - четыре режима, на телефоне они видны сразу все (зона файлов ниже, листается)
    for (const b of await page.locator('#menu .mode').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
      expect(b.bottom).toBeLessThanOrEqual(640);
    }
    await page.locator('#menuAdd').scrollIntoViewIfNeeded();
    await expect(page.locator('#menuAdd')).toBeInViewport();
    // кнопки не налезают друг на друга и на края карточки
    const boxes = await page.locator('#menu .mode, #menu .menu-prefs .dd-btn, #menu .seg, #menuHelp, #menuAdd, #menu .convert-line .fmt-btn').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const cross = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        expect(cross, `${i}/${j}`).toBe(false);
      }
      expect(boxes[i].right).toBeLessThanOrEqual(card.x + card.width);
    }
    await page.click('#menuHelp');
    const d = await page.locator('#helpDlg').boundingBox();
    expect(d.width).toBeGreaterThanOrEqual(358);
    expect(await page.locator('#helpDlg .help-body').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    // окно справки само не шире экрана: заголовок и текст с левого края (ряд разделов не раздувает окно)
    expect(await page.locator('#helpDlg').evaluate((d) => [d.scrollWidth <= d.clientWidth + 1, d.querySelector('.help-title').getBoundingClientRect().left >= 0])).toEqual([true, true]);
    await page.keyboard.press('Escape');
    await page.click('#menuStart');
    await addFiles(page, 'clip.mp4', 'photo.jpg');
    await selectJob(page, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}

// Главная 18.11: у «Стекла» за меню цветные пятна, светлая была плоской серой. Фон за меню (вне карточки +40 px и выше
// ленты) в обеих темах заметно цветной: разброс цвета ΔE (CIE76) от среднего > 4. Плоский серый даёт < 1.
// П-705: темы одни на все программы (Paint - источник); цветные пятна есть у тем с градиентным --app-bg,
// «Хлопок», OLED, Мак и 95-й ровные по задумке - их не проверяем
for (const theme of ['brand-dark', 'sunset']) {
  test(`фон стартового экрана с характером: ${theme}, 1920x1080 - цветные пятна, не плоский`, async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await openApp(page, { menu: true, theme, query: 'manual=1' });
    const png = (await page.screenshot()).toString('base64');
    const de = await page.evaluate(async (png) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + png;
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(img, 0, 0);
      const d = cx.getImageData(0, 0, cv.width, cv.height).data;
      const card = document.querySelector('#menu .menu-card').getBoundingClientRect();
      const beltTop = window.formatboxApp.menu.layout.top;
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      const lab = (i) => {
        const [r, g, b] = [lin(d[i]), lin(d[i + 1]), lin(d[i + 2])];
        const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089;
        return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
      };
      const k = img.width / innerWidth;
      const vals = [];
      for (let y = 4; y < beltTop; y += 8) for (let x = 4; x < innerWidth; x += 8) {
        if (x > card.left - 40 && x < card.right + 40 && y > card.top - 40 && y < card.bottom + 40) continue;
        vals.push(lab((Math.floor(y * k) * img.width + Math.floor(x * k)) * 4));
      }
      const m = [0, 1, 2].map((c) => vals.reduce((a, v) => a + v[c], 0) / vals.length);
      return Math.sqrt(vals.reduce((a, v) => a + (v[0] - m[0]) ** 2 + (v[1] - m[1]) ** 2 + (v[2] - m[2]) ** 2, 0) / vals.length);
    }, png);
    expect(de).toBeGreaterThan(4);
  });
}

// Главная 18.11: на 360 ряд разделов справки обрезан на «Вид...» без намёка. Чип либо целиком виден, либо рядом
// видна стрелка «дальше», и она листает ряд.
test('чипы справки на 360 не обрезаны молча: есть стрелка «дальше», она листает до последнего раздела', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openApp(page, { menu: true, query: 'manual=1' });
  await page.click('#menuHelp');
  const toc = page.locator('#helpDlg .help-toc');
  const state = () => toc.evaluate((t) => {
    const r = t.getBoundingClientRect();
    const cut = [...t.querySelectorAll('button')].filter((b) => { const q = b.getBoundingClientRect(); return q.right > r.right + 0.5 || q.left < r.left - 0.5; }).length;
    const more = document.querySelector('#helpDlg .help-more');
    const vis = more && more.getClientRects().length > 0 && getComputedStyle(more).visibility !== 'hidden' && getComputedStyle(more).opacity !== '0';
    return { cut, more: Boolean(vis), end: t.scrollLeft + t.clientWidth >= t.scrollWidth - 1 };
  });
  const s0 = await state();
  expect(s0.cut).toBeGreaterThan(0);
  expect(s0.more).toBe(true);
  const more = page.locator('#helpDlg .help-more');
  for (let i = 0; i < 12 && !(await state()).end; i++) {
    if (await more.isVisible()) await more.click();
    await page.waitForTimeout(400);   // плавная прокрутка
  }
  await expect.poll(async () => (await state()).end).toBe(true);
  await expect.poll(async () => (await state()).more).toBe(false);
  // на широком окне все чипы видны, стрелки нет
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(async () => { const q = await state(); return [q.cut, q.more]; }).toEqual([0, false]);
});

// Закон 11.12: открытый список (.pop, в конце body) поверх всего - и над стартовым экраном (fixed, z-index 60),
// и над шапкой и зоной сброса окна: середина каждого пункта при клике попадает в сам список
test('открытый список поверх всего: на стартовом экране и под шапкой окна', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openApp(page, { menu: true });
  const covered = () => page.evaluate(() => {
    const pop = [...document.querySelectorAll('.pop')].find((p) => p.getClientRects().length);
    if (!pop) return ['список не открылся'];
    return [...pop.querySelectorAll('.dd-item, .tcard')].map((it) => {
      const r = it.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return pop.contains(hit) ? '' : `${it.textContent.trim()} под ${hit?.id || hit?.className || hit?.tagName}`;
    }).filter(Boolean);
  });
  await page.locator('#menuThemeBtn').click();
  expect(await covered(), 'стартовый экран').toEqual([]);
  await page.keyboard.press('Escape');
  await page.click('#menuStart');
  await page.locator('#themeBtn').click();
  expect(await covered(), 'шапка окна').toEqual([]);
});
