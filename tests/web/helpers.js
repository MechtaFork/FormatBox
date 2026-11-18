import { expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
export const fixture = (name) => path.join(FIX, name);

// menu: true - со стартовым экраном (как у пользователя); старые законы работают сразу с окном (?menu=0)
export async function openApp(page, { lang = 'ru', theme, menu = false, query = '' } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(([l, th]) => {
    try {
      if (sessionStorage.getItem('fb.init')) return;
      sessionStorage.setItem('fb.init', '1');
      localStorage.setItem('fb.lang', l); if (th) localStorage.setItem('fb.theme', th);
    } catch { /* */ }
  }, [lang, theme]);
  const q = [menu ? '' : 'menu=0', query].filter(Boolean).join('&');
  await page.goto(q ? `/?${q}` : '/');
  await page.waitForSelector('body[data-ready="1"]');
  return errors;
}

export async function addFiles(page, ...names) {
  const before = await page.locator('#queue .job').count();
  await page.setInputFiles('#fileInput', names.map(fixture));
  await expect(page.locator('#queue .job')).toHaveCount(before + names.length);
}

export async function setOpt(page, id, value) {
  const el = page.locator(`#opt-${id}`);
  const kind = await el.evaluate((e) => (e.tagName === 'SELECT' ? 'select' : e.type));
  if (kind === 'select') await el.selectOption(String(value));
  else if (kind === 'checkbox') { if (value) await el.check(); else await el.uncheck(); }
  else { await el.fill(String(value)); await el.dispatchEvent('change'); }
}

export async function selectJob(page, index) {
  await page.locator('#queue .job').nth(index).click({ position: { x: 10, y: 10 } });
}

// Задание до конца; возвращает состояние и (в браузере) размер результата
export async function runSelected(page, timeout = 120000) {
  const ids = await page.evaluate(() => [...window.formatboxApp.selected]);
  const runs = await page.evaluate((list) => list.map((id) => window.formatboxApp.jobs.find((j) => j.id === id).runs || 0), ids);
  await page.click('#startSel');
  await page.waitForFunction(([list, before]) => list.every((id, k) => {
    const j = window.formatboxApp.jobs.find((x) => x.id === id);
    return (j.runs || 0) > before[k] && !['waiting', 'running'].includes(j.state);
  }), [ids, runs], { timeout, polling: 100 });
  return page.evaluate(() => window.formatboxApp.jobs.map((j) => ({ name: j.name, state: j.state, error: j.error, result: j.result && { name: j.result.name, bytes: j.result.bytes } })));
}

// limit - только первые байты: большой результат через протокол браузера идёт минутами
export async function resultBytes(page, index, limit = Infinity) {
  return page.evaluate(async ([i, n]) => {
    const url = window.formatboxApp.jobs[i].result.url;
    const all = new Uint8Array(await (await fetch(url)).arrayBuffer());
    return [...all.subarray(0, n ?? all.length)];
  }, [index, Number.isFinite(limit) ? limit : null]);
}

// «Меню читается над живым фоном» (правило семейства с Hop Rally, 18.11): разброс светлоты L* в рамке
// +40 px вокруг карточки меню и контраст заголовка к среднему фону вокруг него - по настоящему снимку.
export async function menuBackdrop(page, sel = { title: '#menu h1', card: '#menu .menu-card' }) {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async ([png, sel]) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + png;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, cv.width, cv.height).data;
    const k = img.width / innerWidth;
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = (i) => 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
    const box = (q) => [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect());
    const skip = box(sel.card);
    const inside = (r, x, y) => x >= r.left && x < r.right && y >= r.top && y < r.bottom;
    const ring = (rs, pad, skipRs) => {
      const u = { left: Math.min(...rs.map((r) => r.left)) - pad, top: Math.min(...rs.map((r) => r.top)) - pad, right: Math.max(...rs.map((r) => r.right)) + pad, bottom: Math.max(...rs.map((r) => r.bottom)) + pad };
      const vals = [];
      for (let y = Math.max(0, u.top); y < Math.min(innerHeight, u.bottom); y += 2) {
        for (let x = Math.max(0, u.left); x < Math.min(innerWidth, u.right); x += 2) {
          if (skipRs.some((r) => inside(r, x, y))) continue;
          const Y = L((Math.floor(y * k) * img.width + Math.floor(x * k)) * 4);
          vals.push({ Y, l: (Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y) / 100 });
        }
      }
      const n = Math.max(1, vals.length);
      const mean = vals.reduce((a, b) => a + b.Y, 0) / n;
      const ml = vals.reduce((a, b) => a + b.l, 0) / n;
      const sd = Math.sqrt(vals.reduce((a, b) => a + (b.l - ml) ** 2, 0) / n);
      return { n: vals.length, mean, sd };
    };
    const all = ring(skip, 40, skip);
    // заголовок стоит на карточке: его фон - карточка вокруг заголовка (без самих букв)
    const tr = box(sel.title);
    const t = ring(tr, 12, tr);
    const c = getComputedStyle(document.querySelector(sel.title)).color.match(/[\d.]+/g).map(Number);
    const Lt = 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const titleContrast = (Math.max(Lt, t.mean) + 0.05) / (Math.min(Lt, t.mean) + 0.05);
    return { n: all.n, sd: +all.sd.toFixed(3), mean: +all.mean.toFixed(3), titleContrast: +titleContrast.toFixed(2) };
  }, [png, sel]);
}
