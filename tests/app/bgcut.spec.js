// ПК, видеоредактор: «Убрать фон (ИИ)» у клипа поверх - настоящая u2netp и ffmpeg. Синяя главная дорожка, поверх -
// красный круг на светлом фоне: после выреза клип переходит на копию без фона, в готовом видео вокруг круга видна
// синяя дорожка, сам круг - красный. Ctrl+Z возвращает исходный файл.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { launch } from './helpers.js';
import { MODELS } from '../../electron/backend/aimodels.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

const CACHE = process.env.FORMATBOX_AI_CACHE || 'D:/DevCache/formatbox-ai/dl';

test('ПК, «Убрать фон (ИИ)» у клипа поверх: копия без фона, в готовом видео сквозь фон видна главная дорожка; Ctrl+Z - назад', { timeout: 240000 }, async () => {
  const ff = await findFfmpeg();
  test.skip(!ff || !fs.existsSync(path.join(CACHE, 'u2netp.onnx')), `нет ffmpeg или кэша ${CACHE}`);
  const ai = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-bgai-'));
  fs.copyFileSync(path.join(CACHE, 'u2netp.onnx'), path.join(ai, 'u2netp.onnx'));
  fs.writeFileSync(path.join(ai, 'u2netp.onnx.ok'), MODELS.u2netp.sha256);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-bgw-'));
  const mk = (name, vf) => { const r = spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'color=c=0xf0f0f5:s=320x240:r=25:d=2', '-vf', `${vf},format=yuv420p`, '-c:v', 'libx264', '-preset', 'ultrafast', path.join(work, name)], { encoding: 'utf8' }); expect(r.status, r.stderr.slice(-300)).toBe(0); };
  mk('blue.mp4', "geq=r=20:g=40:b=220");
  mk('disc.mp4', "geq=r='if(lt(hypot(X-160,Y-120),60),200,240)':g='if(lt(hypot(X-160,Y-120),60),40,240)':b='if(lt(hypot(X-160,Y-120),60),40,245)'");
  const { app, page, errors } = await launch({ env: { FORMATBOX_AI_DIR: ai, FORMATBOX_CUT_DIR: path.join(work, 'cut') } });
  try {
    await page.locator('#langSel').selectOption('ru');
    await page.click('#tabEditor');
    await page.setInputFiles('#edFile', [path.join(work, 'blue.mp4')]);
    await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
    await page.setInputFiles('#edOverlayFile', [path.join(work, 'disc.mp4')]);
    await page.waitForFunction(() => window.formatboxApp.editor.project.overlay.length === 1);
    // поверх - во весь кадр (масштаб 1, по центру): так круг и фон попадают в известные точки кадра
    const src0 = await page.evaluate(async () => {
      const e = window.formatboxApp.editor;
      const o = e.project.overlay[0];
      e.select('overlay', o.id);
      return o.src;
    });
    await page.locator('#edInsp').getByText('Размер, %').locator('..').locator('input').fill('100');
    await page.locator('#edInsp').getByText('Размер, %').locator('..').locator('input').press('Enter');
    await expect(page.locator('#edBgCut')).toHaveText('Убрать фон (ИИ)');
    await page.click('#edBgCut');
    await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.bgCut || document.querySelector('#editorRoot').dataset.bgCutError, null, { timeout: 180000 });
    expect(await page.evaluate(() => document.querySelector('#editorRoot').dataset.bgCutError || '')).toBe('');
    const o = await page.evaluate(() => window.formatboxApp.editor.project.overlay[0]);
    expect([o.alpha, o.name, o.in, o.src === src0]).toEqual([true, 'disc-bg.webm', 0, false]);
    expect(fs.readdirSync(path.join(work, 'cut')).filter((f) => f.endsWith('.webm'))).toHaveLength(1);
    await page.click('#edExport');
    await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.exportName, null, { timeout: 170000 });
    const out = path.join(work, await page.evaluate(() => document.querySelector('#editorRoot').dataset.exportName));
    const raw = spawnSync(ff.bin, ['-hide_banner', '-loglevel', 'error', '-ss', '1', '-i', out, '-frames:v', '1', '-vf', 'scale=320:180', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 }).stdout;
    expect(raw.length).toBe(320 * 180 * 3);
    const px = (x, y) => [...raw.subarray((y * 320 + x) * 3, (y * 320 + x) * 3 + 3)];
    // кадр 16:9, клипы 4:3 по высоте: содержимое x 40..280; круг - радиус 45 вокруг (160, 90)
    const [cr, cg, cb] = px(160, 90);
    expect(cr > 150 && cg < 90 && cb < 90, `круг ${[cr, cg, cb]}`).toBe(true);
    for (const [x, y] of [[230, 90], [160, 20], [90, 160]]) {
      const [er, , eb] = px(x, y);
      expect(eb > 150 && er < 90, `сквозь убранный фон в (${x}, ${y}) - синяя дорожка: ${px(x, y)}`).toBe(true);
    }
    await page.keyboard.press('Control+z');
    expect(await page.evaluate(() => window.formatboxApp.editor.project.overlay[0].src)).toBe(src0);
    expect(errors).toEqual([]);
  } finally { await app.close(); }
});
