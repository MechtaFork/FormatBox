// ПК, видеоредактор: «Кадр по человеку (ИИ)» - настоящая u2netp; предмет идёт слева направо -> кадр 9:16, масштаб
// «заполнить» ((16/9)^2), ключи x каждые 0,5 с убывают (камера едет за предметом), одной правкой (Ctrl+Z - назад).
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, FIX } from './helpers.js';
import { MODELS } from '../../electron/backend/aimodels.js';

const CACHE = process.env.FORMATBOX_AI_CACHE || 'D:/DevCache/formatbox-ai/dl';

test('ПК, «Кадр по человеку»: 9:16, «заполнить», ключи x за идущим предметом, одной правкой', { timeout: 180000 }, async () => {
  test.skip(!fs.existsSync(path.join(CACHE, 'u2netp.onnx')), `нет кэша ${CACHE}`);
  const ai = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-rf-'));
  fs.copyFileSync(path.join(CACHE, 'u2netp.onnx'), path.join(ai, 'u2netp.onnx'));
  fs.writeFileSync(path.join(ai, 'u2netp.onnx.ok'), MODELS.u2netp.sha256);
  const { app, page, errors } = await launch({ env: { FORMATBOX_AI_DIR: ai } });
  try {
    await page.click('#tabEditor');
    await page.setInputFiles('#edFile', [path.join(FIX, 'walk.mp4')]);
    await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
    await page.evaluate(() => { const e = window.formatboxApp.editor; e.select('video', e.project.video[0].id); });
    await page.click('#edReframe');
    await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.reframe || document.querySelector('#editorRoot').dataset.reframeError, null, { timeout: 120000 });
    expect(await page.evaluate(() => document.querySelector('#editorRoot').dataset.reframeError || '')).toBe('');
    const r = await page.evaluate(() => { const p = window.formatboxApp.editor.project; const c = p.video[0]; return { aspect: p.aspect, scale: c.scale, xs: (c.kf?.x || []).map((k) => k.v) }; });
    expect(r.aspect).toBe('9:16');
    expect(Math.abs(r.scale - (16 / 9) ** 2)).toBeLessThan(0.01);
    expect(r.xs.length).toBe(6);
    for (let i = 1; i < r.xs.length; i++) expect(r.xs[i]).toBeLessThanOrEqual(r.xs[i - 1] + 1e-6);
    expect(r.xs[0] - r.xs.at(-1), JSON.stringify(r.xs) + ' u: ' + await page.evaluate(() => document.querySelector('#editorRoot').dataset.reframePts)).toBeGreaterThan(0.3);
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => window.formatboxApp.editor.project.aspect !== '9:16');
    expect(errors).toEqual([]);
  } finally { await app.close(); }
});
