// ПК, фоторедактор, ИИ офлайн - законы окна в настоящем Electron. Модели «качаются» с локального сервера (список
// моделей подменён FORMATBOX_AI_CATALOG, файлы - настоящие официальные из кэша D:/DevCache/formatbox-ai/dl):
// первое включение - ход скачивания и маска нейросети, второй раз без сети; без сети, отмена, битый файл - понятное
// сообщение, простой режим и сохранение работает; «Увеличить ×2» с ИИ - настоящий Real-ESRGAN, ровно вдвое.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { launch } from './helpers.js';
import { MODELS } from '../../electron/backend/aimodels.js';
import { encodePng, decodePng } from '../../web/core/image/png.js';

const CACHE = process.env.FORMATBOX_AI_CACHE || 'D:/DevCache/formatbox-ai/dl';
const have = (id) => fs.existsSync(path.join(CACHE, MODELS[id].file));
const E = (page, fn, arg) => page.evaluate(fn, arg);

// сервер моделей: /<id> - файл из кэша (slow - по 64 КБ раз в 40 мс, bad - один байт испорчен)
function server(mode = 'ok') {
  const srv = http.createServer((req, res) => {
    const id = req.url.slice(1);
    const m = MODELS[id];
    if (!m) { res.writeHead(404); res.end(); return; }
    const data = fs.readFileSync(path.join(CACHE, m.file));
    if (mode === 'bad') data[data.length >> 1] ^= 0xff;
    res.writeHead(200, { 'Content-Length': data.length });
    if (mode !== 'slow') { res.end(data); return; }
    let i = 0;
    const tick = () => { if (res.destroyed) return; if (i >= data.length) { res.end(); return; } res.write(data.subarray(i, i + 65536)); i += 65536; setTimeout(tick, 40); };
    tick();
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}
function catalog(port) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-aicat-'));
  const cat = Object.fromEntries(Object.entries(MODELS).map(([id, m]) => [id, { ...m, url: `http://127.0.0.1:${port}/${id}` }]));
  const file = path.join(dir, 'catalog.json');
  fs.writeFileSync(file, JSON.stringify(cat));
  return file;
}
// фото: красный круг на светлом фоне, рядом с ним сохраняется результат
function photoDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-aiph-'));
  const w = 160, h = 120, a = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set((x - 80) ** 2 + (y - 60) ** 2 < 36 ** 2 ? [200, 40, 40, 255] : [240, 240, 245, 255], (y * w + x) * 4);
  fs.writeFileSync(path.join(dir, 'disc.png'), encodePng({ width: w, height: h, data: a }));
  return dir;
}
async function start(env) {
  const r = await launch({ env });
  await r.page.locator('#langSel').selectOption('ru');                 // тексты законов - русские
  await r.page.click('#tabPhoto');
  const dir = photoDir();
  await r.page.setInputFiles('#phFile', [path.join(dir, 'disc.png')]);
  await r.page.waitForFunction(() => document.querySelector('#photoRoot').dataset.loaded === 'disc.png');
  return { ...r, work: dir };
}
const ds = (page, k) => E(page, (key) => document.querySelector('#photoRoot').dataset[key] || '', k);
async function cutoutOn(page, mode = 'ai') {
  await E(page, () => window.formatboxApp.photo.setTab('retouch'));
  await page.locator('#phCutMode').selectOption(mode);
  await page.locator('#phCutout').check();
}

test('ПК, фото ИИ: первое включение «Убрать фон» - скачивание u2netp с ходом и маска нейросети; второй запуск - без скачивания; PNG с прозрачным фоном', { timeout: 240000 }, async () => {
  test.skip(!have('u2netp'), `нет кэша ${CACHE}`);
  const srv = await server('slow');
  const aiDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-aimod-'));
  const env = { FORMATBOX_AI_DIR: aiDir, FORMATBOX_AI_CATALOG: catalog(srv.address().port) };
  const { app, page, errors, work } = await start(env);
  try {
    expect((await E(page, () => window.formatboxApp.photo.aiPref)).cut).toBe('ai');      // ИИ - вид по умолчанию на ПК
    // фото с фоном-переходом (светлый -> тёмный): простой вырез по краю низ оставляет, нейросеть убирает
    const g = new Uint8Array(160 * 120 * 4);
    for (let y = 0; y < 120; y++) for (let x = 0; x < 160; x++) { const v = Math.round(245 - (y / 120) * 140); g.set((x - 80) ** 2 + (y - 60) ** 2 < 36 ** 2 ? [200, 40, 40, 255] : [v, v, v + 5, 255], (y * 160 + x) * 4); }
    fs.writeFileSync(path.join(work, 'grad.png'), encodePng({ width: 160, height: 120, data: g }));
    await page.setInputFiles('#phFile', [path.join(work, 'grad.png')]);
    await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.loaded === 'grad.png');
    await cutoutOn(page);
    await expect(page.locator('#phAiJob')).toBeVisible();
    await expect(page.locator('#phAiText')).toContainText('вырез фона (быстро)');
    await page.waitForFunction(() => document.querySelector('#phAiBar').value > 0.05);
    // «Экспорт» посреди скачивания: сохранение ждёт модель и маску нейросети, а не берёт простую
    await E(page, () => window.formatboxApp.photo.setTab('export'));
    await page.locator('#phFormat').selectOption('png');
    expect(await ds(page, 'aiMask')).toBe('');
    await page.click('#phExport');
    await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.exported || document.querySelector('#photoRoot').dataset.aiError, null, { timeout: 120000 });
    expect(await ds(page, 'aiError')).toBe('');
    expect(await ds(page, 'aiMask')).toBe('u2netp|160x120');
    await expect(page.locator('#phAiJob')).toBeHidden();
    expect(fs.readdirSync(aiDir).sort()).toEqual(['u2netp.onnx', 'u2netp.onnx.ok']);
    const out = decodePng(fs.readFileSync(path.join(work, fs.readdirSync(work).find((f) => f.startsWith('grad-')))));
    expect(out.data[(60 * 160 + 80) * 4 + 3]).toBeGreaterThan(240);   // круг на месте
    expect(out.data[(4 * 160 + 4) * 4 + 3]).toBeLessThan(15);         // фон прозрачный
    expect(out.data[(110 * 160 + 5) * 4 + 3]).toBeLessThan(15);       // и тёмный низ фона - убран нейросетью
    expect(errors).toEqual([]);
  } finally { await app.close(); }
  srv.close();
  // второй запуск: сервера нет, модель уже есть - маска без сети
  const r2 = await start(env);
  try {
    await cutoutOn(r2.page);
    await r2.page.waitForFunction(() => document.querySelector('#photoRoot').dataset.aiMask === 'u2netp|160x120' || document.querySelector('#photoRoot').dataset.aiError, null, { timeout: 60000 });
    expect(await ds(r2.page, 'aiError')).toBe('');
  } finally { await r2.app.close(); }
});

