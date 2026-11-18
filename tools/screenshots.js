// Снимки окна для README: веб-версия в Chromium, файлы из tests/fixtures.
//   node tools/screenshots.js
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = (f) => path.join(ROOT, 'tests', 'fixtures', f);
const OUT = (f) => path.join(ROOT, 'docs', 'screenshots', f);

const SHOTS = [
  { name: 'video', theme: 'glass', files: ['clip.mp4', 'photo.jpg', 'tone.wav'], select: 0, opts: { to: 'webm', maxMb: '8' } },
  { name: 'image-light', theme: 'light', files: ['photo.jpg'], select: 0, opts: { to: 'webp', quality: '35' }, wait: '#previewSize' },
  { name: 'mesh', theme: 'formal', files: ['torus.stl'], select: 0, opts: { to: '3mf' }, wait: '#meshStats' },
  { name: 'audio-warm', theme: 'warm', files: ['tone.wav'], select: 0, opts: { to: 'wav', bits: '8', rate: '22050', chip: 'nes' } },
];

const server = await startServer(0);
const browser = await chromium.launch();
for (const lang of ['en', 'ru']) {
  // стартовый экран (лента стоит на заданном кадре) и справка
  for (const [name, theme, help] of [['menu', 'glass', false], ['help', 'light', true]]) {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
    await page.addInitScript(([l, th]) => { localStorage.setItem('fb.lang', l); localStorage.setItem('fb.theme', th); }, [lang, theme]);
    await page.goto(`http://127.0.0.1:${server.address().port}/?manual=1`);
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(() => window.formatboxApp.menu.advance(3.3));
    if (help) await page.click('#menuHelp');
    await page.waitForTimeout(300);
    await page.screenshot({ path: OUT(`${name}-${lang}.png`) });
    await page.close();
  }
  for (const shot of SHOTS) {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
    await page.addInitScript(([l, th]) => { localStorage.setItem('fb.lang', l); localStorage.setItem('fb.theme', th); }, [lang, shot.theme]);
    await page.goto(`http://127.0.0.1:${server.address().port}/?menu=0`);
    await page.waitForSelector('body[data-ready="1"]');
    await page.setInputFiles('#fileInput', shot.files.map(FIX));
    await page.locator('#queue .job').nth(shot.select).click({ position: { x: 10, y: 10 } });
    for (const [id, v] of Object.entries(shot.opts)) {
      const el = page.locator(`#opt-${id}`);
      if (await el.evaluate((e) => e.tagName === 'SELECT')) await el.selectOption(v);
      else { await el.fill(v); await el.dispatchEvent(id === 'quality' ? 'input' : 'change'); }
    }
    if (shot.wait) await page.waitForSelector(shot.wait, { timeout: 30000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: OUT(`${shot.name}-${lang}.png`) });
    await page.close();
  }
  // «Инструменты» и видеоредактор (18.11)
  for (const name of ['tools', 'editor']) {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
    await page.addInitScript(([l]) => { localStorage.setItem('fb.lang', l); localStorage.setItem('fb.theme', 'glass'); }, [lang]);
    await page.goto(`http://127.0.0.1:${server.address().port}/?menu=0&view=${name}`);
    await page.waitForSelector('body[data-ready="1"]');
    if (name === 'editor') {
      await page.setInputFiles('#edFile', [FIX('clip.mp4'), FIX('photo.jpg')]);
      await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 2);
      await page.setInputFiles('#edMusic', [FIX('tone.wav')]);
      await page.waitForFunction(() => window.formatboxApp.editor.project.audio.length === 1);
      await page.click('#edAddText');
      await page.evaluate(() => { window.formatboxApp.editor.time = 1.2; });
    }
    await page.waitForTimeout(600);
    await page.screenshot({ path: OUT(`${name}-${lang}.png`) });
    await page.close();
  }
}
await browser.close();
server.close();
console.log('screenshots: docs/screenshots');
