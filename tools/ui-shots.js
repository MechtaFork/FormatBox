// Снимки нового вида для проверки глазом (макет, коллаж ДО/ПОСЛЕ): главный выбор, очередь с 3 файлами,
// выбор формата раскрыт, «Инструменты», видеоредактор - 1920x1080 и 360x780, «Стекло» и «Светлая».
//   node tools/ui-shots.js <папка> [экраны через запятую]
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = (f) => path.join(ROOT, 'tests', 'fixtures', f);
const out = path.resolve(process.argv[2] || 'ui-shots');
const only = process.argv[3] ? process.argv[3].split(',') : null;
fs.mkdirSync(out, { recursive: true });

const SIZES = [{ width: 1920, height: 1080 }, { width: 360, height: 780 }];
const SCREENS = {
  home: { query: '?manual=1', run: async (p) => { await p.evaluate(() => window.formatboxApp.menu.advance(3.3)); } },
  queue: { query: '?menu=0', run: async (p) => {
    await p.setInputFiles('#fileInput', ['clip.mp4', 'photo.jpg', 'tone.wav'].map(FIX));
    await p.waitForSelector('#queue .job >> nth=2');
    await p.locator('#queue .job').nth(1).click({ position: { x: 8, y: 8 } });
    await p.waitForTimeout(600);
    await p.evaluate(() => scrollTo(0, 0));
  } },
  picker: { query: '?menu=0', run: async (p) => {
    await p.setInputFiles('#fileInput', ['clip.mp4', 'photo.jpg', 'tone.wav'].map(FIX));
    await p.waitForSelector('#queue .job >> nth=2');
    await p.evaluate(() => window.formatboxApp.selected.clear());
    await p.evaluate(() => window.formatboxApp.selected.size);
    await p.locator('#queue .job').nth(0).locator('.job-to').click();
    await p.waitForTimeout(300);
  } },
  tools: { query: '?menu=0&view=tools', run: async () => {} },
  editor: { query: '?menu=0&view=editor', run: async (p) => {
    await p.setInputFiles('#edFile', ['clip.mp4', 'photo.jpg'].map(FIX));
    await p.waitForFunction(() => window.formatboxApp.editor.project.video.length === 2);
    await p.setInputFiles('#edMusic', [FIX('tone.wav')]);
    await p.waitForFunction(() => window.formatboxApp.editor.project.audio.length === 1);
    await p.click('#edAddText');
    // этап 2: «поверх» (картинка в картинке) в правом верхнем углу
    await p.evaluate(() => { window.formatboxApp.editor.time = 0.4; });
    await p.setInputFiles('#edOverlayFile', [FIX('short.mp4')]);
    await p.waitForFunction(() => window.formatboxApp.editor.project.overlay.length === 1);
    await p.evaluate(() => { const e = window.formatboxApp.editor; e.select('overlay', e.project.overlay[0].id); });
    await p.locator('#edInsp input[type="number"]').nth(4).fill('74');
    await p.locator('#edInsp input[type="number"]').nth(4).dispatchEvent('change');
    await p.locator('#edInsp input[type="number"]').nth(5).fill('26');
    await p.locator('#edInsp input[type="number"]').nth(5).dispatchEvent('change');
    await p.locator('#edInsp input[type="number"]').nth(6).fill('40');
    await p.locator('#edInsp input[type="number"]').nth(6).dispatchEvent('change');
    await p.evaluate(() => { const e = window.formatboxApp.editor; e.time = 1.2; });
    await p.waitForTimeout(800);
  } },
};

const server = await startServer(0);
const browser = await chromium.launch();
for (const [name, sc] of Object.entries(SCREENS)) {
  if (only && !only.includes(name)) continue;
  for (const theme of ['glass', 'light']) {
    for (const size of SIZES) {
      const page = await browser.newPage({ viewport: size });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript((th) => { localStorage.setItem('fb.lang', 'ru'); localStorage.setItem('fb.theme', th); }, theme);
      await page.goto(`http://127.0.0.1:${server.address().port}/${sc.query}`);
      await page.waitForSelector('body[data-ready="1"]');
      await sc.run(page);
      const file = path.join(out, `${name}-${theme}-${size.width}.png`);
      await page.screenshot({ path: file, fullPage: (size.width < 600 || name === 'editor') && name !== 'picker' && name !== 'home' });
      if (errors.length) console.log(name, theme, size.width, 'ОШИБКИ:', errors.join(' | '));
      await page.close();
    }
  }
}
await browser.close();
server.close();
console.log('готово', out);
