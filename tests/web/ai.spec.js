// Видеоредактор, этап 12 (ИИ офлайн) - законы окна в браузере: кнопка «ИИ» открывает панель в «Свойствах»
// (распознавание - только в ПК, кнопка серая с объяснением); «Вырезать паузы» по громкости звука монтажа (ffmpeg.wasm)
// убирает тишину со сдвигом и отменяется одной правкой; «Текст речи» - фразы, щелчок ведёт к фразе, ✕ вырезает её;
// устаревшая речь видна; SRT туда и обратно; панель без наложений и обрезки в ru и en, в узком окне.
import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

const E = (page, fn, arg) => page.evaluate(fn, arg);
const dur = (page) => E(page, async () => { const T = await import('/core/timeline.js'); return T.videoDuration(window.formatboxApp.editor.project); });

async function withSpeechClip(page) {
  await page.setInputFiles('#edFile', ['tests/fixtures/speech.mp4']);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
}

test('«ИИ»: панель в «Свойствах», в браузере распознавание серое с объяснением; выбор клипа прячет панель, кнопка снова показывает', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const errors = await openApp(page, { query: 'view=editor' });
  await expect(page.locator('#edAi')).toHaveAttribute('aria-pressed', 'false');
  await page.click('#edAi');
  await expect(page.locator('#edAi')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#edInsp h3')).toHaveText('ИИ офлайн');
  await expect(page.locator('#edInsp')).toContainText('работает в ПК-версии');
  await expect(page.locator('#edAiSubs')).toBeDisabled();
  await expect(page.locator('#edAiCut')).toBeDisabled();
  await withSpeechClip(page);
  await expect(page.locator('#edAiCut')).toBeEnabled();
  await expect(page.locator('#edAiFillers')).toBeDisabled();
  await expect(page.locator('#edInsp')).toContainText('сначала «Субтитры из речи»');
  await E(page, () => window.formatboxApp.editor.select('video', window.formatboxApp.editor.project.video[0].id));
  await expect(page.locator('#edAi')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#edInsp h3')).toHaveText('Свойства');
  await page.click('#edAi');
  await expect(page.locator('#edInsp h3')).toHaveText('ИИ офлайн');
  expect(await E(page, () => window.formatboxApp.editor.selection.length)).toBe(0);
  await page.click('#edAi');
  await expect(page.locator('#edInsp h3')).toHaveText('Свойства');
  expect(errors).toEqual([]);
});

test('«Вырезать паузы» в браузере: тишина 0,9-4,2 с и хвост уходят со сдвигом (по краям 0,15 с), Ctrl+Z - назад одним шагом', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1400, height: 900 });
  const errors = await openApp(page, { query: 'view=editor' });
  await withSpeechClip(page);
  const before = await dur(page);
  expect(before).toBeCloseTo(7.48, 1);
  await page.click('#edAi');
  await page.locator('#edAiPause').selectOption('0.6');
  await page.click('#edAiCut');
  await page.waitForFunction(() => document.querySelector('#editorRoot').dataset.aiCut, null, { timeout: 150000 });
  expect(await E(page, () => document.querySelector('#editorRoot').dataset.aiCut)).toBe('2');
  const after = await dur(page);
  // вырезано ~ (4,26 - 0,88 - 0,3) + (7,48 - 6,68 - 0,15) = 3,73 с
  expect(before - after).toBeGreaterThan(3.3);
  expect(before - after).toBeLessThan(4.1);
  // на главной два куска (середина и хвост ушли); первый кончается в паузе (0,9 + 0,15), второй начинается с речи
  const clips = await E(page, () => window.formatboxApp.editor.project.video.map((c) => [c.in, c.out]));
  expect(clips.length).toBe(2);
  expect(clips[0][1]).toBeGreaterThan(0.9);
  expect(clips[0][1]).toBeLessThan(1.25);
  expect(clips[1][0]).toBeGreaterThan(3.9);
  await page.keyboard.press('Control+z');
  expect(await dur(page)).toBeCloseTo(before, 2);
  expect(errors).toEqual([]);
});

