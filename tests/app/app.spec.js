import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { launch, workDir, addPaths } from './helpers.js';
import { setOpt, runSelected } from '../web/helpers.js';

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

test('ПК: стартует со стартового экрана (лента и справка), окно невидимо, «Начать» открывает конвертер', async () => {
  const { app, page, errors } = await launch({ menu: true });
  await expect(page.locator('#menu')).toBeVisible();
  // окно в тестах показано без фокуса и полностью прозрачным (рисовать нужно, видеть - нет)
  expect(await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return [w.getOpacity(), w.isFocused()]; })).toEqual([0, false]);
  await page.click('#menuHelp');
  const { helpSections } = await import('../../web/core/help.js');
  await expect(page.locator('#helpDlg .help-body section')).toHaveCount(helpSections('en').length);   // все разделы (было «15» числом - устарело)
  await page.keyboard.press('Escape');
  await page.click('#menuStart');
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#addFiles')).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('ПК: окно запоминает размер между запусками', async () => {
  const first = await launch();
  await first.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 40, y: 30, width: 700, height: 600 }));
  await first.page.waitForTimeout(300);
  await first.app.close();
  const saved = JSON.parse(fs.readFileSync(path.join(first.dir, 'window.json'), 'utf8'));
  expect(saved.width).toBe(700);
  const second = await launch({ userData: first.dir });
  const b = await second.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds());
  expect(b.width).toBe(700);
  expect(b.height).toBe(600);
  await second.app.close();
});

