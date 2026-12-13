// Фоторедактор: окно поверх ядра core/photo.js. Просмотр - холст (уменьшенная копия фото по тому же рецепту, что и
// экспорт в полном размере), вкладки справа: «Кадр», «Цвет», «Ретушь», «Слои», «Экспорт». Отмена и повтор без предела,
// пачка фото - тот же рецепт на каждое. Слои (текст, стикеры, фигуры, рисование) рисуются здесь одной функцией и в
// просмотре, и в готовом файле.
import * as PH from '../core/photo.js';
import * as SPL from '../core/split.js';
import * as T from '../core/timeline.js';
import { PRESETS, ADJ } from '../core/color.js';
import * as STK from '../core/stickers.js';
import { removeBackground } from '../core/image/background.js';
import * as AI from '../core/aiphoto.js';
import { errorText } from '../core/errors.js';
import { FONT_CSS } from './editor.js';
import { enhanceAll } from './picker.js';

const PREVIEW_LONG = 1600;      // длинная сторона копии для просмотра
const HANDLE = 10;              // ручка рамки кадра, точек экрана
const TABS = ['crop', 'color', 'retouch', 'layers', 'export'];
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

// Слои поверх картинки W x H (точки): одна функция для просмотра и для готового файла
export function drawLayers(g, d, W, H, { selected = null } = {}) {
  const m = Math.min(W, H);
  for (const l of d.layers) {
    g.save();
    g.globalAlpha = l.opacity;
    const b = PH.layerBox(l, W, H);
    g.translate(b.cx, b.cy);
    g.rotate((l.rot * Math.PI) / 180);
    if (l.kind === 'text') {
      const px = l.size * H;
      g.font = `${l.italic ? 'italic ' : ''}${l.bold ? 700 : 400} ${px}px ${FONT_CSS[l.font] || FONT_CSS.sans}`;
      g.textBaseline = 'middle';
      g.textAlign = l.align === 'left' ? 'left' : l.align === 'right' ? 'right' : 'center';
      const lines = l.text.split('\n'), lh = px * 1.2;
      const widths = lines.map((s) => g.measureText(s).width), bw = Math.max(1, ...widths);
      const x0 = l.align === 'left' ? -bw / 2 : l.align === 'right' ? bw / 2 : 0;
      const k = H / 720;
      if (l.bg) {
        const pad = l.bg.pad * k;
        g.save();
        g.globalAlpha *= l.bg.alpha / 100;
        g.fillStyle = l.bg.color;
        g.beginPath();
        g.roundRect(-bw / 2 - pad, (-lh * lines.length) / 2 - pad * 0.6, bw + 2 * pad, lh * lines.length + pad * 1.2, l.bg.radius * k);
        g.fill();
        g.restore();
      }
      lines.forEach((s, i) => {
        const y = (i - (lines.length - 1) / 2) * lh;
        if (l.shadow) { g.save(); g.shadowColor = l.shadow.color; g.shadowBlur = l.shadow.blur * k; g.shadowOffsetX = l.shadow.dx * k; g.shadowOffsetY = l.shadow.dy * k; g.fillStyle = l.color; g.fillText(s, x0, y); g.restore(); }
        if (l.outline && l.outline.w > 0) { g.lineJoin = 'round'; g.lineWidth = Math.max(1, (px * l.outline.w) / 100); g.strokeStyle = l.outline.color; g.strokeText(s, x0, y); }
        g.fillStyle = l.color;
        g.fillText(s, x0, y);
      });
      b.w = bw; b.h = lh * lines.length;
    } else if (l.kind === 'sticker') {
      const s = b.w;
      if (STK.isEmoji(l.sticker)) {
        g.font = `${Math.round(s * 0.78)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(STK.emojiChar(l.sticker), 0, s * 0.04);
      } else {
        g.beginPath();
        STK.shapePoints(l.sticker).forEach(([x, y], i) => (i ? g.lineTo((x - 0.5) * s, (y - 0.5) * s) : g.moveTo((x - 0.5) * s, (y - 0.5) * s)));
        g.closePath();
        g.fillStyle = l.color; g.fill();
        g.lineJoin = 'round'; g.lineWidth = Math.max(1, s * 0.02); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.stroke();
      }
    } else if (l.kind === 'shape') {
      g.lineWidth = Math.max(1, l.strokeW * m);
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      if (l.shape === 'rect') g.rect(-b.w / 2, -b.h / 2, b.w, b.h);
      else if (l.shape === 'ellipse') g.ellipse(0, 0, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
      else {
        g.moveTo(-b.w / 2, b.h / 2); g.lineTo(b.w / 2, -b.h / 2);
        if (l.shape === 'arrow') {
          const a = Math.atan2(-b.h, b.w), hl = Math.max(8, g.lineWidth * 4);
          g.moveTo(b.w / 2, -b.h / 2); g.lineTo(b.w / 2 - hl * Math.cos(a - 0.45), -b.h / 2 - hl * Math.sin(a - 0.45));
          g.moveTo(b.w / 2, -b.h / 2); g.lineTo(b.w / 2 - hl * Math.cos(a + 0.45), -b.h / 2 - hl * Math.sin(a + 0.45));
        }
      }
      if (l.fill && (l.shape === 'rect' || l.shape === 'ellipse')) { g.fillStyle = l.fill; g.fill(); }
      if (l.stroke) { g.strokeStyle = l.stroke; g.stroke(); }
    } else {
      g.rotate((-l.rot * Math.PI) / 180);
      g.translate(-b.cx, -b.cy);
      g.lineWidth = Math.max(1, l.width * m); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = l.color;
      g.beginPath();
      l.pts.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H)));
      g.stroke();
      g.translate(b.cx, b.cy);
    }
    if (selected === l.id) {
      g.globalAlpha = 1;
      g.setLineDash([6, 4]); g.lineWidth = 1.5; g.strokeStyle = '#ffd60a';
      const pad = 6;
      g.strokeRect(-b.w / 2 - pad, -b.h / 2 - pad, b.w + pad * 2, b.h + pad * 2);
    }
    g.restore();
  }
}

export function createPhoto(root, { app, t, toast }) {
  let h = T.createHistory(PH.newPhoto(), Infinity);
  let src = null;               // полное фото {width, height, data}
  let prev = null;              // копия для просмотра
  let file = null;              // File или { path, name }
  let tab = 'crop';
  let tool = 'select';          // select | heal | draw
  let sel = null;               // выбранный слой
  let compare = false;          // держать «Сравнить» - видно исходник
  let healR = 0.03;
  let drawColor = '#ff3b30';
  let drawW = 0.01;
  let maskCache = { key: '', mask: null };
  // ИИ офлайн (ПК): вид выреза фона и ИИ-увеличение - настройки программы, не правки фото
  const desk = () => Boolean(app.platform.desktop && window.formatbox?.aiInfo);
  let aiPref = (() => { try { return { cut: 'ai', up: true, ...JSON.parse(localStorage.getItem('fb.photoAi') || '{}') }; } catch { return { cut: 'ai', up: true }; } })();
  aiPref.cut = AI.cutMode(aiPref.cut); aiPref.up = aiPref.up !== false;
  let aiInfo = null;            // { models: { u2netp: { state, size } ... } }
  let aiJob = null;             // { id, model, p } - скачивание или расчёт
  let aiNote = '';              // последняя ошибка ИИ словами
  const aiMasks = new Map();    // ключ маски -> маска ИИ
  const aiWait = new Map();     // ключ -> Promise маски
  const aiBlocked = new Set();  // модели, которые не скачались или не сработали: до действия человека - простой режим (без повторов по кругу)
  let busy = null;              // { ctl, text } - экспорт или пачка
  let exp = (() => { try { return { format: 'jpg', quality: 90, long: 'orig', ...JSON.parse(localStorage.getItem('fb.photoExport') || '{}') }; } catch { return { format: 'jpg', quality: 90, long: 'orig' }; } })();
  if (!PH.FORMATS.includes(exp.format)) exp.format = 'jpg';
  if (!PH.LONG.includes(exp.long)) exp.long = 'orig';
  exp.quality = Math.max(10, Math.min(100, Math.round(+exp.quality || 90)));
  const D = () => h.present;
  const $ = (s) => root.querySelector(s);

  root.innerHTML = `
    <div class="ph-top">
      <div class="ph-stage surface" id="phStage">
        <canvas id="phCanvas" width="960" height="640"></canvas>
        <div class="ph-empty" id="phEmpty"><span class="mode-art art-photo" aria-hidden="true"><i class="pic"><s></s></i><i class="crop"></i><i class="sl s1"><b></b></i><i class="sl s2"><b></b></i></span><b data-t="ph.empty"></b><span class="dim" data-t="ph.emptyHint"></span><button type="button" class="primary" id="phOpen2" data-t="ph.open2"></button><ul class="ph-feats"><li><b data-t="ph.tab.crop"></b><span data-t="ph.feat.crop"></span></li><li><b data-t="ph.tab.color"></b><span data-t="ph.feat.color"></span></li><li><b data-t="ph.tab.retouch"></b><span data-t="ph.feat.retouch"></span></li><li><b data-t="ph.tab.layers"></b><span data-t="ph.feat.layers"></span></li><li><b data-t="ph.tab.export"></b><span data-t="ph.feat.export"></span></li></ul></div>
      </div>
      <aside class="ph-insp surface" id="phInsp">
        <div class="ph-tabs" role="tablist" id="phTabs">${TABS.map((k) => `<button type="button" role="tab" data-tab="${k}" data-t="ph.tab.${k}"></button>`).join('')}</div>
        <div class="ph-ai-job" id="phAiJob" hidden><span id="phAiText"></span><progress id="phAiBar" max="1" value="0"></progress><button type="button" id="phAiCancel" data-t="ph.ai.cancel"></button></div>
        <div id="phPanel" class="ph-panel"></div>
      </aside>
    </div>
    <div class="ph-bar surface">
      <button type="button" id="phOpen" class="primary">+ <span data-t="ph.open"></span></button>
      <button type="button" id="phBatchBtn" data-tt="ph.batchTip"><span data-t="ph.batch"></span></button>
      <span class="sep"></span>
      <button type="button" id="phUndo" class="icon" data-tt="ed.undo">↶</button>
      <button type="button" id="phRedo" class="icon" data-tt="ed.redo">↷</button>
      <button type="button" id="phCompare" class="icon" data-tt="ph.compare"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M8 2v12"/><path d="M8 3h4.5A1.5 1.5 0 0 1 14 4.5v7a1.5 1.5 0 0 1-1.5 1.5H8z" fill="currentColor" stroke="none" opacity=".5"/></svg></button>
      <button type="button" id="phReset" data-tt="ph.resetTip"><span data-t="ph.reset"></span></button>
      <span class="sep"></span>
      <span class="ph-zoom" role="group" data-tt="ph.zoom"><button type="button" id="phZoomOut" class="icon" data-tt="ph.zoomOut">−</button><button type="button" id="phZoomFit" class="ph-zl" data-tt="ph.zoomFit">100 %</button><button type="button" id="phZoomIn" class="icon" data-tt="ph.zoomIn">+</button><button type="button" id="phZoom1" data-tt="ph.zoom1">1:1</button></span>
      <span class="ph-info dim" id="phInfo"></span>
      <span class="ph-right">
        <button type="button" id="phCancel" class="icon" data-tt="ph.cancel" hidden>✕</button>
        <button type="button" id="phExport" class="primary"></button>
      </span>
    </div>
    <input type="file" id="phFile" accept="image/*" hidden>
    <input type="file" id="phBatch" accept="image/*" multiple hidden>
    <input type="file" id="phLut" accept=".cube" hidden>`;
  const canvas = $('#phCanvas');
  const g = canvas.getContext('2d');

  function apply(next) {
    if (next === D()) return;
    h = T.commit(h, next);
    if (sel && !D().layers.some((l) => l.id === sel)) sel = null;
    render();
  }
  // ---------- файлы ----------
  async function decode(f) {
    const blob = f instanceof Blob ? f : new Blob([await app.platform.read({ src: { path: f.path } })]);
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const cg = c.getContext('2d', { willReadFrequently: true });
    cg.drawImage(bmp, 0, 0);
    bmp.close?.();
    const id = cg.getImageData(0, 0, c.width, c.height);
    return { width: id.width, height: id.height, data: id.data };
  }
  function shrink(im, long) {
    const k = Math.min(1, long / Math.max(im.width, im.height));
    if (k >= 1) return im;
    const a = document.createElement('canvas'); a.width = im.width; a.height = im.height;
    a.getContext('2d').putImageData(new ImageData(im.data, im.width, im.height), 0, 0);
    const b = document.createElement('canvas'); b.width = Math.max(1, Math.round(im.width * k)); b.height = Math.max(1, Math.round(im.height * k));
    const bg = b.getContext('2d', { willReadFrequently: true });
    bg.imageSmoothingQuality = 'high';
    bg.drawImage(a, 0, 0, b.width, b.height);
    const id = bg.getImageData(0, 0, b.width, b.height);
    return { width: id.width, height: id.height, data: id.data };
  }
  async function openFile(f) {
    try {
      const im = await decode(f);
      src = im; prev = shrink(im, PREVIEW_LONG); file = f;
      h = T.createHistory(PH.newPhoto({ name: f.name, width: im.width, height: im.height }), Infinity);
      sel = null; tool = 'select'; maskCache = { key: '', mask: null };
      zoom = 1; pan = [0, 0];
      root.dataset.loaded = f.name;
      render();
    } catch { toast(`${f.name}: ${t('err.unsupported')}`); }
  }
  async function pick(multi) {
    if (app.platform.desktop && window.formatbox?.pickFiles) {
      const files = await window.formatbox.pickFiles();
      if (!files.length) return;
      if (multi) runBatch(files); else openFile(files[0]);
      return;
    }
    $(multi ? '#phBatch' : '#phFile').click();
  }
  const withPath = (f) => { if (app.platform.desktop && window.formatbox?.pathFor) { try { const p = window.formatbox.pathFor(f); if (p) f.path = p; } catch { /* без пути */ } } return f; };
  $('#phFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(withPath(f)); });
  $('#phBatch').addEventListener('change', (e) => { const fs = [...e.target.files].map(withPath); e.target.value = ''; if (fs.length) runBatch(fs); });
  $('#phOpen').addEventListener('click', () => pick(false));
  $('#phOpen2').addEventListener('click', () => pick(false));
  $('#phBatchBtn').addEventListener('click', () => { if (!src) { toast(t('ph.batchFirst')); return; } pick(true); });
  root.addEventListener('dragover', (e) => { e.preventDefault(); });
  root.addEventListener('drop', (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith('image/')); if (f) openFile(withPath(f)); });

  // ---------- сборка ----------
  // Маска переднего плана (фон - однотонный по краям кадра): для «Размытие фона» и «Убрать фон»
  const baseOf = (d, im) => PH.renderPhoto({ ...d, color: {}, filter: null, lut: null, curve: null, fx: {}, cutout: false }, im);
  const geoKey = (d, im) => JSON.stringify([im.width, im.height, d.rot, d.flipH, d.flipV, d.straighten, d.crop, d.heal]);
  const useAi = () => desk() && aiPref.cut !== 'simple' && !aiBlocked.has(AI.CUT_MODEL[aiPref.cut]);
  const aiKey = (d, im) => `${aiPref.cut}|${geoKey(d, im)}`;
  // простая маска: фон однотонный по краям кадра (и запасной путь, когда ИИ недоступен)
  function simpleMask(d, im) {
    const key = geoKey(d, im);
    if (maskCache.key === key && maskCache.im === im) return maskCache.mask;
    const base = baseOf(d, im);
    const cut = removeBackground(base, { tolerance: 14, feather: 2 });
    const mask = new Uint8Array(base.width * base.height);
    for (let i = 0; i < mask.length; i++) mask[i] = cut.data[i * 4 + 3];
    maskCache = { key, im, mask };
    return mask;
  }
  // для просмотра: маска ИИ, если готова; пока считается - простая (ИИ дорисует)
  function maskFor(d, im) {
    if (!d.cutout && !d.fx.blurBg) return null;
    if (useAi()) {
      const key = aiKey(d, im);
      if (aiMasks.has(key)) return aiMasks.get(key);
      aiMask(d, im).then((m) => { if (m) draw(); });
    }
    return simpleMask(d, im);
  }
  // для сохранения: дождаться маски ИИ (не вышло - простая)
  async function maskReady(d, im) {
    if (!d.cutout && !d.fx.blurBg) return null;
    return (useAi() && await aiMask(d, im)) || simpleMask(d, im);
  }
  function aiMask(d, im) {
    const key = aiKey(d, im);
    if (aiMasks.has(key)) return Promise.resolve(aiMasks.get(key));
    if (aiWait.has(key)) return aiWait.get(key);
    const model = AI.CUT_MODEL[aiPref.cut];
    const run = (async () => {
      if (!(await aiEnsure(model))) { aiBlocked.add(model); return null; }
      const base = baseOf(d, im);
      const id = `ai-cut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const r = await window.formatbox.aiCutout({ id, model, input: AI.u2Input(base.data, base.width, base.height) });
      if (!r.ok) { aiBlocked.add(model); aiFail(r.error); return null; }
      const mask = AI.u2Mask(r.pred, AI.U2_SIZE, base.width, base.height);
      if (aiMasks.size > 8) aiMasks.delete(aiMasks.keys().next().value);
      aiMasks.set(key, mask);
      root.dataset.aiMask = `${model}|${base.width}x${base.height}`;
      return mask;
    })().finally(() => aiWait.delete(key));
    aiWait.set(key, run);
    return run;
  }
  // ---------- ИИ: модели скачиваются при первом использовании, ход и отмена в панели ----------
  async function aiRefresh() { if (desk()) { try { aiInfo = await window.formatbox.aiInfo(); } catch { aiInfo = null; } } return aiInfo; }
  const aiReady = (model) => aiInfo?.models?.[model]?.state === 'ready';
  let aiGetting = null;
  async function aiEnsure(model) {
    if (!aiInfo) await aiRefresh();
    if (aiReady(model)) return true;
    if (aiGetting?.model === model) return aiGetting.run;
    if (aiGetting) await aiGetting.run.catch(() => {});
    const id = `ai-get-${Date.now()}`;
    aiJob = { id, model, p: 0 }; aiNote = ''; showAiJob();
    const run = window.formatbox.aiGet({ id, model }).then(async (r) => {
      await aiRefresh();
      if (!r.ok) { aiFail(r.error); return false; }
      return aiReady(model);
    }).finally(() => { aiJob = null; aiGetting = null; showAiJob(); render(); });
    aiGetting = { model, run };
    return run;
  }
  function aiFail(error) {
    const code = String(error || '').split(':')[0].trim();
    aiNote = t(`ph.ai.err.${['offline', 'canceled', 'bad-hash', 'bad-size', 'http', 'no-model', 'esrgan-failed'].includes(code) ? code : 'other'}`);
    root.dataset.aiError = code;
    toast(aiNote);
    render();
  }
  const mb = (b) => (b / 1048576).toLocaleString(document.documentElement.lang || 'ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function showAiJob() {
    const box = $('#phAiJob');
    box.hidden = !aiJob;
    if (!aiJob) return;
    const size = aiInfo?.models?.[aiJob.model]?.size || 0;
    $('#phAiText').textContent = aiJob.up ? t('ph.ai.upRun', { p: Math.round(aiJob.p * 100) }) : t('ph.ai.get', { name: t(`ph.ai.m.${aiJob.model}`), p: Math.round(aiJob.p * 100), got: mb(size * aiJob.p), size: mb(size) });
    $('#phAiBar').value = aiJob.p;
  }
  window.formatbox?.onProgress?.(({ id, p }) => { if (aiJob && aiJob.id === id) { aiJob.p = p; showAiJob(); } });
  $('#phAiCancel').addEventListener('click', () => { if (aiJob) window.formatbox.cancel(aiJob.id); });
  function setAiPref(patch) {
    aiPref = { ...aiPref, ...patch };
    try { localStorage.setItem('fb.photoAi', JSON.stringify(aiPref)); } catch { /* приватный режим */ }
    aiNote = ''; aiBlocked.clear(); render();
  }
  // ИИ-увеличение ×4 (Real-ESRGAN) и уменьшение до ×2; null - не вышло (тогда обычное плавное)
  async function aiUpscale2(c) {
    if (!(await aiEnsure('esrgan'))) return null;
    const png = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer());
    const id = `ai-up-${Date.now()}`;
    aiJob = { id, model: 'esrgan', p: 0, up: true }; showAiJob();
    try {
      const r = await window.formatbox.aiUpscale({ id, png });
      if (!r.ok) { aiFail(r.error); return null; }
      const bmp = await createImageBitmap(new Blob([r.bytes], { type: 'image/png' }));
      const big = document.createElement('canvas'); big.width = bmp.width; big.height = bmp.height;
      const bg = big.getContext('2d', { willReadFrequently: true }); bg.drawImage(bmp, 0, 0);
      const half = AI.halve(bg.getImageData(0, 0, big.width, big.height).data, big.width, big.height);
      const out = document.createElement('canvas'); out.width = half.width; out.height = half.height;
      out.getContext('2d').putImageData(new ImageData(half.data, half.width, half.height), 0, 0);
      root.dataset.aiUp = `${c.width}x${c.height}->${out.width}x${out.height}`;
      return out;
    } finally { aiJob = null; showAiJob(); }
  }
  function renderFull(d, im, mask = maskFor(d, im)) {
    const out = PH.renderPhoto(d, im, { mask });
    const c = document.createElement('canvas'); c.width = out.width; c.height = out.height;
    const cg = c.getContext('2d');
    cg.putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
    drawLayers(cg, d, out.width, out.height);
    return c;
  }
  // ---------- просмотр ----------
  let view = { x: 0, y: 0, w: 1, h: 1, k: 1 };    // где картинка на холсте и масштаб
  // масштаб просмотра (доля от вписанного) и сдвиг; img - размер показанной картинки (для масштаба кнопками и колёсиком)
  let zoom = 1, pan = [0, 0], img = [1, 1], space = false, overCanvas = false;
  let raf = 0;
  const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawNow(); }); };
  function drawNow() {
    const stage = $('#phStage');
    const cw = Math.max(200, stage.clientWidth - 24), ch = Math.max(200, stage.clientHeight - 24);
    canvas.width = cw; canvas.height = ch;
    g.clearRect(0, 0, cw, ch);
    $('#phEmpty').hidden = Boolean(src);
    if (!src) return;
    const d = D();
    const cropMode = tab === 'crop';
    // в «Кадр» видно всё фото (выпрямленное), рамка - поверх
    const shown = compare ? PH.newPhoto({ width: d.w, height: d.h }) : cropMode ? { ...d, crop: null } : d;
    const c = renderFull(compare ? shown : { ...shown, layers: cropMode ? [] : shown.layers }, prev);
    img = [c.width, c.height];
    const pv = SPL.photoView(cw, ch, c.width, c.height, zoom, pan);
    pan = pv.pan;
    const k = pv.k, w = pv.w, hh = pv.h;
    view = { x: pv.x, y: pv.y, w, h: hh, k };
    $('#phZoomFit').textContent = SPL.zoomLabel(k * (prev.width / src.width));
    // шахматка под прозрачным - только видимые клетки (при 32x картинка во много экранов)
    g.save();
    g.beginPath(); g.rect(view.x, view.y, w, hh); g.clip();
    const x0 = Math.max(0, Math.floor(-view.x / 12) * 12), y0 = Math.max(0, Math.floor(-view.y / 12) * 12);
    const x1 = Math.min(w, cw - view.x), y1 = Math.min(hh, ch - view.y);
    for (let y = y0; y < y1; y += 12) for (let x = x0; x < x1; x += 12) { g.fillStyle = ((x + y) / 12) % 2 ? '#3a3a44' : '#2a2a32'; g.fillRect(view.x + x, view.y + y, 12, 12); }
    g.restore();
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, view.x, view.y, w, hh);
    if (!compare && !cropMode && sel) {
      g.save(); g.translate(view.x, view.y); g.scale(k, k);
      const l = d.layers.find((x) => x.id === sel);
      // только рамка выделения: сам слой уже на картинке (прозрачность 0 - не рисуется второй раз)
      if (l) drawLayers(g, { ...d, layers: [{ ...l, opacity: 0 }] }, c.width, c.height, { selected: sel });
      g.restore();
    }
    if (cropMode && !compare) drawCropFrame(d);
    root.dataset.drawn = String(Date.now());
  }
  function cropRectPx(d) {
    const c = d.crop || { x: 0, y: 0, w: 1, h: 1 };
    return { x: view.x + c.x * view.w, y: view.y + c.y * view.h, w: c.w * view.w, h: c.h * view.h };
  }
  function drawCropFrame(d) {
    const r = cropRectPx(d);
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.beginPath(); g.rect(view.x, view.y, view.w, view.h); g.rect(r.x, r.y, r.w, r.h); g.fill('evenodd');
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.strokeRect(r.x, r.y, r.w, r.h);
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1;
    for (const f of [1 / 3, 2 / 3]) { g.beginPath(); g.moveTo(r.x + r.w * f, r.y); g.lineTo(r.x + r.w * f, r.y + r.h); g.moveTo(r.x, r.y + r.h * f); g.lineTo(r.x + r.w, r.y + r.h * f); g.stroke(); }
    g.fillStyle = '#ffffff';
    for (const [x, y] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) g.fillRect(x - HANDLE / 2, y - HANDLE / 2, HANDLE, HANDLE);
    g.restore();
  }

  // ---------- мышь ----------
  const at = (e) => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) * (canvas.width / b.width), (e.clientY - b.top) * (canvas.height / b.height)]; };
  const frac = (x, y) => [(x - view.x) / view.w, (y - view.y) / view.h];
  function hitLayer(u, v) {
    const d = D();
    const [W, H] = [view.w / view.k, view.h / view.k];
    for (let i = d.layers.length - 1; i >= 0; i--) {
      const l = d.layers[i];
      const b = PH.layerBox(l, W, H);
      let bw = b.w, bh = b.h;
      if (l.kind === 'text') { g.save(); g.font = `${l.bold ? 700 : 400} ${l.size * H}px ${FONT_CSS[l.font] || FONT_CSS.sans}`; bw = Math.max(...l.text.split('\n').map((s) => g.measureText(s).width)); bh = l.size * H * 1.2 * l.text.split('\n').length; g.restore(); }
      const a = (-l.rot * Math.PI) / 180, dx = u * W - b.cx, dy = v * H - b.cy;
      const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(rx) <= Math.max(bw, 16) / 2 + 6 && Math.abs(ry) <= Math.max(bh, 16) / 2 + 6) return l.id;
    }
    return null;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!src || compare || e.button !== 0) return;
    const [x, y] = at(e);
    const [u, v] = frac(x, y);
    const d0 = D();
    if (tab === 'crop') return cropDrag(e, x, y, d0);
    if (tool === 'heal') {
      if (u < 0 || v < 0 || u > 1 || v > 1) return;
      const [sx, sy] = PH.toSource(d0, u, v);
      apply(PH.addHeal(d0, { x: sx, y: sy, r: healR }));
      return;
    }
    if (tool === 'draw') {
      const pts = [[u, v]];
      canvas.setPointerCapture(e.pointerId);
      const move = (ev) => { const [a, b] = frac(...at(ev)); pts.push([a, b]); g.save(); g.strokeStyle = drawColor; g.lineCap = 'round'; g.lineWidth = Math.max(1, drawW * Math.min(view.w, view.h)); g.beginPath(); const p = pts[pts.length - 2]; g.moveTo(view.x + p[0] * view.w, view.y + p[1] * view.h); g.lineTo(view.x + a * view.w, view.y + b * view.h); g.stroke(); g.restore(); };
      const up = () => { canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); const r = PH.addLayer(D(), 'draw', { pts, color: drawColor, width: drawW }); if (r.id) apply(r.doc); };
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', up);
      return;
    }
    const id = hitLayer(u, v);
    sel = id;
    if (!id) { render(); return; }
    if (tab !== 'layers') tab = 'layers';
    const l0 = d0.layers.find((l) => l.id === id);
    canvas.setPointerCapture(e.pointerId);
    let moved = d0;
    const move = (ev) => {
      const [a, b] = frac(...at(ev));
      const patch = l0.kind === 'draw' ? { pts: l0.pts.map(([px, py]) => [px + a - u, py + b - v]) } : { x: l0.x + a - u, y: l0.y + b - v };
      moved = PH.updateLayer(d0, id, patch);
      h = { ...h, present: moved };
      draw();
    };
    const up = () => {
      canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up);
      h = { ...h, present: d0 };
      apply(moved);
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    render();
  });
  // масштаб просмотра: колёсико (над выбранным слоем - с Ctrl), кнопки, Ctrl+0 / Ctrl+1 / Ctrl+= / Ctrl+-
  function zoomBy(f, ax = canvas.width / 2, ay = canvas.height / 2) {
    if (!src) return;
    const r = SPL.zoomAround(canvas.width, canvas.height, img[0], img[1], zoom, pan, f, ax, ay);
    zoom = r.z; pan = r.pan; draw();
  }
  function zoomFit() { zoom = 1; pan = [0, 0]; draw(); }
  function zoomActual() {
    if (!src) return;
    zoom = Math.min(SPL.ZOOM_MAX, SPL.zoomActual(canvas.width, canvas.height, img[0], img[1]) * (src.width / prev.width));
    pan = [0, 0]; draw();
  }
  // сдвиг просмотра: средняя кнопка или пробел + левая (как в графических редакторах)
  canvas.addEventListener('pointerdown', (e) => {
    if (!src || !(e.button === 1 || (e.button === 0 && space))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const k = canvas.width / canvas.getBoundingClientRect().width, x0 = e.clientX, y0 = e.clientY, p0 = pan;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
    const move = (ev) => { pan = [p0[0] + (ev.clientX - x0) * k, p0[1] + (ev.clientY - y0) * k]; draw(); };
    const up = () => { canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.style.cursor = space ? 'grab' : ''; render(); };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
  }, { capture: true });
  canvas.addEventListener('wheel', (e) => {
    if (!src) return;
    const l = sel && D().layers.find((x) => x.id === sel);
    if (!l || tab === 'crop' || e.ctrlKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? SPL.ZOOM_STEP : 1 / SPL.ZOOM_STEP, ...at(e)); return; }
    // колёсико над выбранным слоем - слой крупнее / мельче
    e.preventDefault();
    const f = e.deltaY < 0 ? 1.08 : 1 / 1.08;
    const patch = l.kind === 'shape' ? { w: l.w * f, h: l.h * f } : l.kind === 'draw' ? { width: l.width * f } : { size: l.size * f };
    apply(PH.updateLayer(D(), l.id, patch));
  }, { passive: false });
  function cropDrag(e, x, y, d0) {
    const r = cropRectPx(d0);
    const near = (a, b) => Math.abs(a - b) <= HANDLE;
    const left = near(x, r.x), right = near(x, r.x + r.w), top = near(y, r.y), bottom = near(y, r.y + r.h);
    const inside = x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
    if (!(left || right || top || bottom || inside)) return;
    const c0 = d0.crop || { x: 0, y: 0, w: 1, h: 1 };
    canvas.setPointerCapture(e.pointerId);
    let next = d0;
    const move = (ev) => {
      const [mx, my] = at(ev);
      const du = (mx - x) / view.w, dv = (my - y) / view.h;
      let c;
      if (!(left || right || top || bottom)) c = { ...c0, x: c0.x + du, y: c0.y + dv };
      else {
        let x0 = c0.x, y0 = c0.y, x1 = c0.x + c0.w, y1 = c0.y + c0.h;
        if (left) x0 = Math.min(x1 - PH.CROP_MIN, Math.max(0, x0 + du));
        if (right) x1 = Math.max(x0 + PH.CROP_MIN, Math.min(1, x1 + du));
        if (top) y0 = Math.min(y1 - PH.CROP_MIN, Math.max(0, y0 + dv));
        if (bottom) y1 = Math.max(y0 + PH.CROP_MIN, Math.min(1, y1 + dv));
        c = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
      next = PH.setCrop(d0, c);
      h = { ...h, present: next };
      draw();
    };
    const up = () => { canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); h = { ...h, present: d0 }; apply(next); };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
  }
  // «Сравнить»: пока кнопка зажата - исходник
  const cmp = $('#phCompare');
  const cmpOn = (on) => { compare = on; cmp.setAttribute('aria-pressed', String(on)); draw(); };
  cmp.addEventListener('pointerdown', () => cmpOn(true));
  for (const ev of ['pointerup', 'pointerleave']) cmp.addEventListener(ev, () => { if (compare) cmpOn(false); });

  // ---------- свойства ----------
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function field(key, input) { const row = el('label', 'ed-field'); row.append(el('span', '', t(key)), input); return row; }
  function selIn(value, opts, onSet) {
    const s = document.createElement('select');
    for (const [v, label] of opts) { const o = el('option', '', label); o.value = v; s.append(o); }
    s.value = String(value);
    s.addEventListener('change', () => onSet(s.value));
    return s;
  }
  function btn(key, fn, { cls = 'ed-act', pressed, id } = {}) {
    const b = el('button', cls, t(key)); b.type = 'button'; b.dataset.act = key;
    if (id) b.id = id;
    if (pressed != null) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', fn);
    return b;
  }
  // Ползунок: тянуть - видно сразу, отпустил - одна правка в истории
  function slider(key, value, min, max, onLive, id) {
    const row = el('label', 'ed-field ph-slider');
    const lab = el('span', '', t(key));
    const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.value = value; r.step = 1;
    if (id) r.id = id;
    const out = el('output', 'ph-val', String(value));
    const d0 = D();
    r.addEventListener('input', () => { out.textContent = r.value; h = { ...h, present: onLive(d0, +r.value) }; draw(); });
    let last = +value;          // то же значение второй раз (change без движения) - не правка
    r.addEventListener('change', () => { if (+r.value === last) { h = { ...h, present: D() }; return; } last = +r.value; const next = onLive(d0, +r.value); h = { ...h, present: d0 }; apply(next); });
    row.append(lab, r, out);
    return row;
  }
  function renderPanel() {
    for (const b of root.querySelectorAll('#phTabs [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    const box = $('#phPanel');
    const keep = box.scrollTop;
    box.textContent = '';
    const d = D();
    if (!src) { box.append(el('p', 'dim', t('ph.noPhoto'))); return; }
    if (tab === 'crop') {
      const aspect = selIn(d.aspect, Object.keys(PH.ASPECTS).map((k) => [k, k === 'free' ? t('ph.aspect.free') : k === 'orig' ? t('ph.aspect.orig') : k]), (v) => apply(PH.setAspect(D(), v)));
      aspect.id = 'phAspect';
      box.append(field('ph.aspect', aspect));
      box.append(slider('ph.straighten', d.straighten, -PH.STRAIGHTEN_MAX, PH.STRAIGHTEN_MAX, (q, v) => PH.setStraighten(q, v), 'phStraighten'));
      const row = el('div', 'ed-acts');
      row.append(btn('ph.rotL', () => apply(PH.rotate(D(), -1)), { id: 'phRotL' }), btn('ph.rotR', () => apply(PH.rotate(D(), 1)), { id: 'phRotR' }), btn('ph.flipH', () => apply(PH.flip(D(), 'h')), { id: 'phFlipH' }), btn('ph.flipV', () => apply(PH.flip(D(), 'v')), { id: 'phFlipV' }));
      box.append(row, btn('ph.cropReset', () => apply(PH.setStraighten({ ...D(), crop: null, aspect: 'free' }, 0))), el('p', 'dim ph-note', t('ph.cropHint')));
    } else if (tab === 'color') {
      const flt = selIn(d.filter?.id || '', [['', t('ed.filter.none')], ...Object.keys(PRESETS).map((k) => [k, t(`ed.filter.${k}`)])], (v) => apply(PH.setFilter(D(), v || null, D().filter?.k ?? 100)));
      flt.id = 'phFilter';
      box.append(field('ed.filter', flt));
      if (d.filter) box.append(slider('ed.filterK', d.filter.k, 0, 100, (q, v) => PH.setFilter(q, q.filter.id, v), 'phFilterK'));
      for (const k of ADJ) box.append(slider(`ed.adj.${k}`, d.color[k] || 0, -100, 100, (q, v) => PH.setColor(q, { [k]: v }), `phAdj-${k}`));
      // кривая: три точки (тени, середина, света) - самое нужное из кривых
      const cv = d.curve || [[0, 0], [128, 128], [255, 255]];
      const mid = cv.find((p) => p[0] === 128)?.[1] ?? 128, lo = cv.find((p) => p[0] === 0)?.[1] ?? 0, hi = cv.find((p) => p[0] === 255)?.[1] ?? 255;
      box.append(el('h4', 'ed-sub', t('ph.curve')));
      box.append(slider('ph.curveLo', lo, 0, 128, (q, v) => PH.setCurve(q, [[0, v], [128, mid], [255, hi]]), 'phCurveLo'));
      box.append(slider('ph.curveMid', mid, 32, 224, (q, v) => PH.setCurve(q, [[0, lo], [128, v], [255, hi]]), 'phCurveMid'));
      box.append(slider('ph.curveHi', hi, 128, 255, (q, v) => PH.setCurve(q, [[0, lo], [128, mid], [255, v]]), 'phCurveHi'));
      const lutRow = el('div', 'ed-acts');
      lutRow.append(btn('ed.lutLoad', () => $('#phLut').click(), { id: 'phLutLoad' }));
      if (d.lut) lutRow.append(btn('ed.lutRemove', () => apply(PH.setLut(D(), null))));
      box.append(lutRow);
      if (d.lut) box.append(slider('ed.lutK', d.lut.k, 0, 100, (q, v) => PH.setLut(q, q.lut.id, v)));
      box.append(btn('ed.colorReset', () => apply(PH.resetColor(D())), { id: 'phColorReset' }));
    } else if (tab === 'retouch') {
      const tools = el('div', 'ed-acts');
      tools.append(btn('ph.heal', () => { tool = tool === 'heal' ? 'select' : 'heal'; render(); }, { pressed: tool === 'heal', id: 'phHeal' }));
      if (d.heal.length) tools.append(btn('ph.healClear', () => apply(PH.clearHeal(D()))));
      box.append(tools, el('p', 'dim ph-note', t('ph.healHint')));
      const hr = el('label', 'ed-field ph-slider');
      const r = document.createElement('input'); r.type = 'range'; r.min = 3; r.max = 100; r.value = Math.round(healR * 1000); r.id = 'phHealR';
      const o = el('output', 'ph-val', String(Math.round(healR * 1000)));
      r.addEventListener('input', () => { healR = +r.value / 1000; o.textContent = r.value; });
      hr.append(el('span', '', t('ph.healR')), r, o);
      box.append(hr);
      for (const k of ['sharpen', 'denoise', 'blurBg', 'vignette', 'grain']) box.append(slider(`ph.fx.${k}`, d.fx[k] || 0, 0, 100, (q, v) => PH.setFx(q, k, v), `phFx-${k}`));
      const cut = el('label', 'ed-ai-check');
      const c = document.createElement('input'); c.type = 'checkbox'; c.id = 'phCutout'; c.checked = d.cutout;
      c.addEventListener('change', () => { aiBlocked.clear(); aiNote = ''; apply(PH.setCutout(D(), c.checked)); });
      cut.append(c, el('span', '', t('ph.cutout')));
      box.append(cut);
      if (desk()) {
        const mode = selIn(aiPref.cut, AI.CUT_MODES.map((m) => [m, t(`ph.ai.cut.${m}`)]), (v) => setAiPref({ cut: v }));
        mode.id = 'phCutMode';
        box.append(field('ph.ai.cutMode', mode));
        const m = AI.CUT_MODEL[aiPref.cut];
        box.append(el('p', 'dim ph-note', aiPref.cut === 'simple' ? t('ph.cutoutHint') : t(aiReady(m) ? 'ph.ai.cutReady' : 'ph.ai.cutFirst', { size: mb(aiInfo?.models?.[m]?.size || 0) })));
      } else box.append(el('p', 'dim ph-note', `${t('ph.cutoutHint')} ${t('ph.ai.desktopOnly')}`));
      if (aiNote) box.append(el('p', 'ed-ai-warn', aiNote));
    } else if (tab === 'layers') {
      const add = el('div', 'ed-acts');
      const addL = (kind, props) => { const r = PH.addLayer(D(), kind, props); if (r.id) { sel = r.id; tool = 'select'; apply(r.doc); } };
      add.append(btn('ph.addText', () => addL('text', { text: t('ph.newText') }), { id: 'phAddText' }), btn('ph.addSticker', () => addL('sticker', {}), { id: 'phAddSticker' }), btn('ph.addShape', () => addL('shape', {}), { id: 'phAddShape' }), btn('ph.draw', () => { tool = tool === 'draw' ? 'select' : 'draw'; render(); }, { pressed: tool === 'draw', id: 'phDraw' }));
      box.append(add);
      if (tool === 'draw') {
        const dc = document.createElement('input'); dc.type = 'color'; dc.value = drawColor; dc.id = 'phDrawColor';
        dc.addEventListener('input', () => { drawColor = dc.value; });
        box.append(field('ph.drawColor', dc), el('p', 'dim ph-note', t('ph.drawHint')));
      }
      const list = el('div', 'ph-layers'); list.id = 'phLayers';
      [...d.layers].reverse().forEach((l) => {
        const row = el('div', `ph-layer${l.id === sel ? ' on' : ''}`);
        const name = el('button', 'ph-layer-name', l.kind === 'text' ? l.text.split('\n')[0] || t('ph.kind.text') : t(`ph.kind.${l.kind}`));
        name.type = 'button';
        name.addEventListener('click', () => { sel = l.id; tool = 'select'; render(); });
        const up = el('button', 'icon', '↑'); up.type = 'button'; up.title = t('ph.layerUp'); up.setAttribute('aria-label', t('ph.layerUp'));
        up.addEventListener('click', () => apply(PH.moveLayer(D(), l.id, 1)));
        const dn = el('button', 'icon', '↓'); dn.type = 'button'; dn.title = t('ph.layerDown'); dn.setAttribute('aria-label', t('ph.layerDown'));
        dn.addEventListener('click', () => apply(PH.moveLayer(D(), l.id, -1)));
        const x = el('button', 'icon', '✕'); x.type = 'button'; x.title = t('ph.layerRemove'); x.setAttribute('aria-label', t('ph.layerRemove'));
        x.addEventListener('click', () => apply(PH.removeLayer(D(), l.id)));
        row.append(name, up, dn, x);
        list.append(row);
      });
      if (!d.layers.length) list.append(el('p', 'dim', t('ph.noLayers')));
      box.append(list);
      const l = d.layers.find((x) => x.id === sel);
      if (l) layerFields(box, l);
    } else {
      const fmt = selIn(exp.format, PH.FORMATS.map((f) => [f, f.toUpperCase()]), (v) => setExp({ format: v }));
      fmt.id = 'phFormat';
      box.append(field('ed.fmt', fmt));
      if (exp.format !== 'png') box.append((() => { const row = el('label', 'ed-field ph-slider'); const r = document.createElement('input'); r.type = 'range'; r.min = 10; r.max = 100; r.value = exp.quality; r.id = 'phQuality'; const o = el('output', 'ph-val', String(exp.quality)); r.addEventListener('input', () => { o.textContent = r.value; }); r.addEventListener('change', () => setExp({ quality: +r.value })); row.append(el('span', '', t('ed.quality')), r, o); return row; })());
      const [w0, h0] = PH.outputSize(d);
      const long = selIn(exp.long, PH.LONG.map((v) => { const [w, hh] = PH.exportSize([w0, h0], v); return [v, `${v === 'orig' ? t('ph.long.orig') : v === 'x2' ? t('ph.long.x2') : v} - ${w}×${hh}`]; }), (v) => setExp({ long: v === 'orig' || v === 'x2' ? v : +v }));
      long.id = 'phLong';
      box.append(field('ph.long', long));
      if (exp.long === 'x2' && desk()) {
        const up = el('label', 'ed-ai-check');
        const c = document.createElement('input'); c.type = 'checkbox'; c.id = 'phUpAi'; c.checked = aiPref.up;
        c.addEventListener('change', () => setAiPref({ up: c.checked }));
        up.append(c, el('span', '', t('ph.ai.up')));
        box.append(up, el('p', 'dim ph-note', t(aiReady('esrgan') ? 'ph.ai.upReady' : 'ph.ai.upFirst', { size: mb(aiInfo?.models?.esrgan?.size || 0) })));
        if (aiNote) box.append(el('p', 'ed-ai-warn', aiNote));
      }
      const [w, hh] = PH.exportSize([w0, h0], exp.long);
      box.append(el('p', 'dim', t('ph.exportSum', { w, h: hh, fmt: exp.format.toUpperCase() })));
      if (exp.format === 'jpg' && (d.cutout)) box.append(el('p', 'ed-ai-warn', t('ph.jpgNoAlpha')));
      box.append(el('p', 'dim ph-note', t('ph.batchHint')));
    }
    enhanceAll(box);
    requestAnimationFrame(() => { box.scrollTop = keep; });
  }
  function layerFields(box, l) {
    const set = (patch) => apply(PH.updateLayer(D(), l.id, patch));
    box.append(el('h4', 'ed-sub', t(`ph.kind.${l.kind}`)));
    if (l.kind === 'text') {
      const ta = document.createElement('textarea'); ta.rows = 2; ta.value = l.text; ta.id = 'phText';
      ta.addEventListener('change', () => set({ text: ta.value }));
      box.append(field('ed.text', ta));
      const font = selIn(l.font, Object.keys(FONT_CSS).map((f) => [f, t(`ed.font.${f}`)]), (v) => set({ font: v }));
      box.append(field('ed.font', font));
      const row = el('div', 'ed-acts');
      row.append(btn('ed.bold', () => set({ bold: !l.bold }), { pressed: l.bold }), btn('ed.italic', () => set({ italic: !l.italic }), { pressed: l.italic }), btn('ed.outline', () => set({ outline: l.outline ? null : { color: '#000000', w: 12 } }), { pressed: Boolean(l.outline) }), btn('ed.bg', () => set({ bg: l.bg ? null : { color: '#000000', alpha: 60, pad: 24, radius: 12 } }), { pressed: Boolean(l.bg) }));
      box.append(row);
    }
    if (l.kind === 'sticker') {
      const s = selIn(l.sticker, STK.STICKERS.map((id) => [id, STK.isEmoji(id) ? `${t('ed.stk.emoji')} ${STK.emojiChar(id)}` : t(`ed.stk.${id}`)]), (v) => set({ sticker: v }));
      box.append(field('ph.sticker', s));
    }
    if (l.kind === 'shape') {
      const s = selIn(l.shape, PH.SHAPES.map((id) => [id, t(`ph.shape.${id}`)]), (v) => set({ shape: v }));
      box.append(field('ph.shape', s));
      if (l.shape === 'rect' || l.shape === 'ellipse') {
        const f = el('label', 'ed-ai-check'); const c = document.createElement('input'); c.type = 'checkbox'; c.checked = Boolean(l.fill);
        c.addEventListener('change', () => set({ fill: c.checked ? (l.stroke || '#ffffff') : null }));
        f.append(c, el('span', '', t('ph.fill')));
        box.append(f);
      }
    }
    if (l.kind !== 'draw') {
      const color = document.createElement('input'); color.type = 'color'; color.value = l.kind === 'shape' ? (l.stroke || l.fill || '#ffffff') : l.color; color.id = 'phLayerColor';
      color.addEventListener('change', () => set(l.kind === 'shape' ? { stroke: l.stroke ? color.value : null, fill: l.fill ? color.value : null } : { color: color.value }));
      box.append(field('ed.color', color));
    }
    box.append(slider('ph.opacity', Math.round(l.opacity * 100), 0, 100, (q, v) => PH.updateLayer(q, l.id, { opacity: v / 100 }), 'phOpacity'));
    box.append(slider('ph.rot', l.rot, -180, 180, (q, v) => PH.updateLayer(q, l.id, { rot: v }), 'phRot'));
    box.append(el('p', 'dim ph-note', t('ph.layerHint')));
  }
  function setExp(patch) {
    exp = { ...exp, ...patch };
    try { localStorage.setItem('fb.photoExport', JSON.stringify(exp)); } catch { /* приватный режим */ }
    render();
  }
  root.querySelector('#phTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; if (tab !== 'retouch' && tool === 'heal') tool = 'select'; if (tab !== 'layers' && tool === 'draw') tool = 'select'; render(); });
  $('#phLut').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { const r = PH.addLut(D(), f.name, await f.text()); apply(PH.setLut(r.doc, r.id, 100)); } catch { toast(t('ed.badLut')); }
  });

  // ---------- экспорт и пачка ----------
  async function encode(d, im) {
    const c = renderFull(d, im, await maskReady(d, im));
    const [w, hh] = PH.exportSize([c.width, c.height], exp.long);
    let out = c;
    if (exp.long === 'x2' && desk() && aiPref.up) out = (await aiUpscale2(c)) || c;
    if (w !== out.width || hh !== out.height) { const from = out; out = document.createElement('canvas'); out.width = w; out.height = hh; const og = out.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(from, 0, 0, w, hh); }
    if (exp.format === 'jpg') {
      // JPEG без прозрачности: под прозрачным - белый
      const f = document.createElement('canvas'); f.width = out.width; f.height = out.height;
      const fg = f.getContext('2d'); fg.fillStyle = '#ffffff'; fg.fillRect(0, 0, f.width, f.height); fg.drawImage(out, 0, 0); out = f;
    }
    const blob = await new Promise((r) => out.toBlob(r, MIME[exp.format], exp.quality / 100));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w: out.width, h: out.height };
  }
  async function saveOne(d, im, f) {
    const res = await encode(d, im);
    const job = { name: f.name, src: f.path ? { path: f.path } : {} };
    const out = await app.platform.save(job, res.bytes, exp.format, 'photo');
    if (out.url) { const a = document.createElement('a'); a.href = out.url; a.download = out.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => app.platform.revoke(out), 60000); }
    return { ...out, w: res.w, h: res.h, bytes: res.bytes.length };
  }
  async function doExport() {
    if (!src || busy) return;
    busy = { ctl: new AbortController() };
    render();
    try {
      const r = await saveOne(D(), src, file);
      root.dataset.exported = `${r.name}|${r.w}x${r.h}|${r.bytes}`;
      toast(t('ph.exported', { name: r.name }));
    } catch (e) { toast(errorText(t, e && e.message)); root.dataset.exportError = (e && e.message) || 'error'; } finally { busy = null; render(); }
  }
  async function runBatch(files) {
    if (busy) return;
    busy = { ctl: new AbortController() };
    let ok = 0;
    try {
      for (const [i, f] of files.entries()) {
        if (busy.ctl.signal.aborted) break;
        $('#phExport').textContent = t('ph.batchRun', { i: i + 1, n: files.length });
        try {
          const im = await decode(f);
          await saveOne(PH.recipeFor(D(), { name: f.name, width: im.width, height: im.height }), im, f);
          ok++;
        } catch { toast(`${f.name}: ${t('err.unsupported')}`); }
        await new Promise((r) => setTimeout(r, 0));
      }
      root.dataset.batch = String(ok);
      toast(t('ph.batchDone', { n: ok }));
    } finally { busy = null; render(); }
  }
  $('#phExport').addEventListener('click', doExport);
  $('#phCancel').addEventListener('click', () => busy?.ctl.abort());
  $('#phUndo').addEventListener('click', () => { h = T.undo(h); render(); });
  $('#phRedo').addEventListener('click', () => { h = T.redo(h); render(); });
  $('#phReset').addEventListener('click', () => { if (src) apply(PH.newPhoto({ name: D().name, width: src.width, height: src.height })); });
  // клавиши: Ctrl+Z / Ctrl+Y, Delete - убрать выбранный слой, Esc - снять выбор и инструмент
  document.addEventListener('keydown', (e) => {
    if (root.closest('[hidden]') || root.offsetParent === null) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const ctrl = e.ctrlKey || e.metaKey;
    // пробел - сдвиг, когда мышь над фото или фокус ни на чём; на кнопке без мыши над фото пробел нажимает кнопку
    if (e.code === 'Space' && src && (overCanvas || e.target === document.body || e.target === canvas)) { e.preventDefault(); if (!space) { space = true; canvas.style.cursor = 'grab'; } return; }
    if (ctrl && src && (e.code === 'Digit0' || e.code === 'Numpad0')) { e.preventDefault(); zoomFit(); return; }
    if (ctrl && src && (e.code === 'Digit1' || e.code === 'Numpad1')) { e.preventDefault(); zoomActual(); return; }
    if (ctrl && src && (e.code === 'Equal' || e.code === 'NumpadAdd')) { e.preventDefault(); zoomBy(SPL.ZOOM_STEP); return; }
    if (ctrl && src && (e.code === 'Minus' || e.code === 'NumpadSubtract')) { e.preventDefault(); zoomBy(1 / SPL.ZOOM_STEP); return; }
    if (ctrl && e.code === 'KeyZ' && !e.shiftKey) { e.preventDefault(); h = T.undo(h); render(); } else if (ctrl && (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey))) { e.preventDefault(); h = T.redo(h); render(); } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); apply(PH.removeLayer(D(), sel)); } else if (e.key === 'Escape' && (sel || tool !== 'select')) { sel = null; tool = 'select'; render(); }
  });
  canvas.addEventListener('pointerenter', () => { overCanvas = true; });
  canvas.addEventListener('pointerleave', () => { overCanvas = false; });
  document.addEventListener('keyup', (e) => { if (e.code === 'Space' && space) { space = false; render(); } });
  addEventListener('blur', () => { if (space) { space = false; render(); } });
  $('#phZoomIn').addEventListener('click', () => zoomBy(SPL.ZOOM_STEP));
  $('#phZoomOut').addEventListener('click', () => zoomBy(1 / SPL.ZOOM_STEP));
  $('#phZoomFit').addEventListener('click', zoomFit);
  $('#phZoom1').addEventListener('click', zoomActual);
  addEventListener('resize', () => draw());
  new ResizeObserver(() => draw()).observe($('#phStage'));

  function render() {
    $('#phUndo').disabled = !h.past.length;
    $('#phRedo').disabled = !h.future.length;
    $('#phReset').disabled = !src;
    $('#phCompare').disabled = !src;
    for (const id of ['#phZoomIn', '#phZoomOut', '#phZoomFit', '#phZoom1']) $(id).disabled = !src;
    if (!src) $('#phZoomFit').textContent = '100 %';
    $('#phExport').disabled = !src || Boolean(busy);
    if (!busy) $('#phExport').textContent = `${t('ed.export')} ${exp.format.toUpperCase()}`;
    $('#phCancel').hidden = !busy;
    const [w, hh] = src ? PH.outputSize(D()) : [0, 0];
    $('#phInfo').textContent = src ? `${D().name} · ${w}×${hh}` : '';
    root.dataset.tool = tool;
    canvas.style.cursor = space ? 'grab' : tab === 'crop' ? 'move' : tool === 'heal' || tool === 'draw' ? 'crosshair' : 'default';
    renderPanel();
    draw();
  }
  function relabel() {
    for (const e of root.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
    for (const e of root.querySelectorAll('[data-tt]')) { e.title = t(e.dataset.tt); e.setAttribute('aria-label', e.title); }
    render();
  }

  if (desk()) aiRefresh().then(() => render());

  return {
    show: () => render(), relabel, openFile,
    // для законов
    get doc() { return D(); },
    get history() { return h; },
    get tab() { return tab; },
    setTab: (k) => { tab = k; render(); },
    get selected() { return sel; },
    select: (id) => { sel = id; render(); },
    get view() { return { ...view, cw: canvas.width, ch: canvas.height }; },
    get zoom() { return { z: zoom, pan: [...pan] }; },
    get preview() { return prev && { width: prev.width, height: prev.height }; },
    renderNow: () => drawNow(),
    exportBytes: async () => { const r = await encode(D(), src); return r; },
    get aiPref() { return { ...aiPref }; },
    get aiInfo() { return aiInfo; },
    aiRefresh,
  };
}
