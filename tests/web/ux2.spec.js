// UI/UX П-677, заход 2: пустой конвертер - что умеет (виды файлов с форматами, частые превращения, приватность),
// исчезает с первым файлом, карточка вида открывает выбор файлов этого вида; надписи форматов читаются во всех темах
// (контраст >= 4,5); «Инструменты» - фоторедактор и субтитры из речи карточками, шесть карточек - два ряда по три;
// подсказка «без предела» в «Не больше, МБ» целиком.
import { test, expect } from '@playwright/test';
import { openApp, addFiles, selectJob } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);

test('пустой конвертер: 6 видов файлов с форматами, «Часто нужно», приватность; с файлом - прячется; карточка вида - выбор файлов этого вида', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const errors = await openApp(page);
  await expect(page.locator('#convertHome')).toBeVisible();
  await expect(page.locator('#kindGrid .kind-card')).toHaveCount(6);
  await expect(page.locator('#kindGrid .kind-card[data-kind="video"]')).toContainText('MP4');
  await expect(page.locator('#kindGrid .kind-card[data-kind="mesh"]')).toContainText('STL');
  await expect(page.locator('#popular2 button')).toHaveCount(9);
  await expect(page.locator('#convertHome .home-private')).toContainText('не покидают');
  // карточка «Звук» - окно выбора с фильтром звука
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#kindGrid .kind-card[data-kind="audio"]')]);
  expect(await E(page, () => document.querySelector('#fileInput').getAttribute('accept'))).toContain('audio/*');
  await chooser.setFiles([]);
  await addFiles(page, 'photo.jpg');
  await expect(page.locator('#convertHome')).toBeHidden();
  await page.locator('#queue .job .job-remove').first().click();
  await expect(page.locator('#convertHome')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const theme of ['brand-dark', 'emerald-glass', 'sunset', 'ocean-glass', 'cotton', 'winter-night', 'oled', 'term-amber', 'mac84', 'retro95']) {
  test(`надписи форматов в карточках видов читаются: тема ${theme} (контраст не меньше 4,5)`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await openApp(page, { theme });
    const chips = page.locator('#kindGrid .fmt-chip');
    const n = await chips.count();
    expect(n).toBeGreaterThan(20);
    for (let i = 0; i < n; i += 5) {
      const chip = chips.nth(i);
      const png = await chip.screenshot();
      const ratio = await E(page, async ([b64, fg]) => {
        const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(bmp.width, bmp.height); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
        const bgPx = g.getImageData(1, 1, 1, 1).data;
        const cv = new OffscreenCanvas(1, 1).getContext('2d'); cv.fillStyle = fg; cv.fillRect(0, 0, 1, 1); const f = cv.getImageData(0, 0, 1, 1).data;
        const lum = (p) => [p[0], p[1], p[2]].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0);
        const [x, y] = [lum(f), lum(bgPx)].sort((a, b) => b - a);
        return (x + 0.05) / (y + 0.05);
      }, [png.toString('base64'), await chip.evaluate((e) => getComputedStyle(e).color)]);
      expect(ratio, `${theme}: ${await chip.textContent()}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('«Инструменты»: «Фоторедактор» открывает фоторедактор, «Субтитры из речи» - видеоредактор с панелью ИИ; 3D - два ряда по три', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const errors = await openApp(page);
  await page.click('#toolsBtn');
  const tops = await E(page, () => [...document.querySelectorAll('.tools-sec')[0].querySelectorAll('.tool-card')].map((c) => Math.round(c.getBoundingClientRect().top)));
  expect(tops.length).toBe(6);
  expect(new Set(tops).size).toBe(2);
  expect(tops.filter((t) => t === tops[0]).length).toBe(3);
  await page.click('#toolPhoto');
  await expect(page.locator('#viewPhoto')).toBeVisible();
  await page.click('#toolsBtn');
  await page.click('#toolSubs');
  await expect(page.locator('#viewEditor')).toBeVisible();
  await expect(page.locator('#edInsp h3')).toHaveText('ИИ офлайн');
  expect(errors).toEqual([]);
});

for (const lang of ['ru', 'en']) {
  test(`настройки картинки: подсказка «Не больше, МБ» видна целиком (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await openApp(page, { lang });
    await addFiles(page, 'photo.jpg');
    await selectJob(page, 0);
    const fits = await E(page, () => {
      const i = document.querySelector('#opt-maxMb');
      const cs = getComputedStyle(i);
      const g = document.createElement('canvas').getContext('2d');
      g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      return g.measureText(i.placeholder).width <= i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 1;
    });
    expect(fits).toBe(true);
  });
}