test('ПК: настоящий ffmpeg - сжатие до N МБ рядом с файлом, источник цел, имена не перетираются', async () => {
  const { app, page, errors } = await launch();
  const dir = workDir('clip.mp4');
  const src = path.join(dir, 'clip.mp4');
  const before = sha(src);
  fs.writeFileSync(path.join(dir, 'clip-formatbox.mp4'), 'чужой файл');
  const info = await page.evaluate(() => window.formatbox.info());
  test.skip(!info.ffmpeg, 'no ffmpeg');
  await addPaths(page, [src]);
  await setOpt(page, 'to', 'mp4');
  await setOpt(page, 'maxMb', 0.03);
  const jobs = await runSelected(page);
  expect(jobs[0].state).toBe('done');
  expect(jobs[0].result.name).toBe('clip-formatbox (2).mp4');
  const out = path.join(dir, jobs[0].result.name);
  expect(fs.statSync(out).size).toBeLessThanOrEqual(0.03 * 1024 * 1024);
  expect(fs.readFileSync(path.join(dir, 'clip-formatbox.mp4'), 'utf8')).toBe('чужой файл');
  expect(sha(src)).toBe(before);
  await expect(page.locator('#queue .job .job-show')).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('ПК: картинка, звук 24 бита, архив и документ - результат рядом', async () => {
  const { app, page } = await launch();
  const dir = workDir('photo.jpg', 'tone.wav');
  fs.writeFileSync(path.join(dir, 'note.md'), '# Привет\n\nТекст **жирный**.\n');
  await addPaths(page, ['photo.jpg', 'tone.wav', 'note.md'].map((f) => path.join(dir, f)));
  await page.locator('#queue .job').nth(0).click({ position: { x: 10, y: 10 } });
  await setOpt(page, 'to', 'png');
  expect((await runSelected(page))[0].state).toBe('done');
  expect(fs.existsSync(path.join(dir, 'photo.png'))).toBe(true);
  await page.locator('#queue .job').nth(1).click({ position: { x: 10, y: 10 } });
  await setOpt(page, 'to', 'wav');
  await setOpt(page, 'bits', 24);
  const j2 = (await runSelected(page))[1];
  expect(j2.state).toBe('done');
  const wav = fs.readFileSync(path.join(dir, j2.result.name));
  expect(wav.readUInt16LE(wav.indexOf('fmt ') + 22)).toBe(24);
  await page.locator('#queue .job').nth(2).click({ position: { x: 10, y: 10 } });
  await setOpt(page, 'to', 'html');
  const j3 = (await runSelected(page))[2];
  expect(j3.state).toBe('done');
  expect(fs.readFileSync(path.join(dir, 'note.html'), 'utf8')).toContain('Привет');
  await app.close();
});

test('ПК: 20 прогонов без роста памяти окна', async () => {
  const { app, page } = await launch();
  const dir = workDir('photo.jpg');
  const heap = () => page.evaluate(async () => { for (let i = 0; i < 3; i++) { window.gc?.(); await new Promise((r) => setTimeout(r, 30)); } return performance.memory.usedJSHeapSize; });
  let base = 0;
  for (let n = 0; n < 20; n++) {
    await addPaths(page, [path.join(dir, 'photo.jpg')]);
    await setOpt(page, 'to', 'webp');
    const jobs = await runSelected(page);
    expect(jobs.at(-1).state).toBe('done');
    await page.click('#clearDone');
    if (n === 4) base = await heap();
  }
  expect((await heap()) - base).toBeLessThan(8 * 1024 * 1024);
  expect(fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).length).toBe(20);
  await app.close();
});

for (const theme of ['brand-dark', 'cotton']) {
  test(`ПК: узкое окно (${theme}) без горизонтальной прокрутки`, async () => {
    const { app, page } = await launch();
    await page.evaluate((th) => { localStorage.setItem('fb.theme', th); }, theme);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(380, 700));
    await page.reload();
    await page.waitForSelector('body[data-ready="1"]');
    const dir = workDir('clip.mp4');
    await addPaths(page, [path.join(dir, 'clip.mp4')]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await app.close();
  });
}

test('ПК, ревью №17: окно не читает и не пишет чужие пути', async () => {
  const { app, page } = await launch();
  const dir = workDir('photo.jpg');
  const outside = path.join(dir, 'photo.jpg');
  const tries = await page.evaluate(async (p) => {
    const fb = window.formatbox;
    const res = {};
    for (const [k, fn] of Object.entries({
      read: () => fb.read(p), head: () => fb.head(p), stat: () => fb.stat(p), probe: () => fb.probe(p),
      saveEvil: () => fb.save({ bytes: new Uint8Array([1]), source: null, name: 'evil', to: '../../x', outDir: null }),
      saveDir: () => fb.save({ bytes: new Uint8Array([1]), source: null, name: 'evil', to: 'txt', outDir: '/tmp' }),
      show: () => fb.show(p),
    })) { try { await fn(); res[k] = 'allowed'; } catch (e) { res[k] = /not-allowed|bad-target/.test(e.message) ? 'refused' : e.message; } }
    return res;
  }, outside);
  for (const [k, v] of Object.entries(tries)) expect(v, k).toBe('refused');
  await addPaths(page, [outside]);
  expect(await page.evaluate((p) => window.formatbox.head(p, 3).then((b) => [...b]), outside)).toEqual([0xff, 0xd8, 0xff]);
  await app.close();
});

test('ПК, ревью №6: текст в 3D кладётся в «Документы», склейка и «до N МБ» работают', async () => {
  const { app, page, docs } = await launch();
  await page.click('#toolsBtn');
  await page.click('#toolText3d');
  await page.fill('#text3dText', 'FB');
  await page.click('#text3dMake');
  await expect(page.locator('#queue .job.sel')).toHaveCount(1);
  let jobs = await runSelected(page);
  expect(jobs[0].state, jobs[0].error).toBe('done');
  expect(fs.existsSync(path.join(docs, 'FB.stl'))).toBe(true);
  const dir = workDir('clip.mp4', 'short.mp4');
  await addPaths(page, [path.join(dir, 'clip.mp4'), path.join(dir, 'short.mp4')]);
  await page.locator('#queue .job').nth(1).click({ position: { x: 10, y: 10 } });
  await page.locator('#queue .job').nth(2).click({ position: { x: 10, y: 10 }, modifiers: ['Control'] });
  // склейка с 18.11 - в видеоредакторе: результат «clip-edit.mp4» рядом с первым клипом
  await page.click('#toolsBtn');
  await page.click('#toolJoin');
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 2);
  await page.click('#edExport');
  await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.exportName, null, { timeout: 170000 });
  const out = await page.evaluate(() => document.querySelector('#editorRoot').dataset.exportName);
  expect(out).toBe('clip-edit.mp4');
  expect(fs.statSync(path.join(dir, out)).size).toBeGreaterThan(1000);
  // «до N МБ» у обычного файла
  await page.click('#tabConvert');
  await page.locator('#queue .job').nth(1).click({ position: { x: 10, y: 10 } });
  await setOpt(page, 'to', 'mp4');
  await setOpt(page, 'maxMb', 0.05);
  jobs = await runSelected(page);
  expect(jobs[1].state, jobs[1].error).toBe('done');
  expect(fs.statSync(path.join(dir, jobs[1].result.name)).size).toBeLessThanOrEqual(0.05 * 1024 * 1024);
  await app.close();
});