test('«Текст речи»: фразы списком, щелчок - отметка у фразы, ✕ вырезает фразу и всё после едет; клип сдвинули - речь «устарела»; «эээ» включаются', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const errors = await openApp(page, { query: 'view=editor' });
  await withSpeechClip(page);
  // речь как от whisper (настоящий ответ лежит в tests/fixtures/speech-whisper.json)
  const json = await (await import('node:fs')).promises.readFile('tests/fixtures/speech-whisper.json', 'utf8');
  await E(page, async (j) => {
    const S = await import('/core/speech.js');
    const d = S.parseWhisper(j);
    window.formatboxApp.editor.setSpeech({ ...d, model: 'ggml-base.bin', sil: [[0.88, 4.26], [6.68, 7.48]] });
  }, json);
  await page.click('#edAi');
  await expect(page.locator('#edAiText .ed-phrase')).toHaveCount(2);
  await expect(page.locator('#edAiText .ed-phrase').nth(1)).toContainText('quick brown fox');
  await expect(page.locator('#edAiFillers')).toBeEnabled();
  await page.locator('#edAiText .ed-ph-go').nth(1).click();
  expect(await E(page, () => window.formatboxApp.editor.time)).toBeCloseTo(4.16, 1);
  await expect(page.locator('#edAiText .ed-phrase').nth(1)).toHaveClass(/now/);
  const before = await dur(page);
  await page.locator('#edAiText .ed-ph-cut').first().click();
  expect(before - (await dur(page))).toBeCloseTo(2, 1);
  await expect(page.locator('#edAiText .ed-phrase')).toHaveCount(1);
  const seg = await E(page, () => window.formatboxApp.editor.project.speech.segs[0]);
  expect(seg.s).toBeCloseTo(2.16, 2);
  // клип обрезали руками - время речи уже не то
  await E(page, () => { const ed = window.formatboxApp.editor; ed.select('video', ed.project.video[0].id); });
  await page.locator('#edInsp input[type="number"]').first().fill('0.5');
  await page.locator('#edInsp input[type="number"]').first().dispatchEvent('change');
  // выбран клип - «ИИ» снимает выбор и показывает панель
  await page.click('#edAi');
  expect(await E(page, () => window.formatboxApp.editor.aiShown)).toBe(true);
  await expect(page.locator('#edInsp')).toContainText('Клипы двигали после распознавания');
  await expect(page.locator('#edAiText')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('SRT: «Открыть SRT» - строки на новой дорожке подписей со стилем «Субтитры»; «Сохранить SRT» - те же строки', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const errors = await openApp(page, { query: 'view=editor' });
  await withSpeechClip(page);
  await page.click('#edAi');
  const srt = '1\r\n00:00:00,500 --> 00:00:01,750\r\nПривет, мир\r\n\r\n2\r\n00:00:04,200 --> 00:00:07,000\r\nВторая строка\r\nв две\r\n';
  const tracks = await E(page, () => window.formatboxApp.editor.project.tracks.length);
  await page.setInputFiles('#edSrtFile', { name: 'subs.srt', mimeType: 'text/plain', buffer: Buffer.from(srt) });
  await expect.poll(() => E(page, () => window.formatboxApp.editor.project.text.length)).toBe(2);
  const p = await E(page, () => window.formatboxApp.editor.project);
  expect(p.tracks.length).toBe(tracks + 1);
  expect(p.text.map((x) => [x.text, x.start, x.end, x.track])).toEqual([['Привет, мир', 0.5, 1.75, p.tracks.at(-1).id], ['Вторая строка\nв две', 4.2, 7, p.tracks.at(-1).id]]);
  expect(p.text[0].bg?.color).toBe('#000000');
  // новые подписи не выбраны - панель на месте
  expect(await E(page, () => window.formatboxApp.editor.aiShown)).toBe(true);
  await page.click('#edAiSrtOut');
  const out = await E(page, () => document.querySelector('#editorRoot').dataset.srtOut);
  expect(out).toBe('1\n00:00:00,500 --> 00:00:01,750\nПривет, мир\n\n2\n00:00:04,200 --> 00:00:07,000\nВторая строка\nв две\n');
  // мусор вместо SRT - понятное сообщение, проект не меняется
  await page.setInputFiles('#edSrtFile', { name: 'bad.srt', mimeType: 'text/plain', buffer: Buffer.from('не субтитры') });
  await expect(page.locator('#toast')).toContainText('нет строк SRT');
  expect(await E(page, () => window.formatboxApp.editor.project.text.length)).toBe(2);
  expect(errors).toEqual([]);
});

for (const [lang, w] of [['ru', 1400], ['en', 1400], ['ru', 1024], ['en', 760]]) {
  test(`панель «ИИ» без наложений и обрезки: ${lang}, ${w} px; кнопки панели редактора в своём ряду`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    const errors = await openApp(page, { lang, query: 'view=editor' });
    await withSpeechClip(page);
    const json = await (await import('node:fs')).promises.readFile('tests/fixtures/speech-whisper.json', 'utf8');
    await E(page, async (j) => { const S = await import('/core/speech.js'); window.formatboxApp.editor.setSpeech({ ...S.parseWhisper(j), sil: [] }); }, json);
    await page.click('#edAi');
    await expect(page.locator('#edAiText .ed-phrase')).toHaveCount(2);
    const bad = await E(page, () => {
      const box = document.querySelector('#edInsp');
      const b = box.getBoundingClientRect();
      const out = [];
      for (const el of box.querySelectorAll('button, select, label, p, h4, a, .dd')) {
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        if (r.left < b.left - 1 || r.right > b.right + 1) out.push(`${el.tagName}.${el.className}: ${Math.round(r.left)}-${Math.round(r.right)} вне ${Math.round(b.left)}-${Math.round(b.right)}`);
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'visible' && el.tagName !== 'SELECT') out.push(`${el.tagName}.${el.className}: текст шире (${el.scrollWidth} > ${el.clientWidth})`);
      }
      if (box.scrollWidth > box.clientWidth + 1) out.push('панель листается вбок');
      return out;
    });
    expect(bad).toEqual([]);
    expect(await E(page, () => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('«ИИ» в браузере: и с клипом на шкале «Субтитры из речи» серая (распознавание - только ПК)', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page, { query: 'view=editor' });
  await page.setInputFiles('#edFile', ['tests/fixtures/speech.mp4']);
  await page.waitForFunction(() => window.formatboxApp.editor.project.video.length === 1);
  await page.click('#edAi');
  await expect(page.locator('#edAiSubs')).toBeDisabled();
});