for (const [name, mode, code, words] of [['без сети', 'offline', 'offline', 'Нет интернета'], ['битый файл модели', 'bad', 'bad-hash', 'повреждён']]) {
  test(`ПК, фото ИИ: ${name} - понятное сообщение, файла модели нет, простой вырез и сохранение работают`, { timeout: 180000 }, async () => {
    test.skip(!have('u2netp'), `нет кэша ${CACHE}`);
    const srv = await server(mode === 'bad' ? 'bad' : 'ok');
    const port = srv.address().port;
    if (mode === 'offline') srv.close();
    const aiDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-aimod-'));
    const { app, page, work } = await start({ FORMATBOX_AI_DIR: aiDir, FORMATBOX_AI_CATALOG: catalog(port) });
    try {
      await cutoutOn(page);
      await page.waitForFunction((c) => document.querySelector('#photoRoot').dataset.aiError === c, code, { timeout: 120000 });
      await expect(page.locator('#phPanel .ed-ai-warn')).toContainText(words);
      await expect(page.locator('#phAiJob')).toBeHidden();
      expect(fs.readdirSync(aiDir)).toEqual([]);
      expect(await ds(page, 'aiMask')).toBe('');
      await E(page, () => window.formatboxApp.photo.setTab('export'));
      await page.locator('#phFormat').selectOption('png');
      await page.click('#phExport');
      await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.exported);
      const out = decodePng(fs.readFileSync(path.join(work, fs.readdirSync(work).find((f) => f !== 'disc.png'))));
      expect(out.data[(4 * 160 + 4) * 4 + 3]).toBeLessThan(15);         // простой вырез сработал
    } finally { await app.close(); srv.close(); }
  });
}

test('ПК, фото ИИ: «Отмена» посреди скачивания - сообщение, ни модели, ни .part; вид «Однотонный фон» не качает ничего', { timeout: 180000 }, async () => {
  test.skip(!have('u2net'), `нет кэша ${CACHE}`);
  const srv = await server('slow');
  const aiDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-aimod-'));
  const { app, page } = await start({ FORMATBOX_AI_DIR: aiDir, FORMATBOX_AI_CATALOG: catalog(srv.address().port) });
  try {
    await cutoutOn(page, 'aiFine');
    await expect(page.locator('#phAiText')).toContainText('вырез фона (аккуратно)');
    await page.waitForFunction(() => document.querySelector('#phAiBar').value > 0.002);
    await page.click('#phAiCancel');
    await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.aiError === 'canceled');
    await expect(page.locator('#phAiJob')).toBeHidden();
    await page.waitForTimeout(300);
    expect(fs.readdirSync(aiDir)).toEqual([]);
    await page.locator('#phCutMode').selectOption('simple');
    await E(page, () => { delete document.querySelector('#photoRoot').dataset.aiError; });
    await page.locator('#phCutout').uncheck(); await page.locator('#phCutout').check();
    await page.waitForTimeout(500);
    await expect(page.locator('#phAiJob')).toBeHidden();
    expect(fs.readdirSync(aiDir)).toEqual([]);
  } finally { await app.close(); srv.close(); }
});

test('ПК, фото ИИ: «Увеличить ×2» с ИИ-увеличением - Real-ESRGAN скачивается при первом сохранении и даёт ровно 2x', { timeout: 300000 }, async () => {
  test.skip(!have('esrgan'), `нет кэша ${CACHE}`);
  const srv = await server('ok');
  const aiDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-aimod-'));
  const { app, page, work } = await start({ FORMATBOX_AI_DIR: aiDir, FORMATBOX_AI_CATALOG: catalog(srv.address().port) });
  try {
    await E(page, () => window.formatboxApp.photo.setTab('export'));
    await page.locator('#phFormat').selectOption('png');
    await page.locator('#phLong').selectOption('x2');
    await expect(page.locator('#phUpAi')).toBeChecked();
    await page.click('#phExport');
    await page.waitForFunction(() => document.querySelector('#photoRoot').dataset.exported || document.querySelector('#photoRoot').dataset.aiError, null, { timeout: 240000 });
    expect(await ds(page, 'aiError')).toBe('');
    expect(await ds(page, 'aiUp')).toBe('160x120->320x240');
    const out = decodePng(fs.readFileSync(path.join(work, fs.readdirSync(work).find((f) => f !== 'disc.png'))));
    expect([out.width, out.height]).toEqual([320, 240]);
    expect(fs.existsSync(path.join(aiDir, 'realesrgan', 'realesrgan-ncnn-vulkan.exe'))).toBe(true);
  } finally { await app.close(); srv.close(); }
});