test('ПК, видеоредактор: экспорт родным ffmpeg - 1080p 60 к/с рядом с клипом («clip-edit.mp4»), с подписью и стикером; чужой путь в проекте не пускает', async () => {
  test.setTimeout(240000);
  const { app, page } = await launch();
  const dir = workDir('clip.mp4');
  const clip = path.join(dir, 'clip.mp4');
  await page.click('#tabEditor');
  await page.setInputFiles('#edFile', [clip]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await page.click('#edAddText');
  await page.click('#edAddSticker');
  await page.locator('#edStickers .ed-stk[data-sticker="star"]').click();
  await page.waitForFunction(() => window.formatboxApp.editor.project.overlay.length === 1);
  await page.evaluate(() => localStorage.setItem('fb.exportOpts', JSON.stringify({ format: 'mp4', res: 1080, fps: 60, quality: 'normal' })));
  await page.click('#edExportOpts');
  await page.locator('#edExportBox #edExportRes').selectOption('1080');
  await page.locator('#edExportBox #edExportFps').selectOption('60');
  await page.mouse.click(5, 5);
  await page.click('#edExport');
  await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.exportPath, null, { timeout: 200000 });
  const out = await page.evaluate(() => document.querySelector('#editorRoot').dataset.exportPath);
  expect(path.dirname(out)).toBe(dir);
  expect(path.basename(out)).toBe('clip-edit.mp4');
  const { findFfmpeg } = await import('../../electron/backend/ffmpeg.js');
  const ff = await findFfmpeg();
  const { spawnSync } = await import('node:child_process');
  const info = spawnSync(ff.bin, ['-hide_banner', '-i', out], { encoding: 'utf8' }).stderr;
  expect(info).toMatch(/Video: h264[^\n]*1920x1080[^\n]*60 fps/);
  expect(info).toMatch(/Audio: aac/);
  // окно не может подсунуть чужой файл: путь, которого пользователь не выбирал, - отказ
  const evil = await page.evaluate(async () => window.formatbox.editExport({ id: 'x1', project: '{}', sources: { video: ['C:/Windows/win.ini'], overlay: [], audio: [] }, texts: [], opts: {} }));
  expect(evil.ok).toBe(false);
  expect(evil.error).toMatch(/not-allowed/);
  await app.close();
});

test('ПК, видеоредактор: видео больше 1080p в просмотре - прокси 540p в своём кэше, экспорт из исходника', async () => {
  test.setTimeout(240000);
  const proxies = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-proxy-'));
  const { app, page } = await launch({ env: { FORMATBOX_PROXY_DIR: proxies } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-work-'));
  const big = path.join(dir, 'big.mp4');
  const { findFfmpeg } = await import('../../electron/backend/ffmpeg.js');
  const { spawnSync } = await import('node:child_process');
  const ff = await findFfmpeg();
  expect(spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=2560x1440:d=2:r=25', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', big]).status).toBe(0);
  await page.click('#tabEditor');
  await page.setInputFiles('#edFile', [big]);
  await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.proxies === '1', null, { timeout: 120000 });
  const files = fs.readdirSync(proxies).filter((n) => n.endsWith('.mp4'));
  expect(files.length).toBe(1);
  expect(spawnSync(ff.bin, ['-hide_banner', '-i', path.join(proxies, files[0])], { encoding: 'utf8' }).stderr).toMatch(/960x540/);
  await page.click('#edExport');
  await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.exportPath, null, { timeout: 200000 });
  const out = await page.evaluate(() => document.querySelector('#editorRoot').dataset.exportPath);
  // экспорт собирается: в план главного процесса идут пути исходников (копия - только для просмотра окна)
  expect(spawnSync(ff.bin, ['-hide_banner', '-i', out], { encoding: 'utf8' }).stderr).toMatch(/1280x720/);
  await app.close();
});

// Этап 12 (ИИ офлайн): настоящий whisper.cpp (FORMATBOX_WHISPER или whisper-cli в PATH) и модель ggml-base.bin
const { findWhisper, listModels, modelDirs } = await import('../../electron/backend/whisper.js');
const WH = await findWhisper();
const BASE = listModels(modelDirs({ bin: WH?.bin })).find((m) => m.name.toLowerCase() === 'ggml-base.bin');

test('ПК, ИИ офлайн: «Субтитры из речи» whisper.cpp - строки на новой дорожке, «Текст речи», «Вырезать паузы» по тишине речи; чужая модель и чужой путь не проходят', async () => {
  test.skip(!WH || !BASE, 'whisper.cpp or ggml-base.bin not found');
  test.setTimeout(240000);
  const { app, page, errors } = await launch();
  const dir = workDir('speech.mp4');
  await page.click('#tabEditor');
  await page.setInputFiles('#edFile', [path.join(dir, 'speech.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await page.click('#edAi');
  await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.aiReady === '1', null, { timeout: 30000 });
  await expect(page.locator('#edInsp')).toContainText('whisper.cpp');
  await page.locator('#edAiModel').selectOption(BASE.name);
  await page.click('#edAiSubs');
  await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.aiSubs || document.querySelector('#editorRoot').dataset.aiError, null, { timeout: 200000 });
  expect(await page.evaluate(() => document.querySelector('#editorRoot').dataset.aiError || '')).toBe('');
  const p = await page.evaluate(() => window.formatboxApp.editor.project);
  const subs = p.text.filter((x) => x.track === p.tracks.at(-1).id);
  expect(subs.length).toBeGreaterThanOrEqual(2);
  expect(subs.map((x) => x.text).join(' ').toLowerCase()).toMatch(/quick brown fox/);
  expect(p.speech.lang).toBe('en');
  await expect(page.locator('#edAiText .ed-phrase')).toHaveCount(p.speech.segs.length);
  // паузы - из тишины, найденной при распознавании (второй раз звук не собирается)
  const before = await page.evaluate(async () => (await import('/core/timeline.js')).videoDuration(window.formatboxApp.editor.project));
  await page.click('#edAiCut');
  await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.aiCut, null, { timeout: 60000 });
  const after = await page.evaluate(async () => (await import('/core/timeline.js')).videoDuration(window.formatboxApp.editor.project));
  expect(before - after).toBeGreaterThan(3);
  // подписи уехали вместе с речью: строка с «fox» начинается раньше
  const fox = (q) => q.text.find((x) => /fox/i.test(x.text)).start;
  expect(fox(await page.evaluate(() => window.formatboxApp.editor.project))).toBeLessThan(fox(p) - 2.5);
  const evil1 = await page.evaluate(async (proj) => window.formatbox.transcribe({ id: 'e1', project: proj, sources: { video: [], overlay: [], audio: [] }, model: '../../ggml-base.bin' }), JSON.stringify({}));
  expect(evil1.ok).toBe(false);
  expect(evil1.error).toBe('no-model');   // модель - только по имени из своего списка, путь из окна не берётся
  const evil2 = await page.evaluate(async () => window.formatbox.transcribe({ id: 'e2', project: '{}', sources: { video: ['C:/Windows/win.ini'], overlay: [], audio: [] }, model: 'ggml-base.bin' }));
  expect(evil2.ok).toBe(false);
  expect(evil2.error).toMatch(/not-allowed/);
  expect(errors).toEqual([]);
  await app.close();
});

test('ПК, ИИ офлайн без whisper.cpp: панель говорит, что программы нет, и предлагает указать её; распознавание - понятная ошибка', async () => {
  test.setTimeout(120000);
  const { app, page, errors } = await launch({ env: { FORMATBOX_WHISPER: path.join(os.tmpdir(), 'нет-такой', 'whisper-cli.exe') } });
  await page.click('#tabEditor');
  await page.setInputFiles('#edFile', [path.join(workDir('speech.mp4'), 'speech.mp4')]);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await page.click('#edAi');
  await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.aiReady === '0', null, { timeout: 30000 });
  await expect(page.locator('#edInsp')).toContainText('whisper.cpp is not found');   // язык окна тестов - английский (Windows en-US)
  await expect(page.locator('#edAiPick')).toBeVisible();
  await expect(page.locator('#edAiSubs')).toBeDisabled();
  const r = await page.evaluate(() => window.formatbox.transcribe({ id: 'n1', project: '{}', sources: { video: [], overlay: [], audio: [] }, model: 'ggml-base.bin' }));
  expect(r.ok).toBe(false);
  expect(r.error).toBe('no-whisper');
  expect(errors).toEqual([]);
  await app.close();
});
