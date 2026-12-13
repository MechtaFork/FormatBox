// Видеоредактор: окно поверх ядра core/timeline.js. Предпросмотр - холст (тот же расчёт кадра, что и в плане
// экспорта), дорожки Видео / Звук / Текст, свойства выбранного, отмена и повтор, проект в файл, экспорт MP4.
import { errorText } from '../core/errors.js';
import * as T from '../core/timeline.js';
import { exportPlan } from '../core/editplan.js';
import { snapPoints, snap, snapSpan } from '../core/snap.js';
import * as K from '../core/tracks.js';
import * as F from '../core/clipfx.js';
import * as KF from '../core/keys.js';
import * as COL from '../core/color.js';
import * as TX from '../core/text.js';
import * as TR from '../core/transitions.js';
import * as FX from '../core/effects.js';
import * as STK from '../core/stickers.js';
import * as SND from '../core/audiofx.js';
import * as CV from '../core/canvas.js';
import * as EO from '../core/exportopts.js';
import * as RC from '../core/recent.js';
import * as SP from '../core/speech.js';
import * as SC from '../core/scenes.js';
import * as RF from '../core/reframe.js';
import { u2Input, u2Mask, U2_SIZE } from '../core/aiphoto.js';
import * as HB from '../core/hbar.js';
import * as SPL from '../core/split.js';
import * as MB from '../core/mediabin.js';
import { thumbTimes, peaks, peakSlice, waveHeight, shuttle, keyAction, removeSelection, toggleSelect } from '../core/strip.js';
import { enhanceAll, enhanceSelect, syncSelect } from './picker.js';

const SNAP_PX = 8;            // магнит: допуск в пикселях шкалы (в секундах - по масштабу)
const THUMB_H = 46;           // высота миниатюры кадра на дорожке видео
const WAVE_RATE = 100;        // пиков волны в секунду исходника

export const FONT_CSS = { sans: 'system-ui, "Segoe UI", sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: 'Consolas, "Courier New", monospace', round: '"Arial Rounded MT Bold", "Trebuchet MS", sans-serif',
  condensed: '"Arial Narrow", "Roboto Condensed", "Segoe UI Semibold", sans-serif', impact: 'Impact, "Arial Black", sans-serif', script: '"Segoe Script", "Brush Script MT", cursive', hand: '"Comic Sans MS", "Segoe Print", cursive' };
const fmtT = (s) => { const m = Math.floor(s / 60); const r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`; };
const r2 = (v) => Math.round(v * 100) / 100;

// Раскладка подписи: шрифт, строки, ширина блока, центр (core/text.js textCenter - его же берёт план ffmpeg)
export function captionLayout(cx, x, W, H) {
  const s = TX.style(x);
  const px = x.size * (H / 720);
  cx.font = `${s.italic ? 'italic ' : ''}${s.bold ? 700 : 400} ${px}px ${FONT_CSS[x.font] || FONT_CSS.sans}`;
  const lines = String(x.text).split('\n');
  const lh = px * 1.2;
  const widths = lines.map((l) => cx.measureText(l).width);
  const { cx: mx, cy: my } = TX.textCenter(x, W, H);
  const pad = s.bg ? s.bg.pad * (H / 720) : 0;
  return { s, px, lines, lh, blockH: lh * lines.length, blockW: Math.max(1, ...widths), mx, my, pad };
}
// Прямоугольник подписи (с подложкой) - для щелчка в просмотре
export function captionBox(cx, x, W, H) {
  cx.save();
  const L = captionLayout(cx, x, W, H);
  cx.restore();
  const m = Math.max(L.pad, L.px * 0.15);
  return { x: L.mx - L.blockW / 2 - m, y: L.my - L.blockH / 2 - m * 0.6, w: L.blockW + 2 * m, h: L.blockH + 1.2 * m };
}

// Подпись в кадре: одна функция для предпросмотра и для PNG экспорта (вид совпадает). Этап 6: жирный, курсив,
// выравнивание, место, обводка, тень, подложка; a - анимация в этот момент (core/text.js animAt), у PNG экспорта - нет
export function drawCaption(cx, x, W, H, a = null) {
  cx.save();
  const { s, px, lines, lh, blockH, blockW, mx, my, pad } = captionLayout(cx, x, W, H);
  const k = H / 720;
  if (a) {
    cx.globalAlpha *= a.alpha;
    cx.translate(a.dx * W, a.dy * H);
    if (a.scale !== 1) { cx.translate(mx, my); cx.scale(a.scale, a.scale); cx.translate(-mx, -my); }
  }
  if (s.bg) {
    const bx = mx - blockW / 2 - pad, by = my - blockH / 2 - pad * 0.6, bw = blockW + 2 * pad, bh = blockH + 1.2 * pad;
    const rr = Math.min(s.bg.radius * k, bw / 2, bh / 2);
    cx.save();
    cx.globalAlpha *= s.bg.alpha / 100;
    cx.fillStyle = s.bg.color;
    cx.beginPath();
    if (cx.roundRect) cx.roundRect(bx, by, bw, bh, rr); else cx.rect(bx, by, bw, bh);
    cx.fill();
    cx.restore();
  }
  cx.textAlign = s.align;
  cx.textBaseline = 'middle';
  cx.lineJoin = 'round';
  const lx = s.align === 'left' ? mx - blockW / 2 : s.align === 'right' ? mx + blockW / 2 : mx;
  const y0 = my - blockH / 2 + lh / 2;
  lines.forEach((l, i) => {
    const y = y0 + i * lh;
    if (s.shadow) {
      cx.save();
      cx.shadowColor = s.shadow.color; cx.shadowBlur = s.shadow.blur * k; cx.shadowOffsetX = s.shadow.dx * k; cx.shadowOffsetY = s.shadow.dy * k;
      cx.fillStyle = x.color;
      cx.fillText(l, lx, y);
      if (s.outline && s.outline.w > 0) { cx.lineWidth = Math.max(1, (px * s.outline.w) / 100); cx.strokeStyle = s.outline.color; cx.strokeText(l, lx, y); }
      cx.restore();
    }
    if (s.outline && s.outline.w > 0) { cx.lineWidth = Math.max(1, (px * s.outline.w) / 100); cx.strokeStyle = s.outline.color; cx.strokeText(l, lx, y); }
    cx.fillStyle = x.color;
    cx.fillText(l, lx, y);
  });
  cx.restore();
}

export function createEditor(root, { app, t, toast }) {
  let h = T.createHistory(T.newProject());
  let time = 0;
  let rate = 0;                 // скорость просмотра: 0 - стоит, 1 - играет, J/K/L - назад и быстрее
  let sels = [];                // выделенное: [{ track: 'video'|'audio'|'text', id }], последнее - в «Свойствах»
  let magnet = true;            // N - прилипание к краям и отметке
  let selTrack = null;          // выбранная дорожка (свойства дорожки, куда класть «поверх»)
  let raf = 0;
  let last = 0;
  let exporting = false;
  // этап 10: настройки экспорта (запоминаются) и отмена идущего
  let exportOpts = (() => { try { return EO.cleanOpts(JSON.parse(localStorage.getItem('fb.exportOpts') || '{}')); } catch { return EO.cleanOpts(); } })();
  let exportCtl = null;
  // этап 12, ИИ офлайн (панель в «Свойствах», см. ниже aiInspector)
  let aiOpen = false;
  let aiInfo = null;            // ПК: { whisper: { version, name } | null, models: [{ name, size }] }
  let aiJob = null;             // { kind: 'subs' | 'cut', ctl, p }
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const aiPref = { model: lsGet('fb.aiModel') || '', lang: SP.LANGS.includes(lsGet('fb.aiLang')) ? lsGet('fb.aiLang') : 'auto', pause: [0.4, 0.6, 1, 1.5].includes(+lsGet('fb.aiPause')) ? +lsGet('fb.aiPause') : SP.PAUSE_MIN, pauses: lsGet('fb.aiPauses') !== '0', fillers: lsGet('fb.aiFillers') === '1' };
  const PAUSES = [0.4, 0.6, 1, 1.5];       // выбор «Паузы длиннее», с
  function aiShown() { return aiOpen && !sels.length && !selTrack; }
  const media = new Map();      // ключ -> { file, url, kind, el, dur }
  let mediaSeq = 0;
  const thumbs = new Map();     // 'src@время' -> dataURL кадра (или '' пока ждёт)
  const grabbers = new Map();   // src -> { el, queue, busy } - свой невидимый <video> на миниатюры
  const waves = new Map();      // src -> { pk, rate } | null (нет звука) | 'wait'
  const playingNow = () => rate !== 0;
  const P = () => h.present;
  const $ = (s) => root.querySelector(s);

  root.innerHTML = `
    <div class="ed-top">
      <aside class="ed-bin surface" id="edBin" aria-labelledby="edBinTitle">
        <div class="ed-bin-head"><h3 id="edBinTitle"><span data-t="ed.bin"></span> <span class="ed-bin-count" id="edBinCount"></span></h3><button type="button" id="edBinImport" class="primary" data-tt="ed.binImportTip">+ <span data-t="ed.binImport"></span></button></div>
        <div class="ed-bin-kinds" role="tablist" id="edBinKinds">${MB.KINDS.map((k) => `<button type="button" role="tab" data-kind="${k}" aria-selected="${k === 'all'}"><span data-t="ed.bin.${k}"></span></button>`).join('')}</div>
        <div class="ed-bin-list" id="edBinList"></div>
        <input type="file" id="edBinFile" accept="video/*,image/*,audio/*" multiple hidden>
      </aside>
      <div class="ed-stage surface">
        <div class="ed-fit"><div class="ed-screen"><canvas id="edCanvas" width="1280" height="720"></canvas>
          <div class="ed-empty" id="edEmpty"><b data-t="ed.empty"></b><span class="dim" data-t="ed.emptyHint"></span><div class="ed-fmts" role="group" data-tt="ed.fmtTitle"><button type="button" class="ed-fmt" data-aspect="16:9" aria-pressed="false"><i style="--ar:16/9"></i><b>16:9</b><small data-t="ed.fmt.wide"></small></button><button type="button" class="ed-fmt" data-aspect="9:16" aria-pressed="false"><i style="--ar:9/16"></i><b>9:16</b><small data-t="ed.fmt.tall"></small></button><button type="button" class="ed-fmt" data-aspect="1:1" aria-pressed="false"><i style="--ar:1/1"></i><b>1:1</b><small data-t="ed.fmt.square"></small></button><button type="button" class="ed-fmt" data-aspect="4:5" aria-pressed="false"><i style="--ar:4/5"></i><b>4:5</b><small data-t="ed.fmt.post"></small></button></div><div class="ed-empty-acts"><button type="button" class="primary" id="edAdd2" data-t="ed.addMedia2"></button><button type="button" id="edOpen2" data-t="ed.openProject"></button></div><span class="dim ed-keys-hint" id="edKeysHint" data-t="ed.keysHint"></span><div class="ed-recent" id="edRecent"></div></div></div></div>
        <div class="ed-transport">
          <button type="button" id="edPlay" class="icon play" aria-label=""><svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor"/></svg></button>
          <span id="edTime" class="ed-time"></span>
          <span id="edRate" class="ed-rate" hidden></span>
          <input type="range" id="edSeek" min="0" max="1000" value="0" step="1">
        </div>
      </div>
      <aside class="ed-insp surface" id="edInsp" aria-live="polite"></aside>
    </div>
    <div class="ed-divider" id="edDivider" role="separator" aria-orientation="horizontal" tabindex="0" data-tt="ed.dividerTip"><i aria-hidden="true"></i></div>
    <div class="ed-bar surface">
      <button type="button" id="edAddMedia" class="primary">+ <span data-t="ed.addMedia"></span></button>
      <button type="button" id="edAddOverlay">+ <span data-t="ed.addOverlay"></span></button>
      <button type="button" id="edAddMusic">+ <span data-t="ed.addMusic"></span></button>
      <button type="button" id="edAddText">+ <span data-t="ed.addText"></span></button>
      <button type="button" id="edAddSticker" aria-haspopup="true" aria-expanded="false">+ <span data-t="ed.addSticker"></span></button>
      <button type="button" id="edAi" class="icon ed-ai-btn" aria-pressed="false" data-tt="ed.aiTip"><svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M6 1.5l1.2 3.3L10.5 6 7.2 7.2 6 10.5 4.8 7.2 1.5 6l3.3-1.2zM12 8.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg></button>
      <span class="sep"></span>
      <button type="button" id="edSplit" class="icon" data-tt="ed.splitTip"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="4" cy="4" r="2"/><circle cx="4" cy="12" r="2"/><path d="M5.6 5.2 14 12M5.6 10.8 14 4"/></svg></button>
      <button type="button" id="edDelete" class="icon" data-tt="ed.deleteTip"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.8 9.5h6.4L12 4M6.8 6.5v5M9.2 6.5v5"/></svg></button>
      <button type="button" id="edUndo" class="icon" data-tt="ed.undo">↶</button>
      <button type="button" id="edRedo" class="icon" data-tt="ed.redo">↷</button>
      <button type="button" id="edMagnet" class="icon" data-tt="ed.magnet" aria-pressed="true"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3.5 2.5v5a4.5 4.5 0 0 0 9 0v-5"/><path d="M2 3h3M11 3h3" stroke-width="2.6"/></svg></button>
      <span class="sep"></span>
      <span class="ed-aspect"><span class="dim" data-t="ed.aspect"></span><select id="edAspect" data-tt="ed.aspect"><option value="16:9">16:9</option><option value="9:16">9:16</option><option value="1:1">1:1</option><option value="4:5">4:5</option><option value="21:9">21:9</option><option value="custom" data-t="ed.aspectCustom"></option></select></span>
      <span class="ed-zoom"><button type="button" id="edZoomOut" class="icon" data-tt="ed.zoomOut">−</button><button type="button" id="edZoomIn" class="icon" data-tt="ed.zoomIn">+</button></span>
      <span class="ed-proj">
        <button type="button" id="edOpen" class="icon" data-tt="ed.openTip"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M1.8 4.2V12.6h11.4l1.4-5.4H4.2L2.8 12.6M1.8 4.2h4l1.4 1.4h5.4v1.6"/></svg></button>
        <button type="button" id="edSave" class="icon" data-tt="ed.saveTip"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2.5 2.5h8.6l2.4 2.4v8.6h-11z"/><path d="M5 2.5v3.4h5.4V2.5M4.8 13.5V9.2h6.4v4.3"/></svg></button>
        <button type="button" id="edExportOpts" class="icon" data-tt="ed.exportOpts" aria-haspopup="true" aria-expanded="false"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 4h7M12 4h2M2 12h2M7 12h7"/><circle cx="10.5" cy="4" r="1.6"/><circle cx="5.5" cy="12" r="1.6"/></svg></button>
        <button type="button" id="edExportCancel" class="icon" data-tt="ed.exportCancel" hidden>✕</button>
        <button type="button" id="edExport" class="primary"></button>
      </span>
    </div>
    <div class="ed-timeline surface ed-tl" id="edTimeline">
      <div class="ed-vscroll" id="edVscroll">
      <div class="ed-labels" id="edLabels"></div>
      <div class="ed-scroll"><div class="ed-inner" id="edInner">
        <div class="ed-ruler" id="edRuler"></div>
        <div id="edLanes" class="ed-lanes"></div>
        <div class="ed-playhead" id="edHead"></div>
        <div class="ed-snapline" id="edSnap" hidden></div>
      </div></div>
      </div>
      <div class="ed-hbar" id="edHbar" data-tt="ed.hbarTip"><div class="ed-hthumb" id="edHthumb"><i class="ed-hh l" data-side="l"></i><span class="ed-hgrip" aria-hidden="true"></span><i class="ed-hh r" data-side="r"></i></div></div>
    </div>
    <input type="file" id="edFile" accept="video/*,image/*" multiple hidden>
    <input type="file" id="edMusic" accept="audio/*" multiple hidden>
    <input type="file" id="edOverlayFile" accept="video/*,image/*" multiple hidden>
    <input type="file" id="edBgFile" accept="image/*" hidden>
    <input type="file" id="edRelinkFile" multiple hidden>
    <div class="ed-exportbox" id="edExportBox" role="dialog" hidden></div>
    <div class="ed-stickers" id="edStickers" role="dialog" hidden></div>
    <input type="file" id="edProj" accept=".fbproj,.json,application/json" hidden>
    <input type="file" id="edLutFile" accept=".cube" hidden>
    <input type="file" id="edSrtFile" accept=".srt,text/plain" hidden>`;

  const canvas = $('#edCanvas');
  const cx = canvas.getContext('2d');

  // ---------- правки через историю ----------
  function apply(next) {
    h = T.commit(h, next);
    pruneSel();
    time = Math.min(time, T.duration(P()));
    render();
  }
  const exists = (s) => P()[s.track].some((x) => x.id === s.id);
  const pruneSel = () => { sels = sels.filter(exists); if (selTrack && !K.trackOf(P(), selTrack)) selTrack = null; };
  const isSel = (track, id) => sels.some((s) => s.track === track && s.id === id);
  // в «Свойствах» - последнее выделенное (одно)
  const primary = () => sels[sels.length - 1] || null;
  const findSel = () => { const s = primary(); return s && P()[s.track].find((x) => x.id === s.id); };
  // этап 4: время отметки от начала предмета (ключевые кадры считаются от него)
  function localNow(items, c, p = P()) {
    if (items === 'video') { const l = T.layout(p).find((x) => x.id === c.id); return l ? time - l.start : 0; }
    return time - c.start;
  }

  // ---------- файлы ----------
  function kindOfFile(f) {
    const n = f.name.toLowerCase();
    if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/.test(n)) return 'image';
    if (f.type.startsWith('audio/') || /\.(mp3|wav|ogg|opus|m4a|flac|aac|aiff?)$/.test(n)) return 'audio';
    return 'video';
  }

  function loadMedia(file, kind) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const key = `m${++mediaSeq}`;
      if (kind === 'image') {
        const img = new Image();
        img.onload = () => { media.set(key, { file, url, kind, el: img, dur: T.IMAGE_MAX }); resolve(key); };
        img.onerror = () => reject(new Error('unsupported'));
        img.src = url;
        return;
      }
      const el = document.createElement(kind === 'audio' ? 'audio' : 'video');
      el.preload = 'auto'; el.muted = false; el.playsInline = true; el.src = url;
      el.onloadedmetadata = () => {
        media.set(key, { file, url, kind, el, dur: Number.isFinite(el.duration) ? el.duration : 1 });
        el.onseeked = () => { if (!(rate > 0)) draw(); };
        resolve(key);
      };
      el.onerror = () => reject(new Error('unsupported'));
    });
  }

  // ---------- миниатюры кадров ----------
  // Свой невидимый <video> на каждый файл: просмотр не дёргается, кадры берутся по очереди (seek -> холст -> JPEG).
  function grabber(src) {
    let g = grabbers.get(src);
    if (g) return g;
    const m = media.get(src);
    const el = document.createElement('video');
    el.muted = true; el.preload = 'auto'; el.playsInline = true; el.src = m.url;
    g = { el, queue: [], busy: false, ready: new Promise((r) => { el.onloadeddata = r; el.onerror = r; }) };
    grabbers.set(src, g);
    return g;
  }
  const seekTo = (el, tt) => new Promise((r) => {
    let to = 0;
    const done = () => { clearTimeout(to); el.removeEventListener('seeked', done); r(); };
    to = setTimeout(done, 3000);
    el.addEventListener('seeked', done);
    try { el.currentTime = tt; } catch { done(); }
  });
  async function pump(src) {
    const g = grabber(src);
    if (g.busy) return;
    g.busy = true;
    await g.ready;
    const c = document.createElement('canvas');
    while (g.queue.length) {
      const tt = g.queue.shift();
      const key = `${src}@${tt}`;
      await seekTo(g.el, tt);
      const vw = g.el.videoWidth || 16, vh = g.el.videoHeight || 9;
      c.height = THUMB_H * 2; c.width = Math.round((c.height * vw) / vh);
      try { c.getContext('2d').drawImage(g.el, 0, 0, c.width, c.height); thumbs.set(key, c.toDataURL('image/jpeg', 0.7)); } catch { thumbs.set(key, ''); }
      for (const img of root.querySelectorAll(`img[data-k="${key}"]`)) { if (thumbs.get(key)) { img.src = thumbs.get(key); img.dataset.ok = '1'; } }
    }
    g.busy = false;
  }
  function thumbUrl(src, tt) {
    const key = `${src}@${tt}`;
    if (thumbs.has(key)) return thumbs.get(key) || null;
    thumbs.set(key, '');
    grabber(src).queue.push(tt);
    pump(src);
    return null;
  }

  // ---------- волна звука ----------
  // Разбор в 8 кГц (волне больше не нужно), пики WAVE_RATE в секунду; нет звука или не разобрался - null.
  async function loadWave(src) {
    if (waves.has(src)) return;
    waves.set(src, 'wait');
    const m = media.get(src);
    try {
      const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const buf = await new Ctx(1, 1, 8000).decodeAudioData(await m.file.arrayBuffer());
      const chs = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
      waves.set(src, { pk: peaks(chs, Math.max(1, Math.ceil(buf.duration * WAVE_RATE))), rate: WAVE_RATE });
    } catch { waves.set(src, null); }
    renderTimeline();
  }

  // Волна куска [from, to) исходника на всю ширину холста; громкость клипа видна высотой (как в CapCut)
  function drawWave(cv, src, from, to, gain) {
    const w = waves.get(src);
    const W = Math.max(1, Math.round(Math.min(cv.clientWidth, 8000))), H = Math.max(1, Math.round(cv.clientHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    if (!w || w === 'wait') { cv.dataset.peak = '0'; return; }
    const cols = Math.max(1, Math.floor(W / 2));
    const sl = peakSlice(w.pk, w.rate, from, to, cols);
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = 'rgba(255, 255, 255, 0.82)';
    let top = 0;
    for (let i = 0; i < cols; i++) {
      const v = waveHeight(sl[i] * gain);
      top = Math.max(top, v);
      const bh = Math.max(1, v * (H - 2));
      g.fillRect(i * 2, (H - bh) / 2, 1.4, bh);
    }
    cv.dataset.peak = top.toFixed(3);
  }

  async function addFiles(list, { overlay = false } = {}) {
    let p = P();
    for (const item of list) {
      let file = item instanceof File ? item : item.file || item.src?.file;
      // ПК: у файла есть путь (результат кладётся рядом с первым клипом); файл из окна выбора - только путь, читаем его
      let srcPath = item.path || item.src?.path || null;
      if (!srcPath && file && app.platform.desktop && window.formatbox?.pathFor) { try { srcPath = window.formatbox.pathFor(file) || null; } catch { srcPath = null; } }
      if (!file && srcPath) {
        try { file = new File([await app.platform.read({ src: { path: srcPath } })], item.name); } catch { file = null; }
      }
      if (!file) continue;
      const kind = kindOfFile(file);
      const missing = T.missingSources(p).includes(file.name);
      try {
        const key = await loadMedia(file, kind);
        media.get(key).path = srcPath;
        maybeProxy(key);
        binAdd(key);
        if (missing) { p = T.attachSource(p, file.name, key); continue; }
        if (kind === 'audio') p = T.addAudio(p, { src: key, name: file.name, dur: media.get(key).dur, start: 0 });
        else if (overlay) p = K.addOverlay(p, { src: key, name: file.name, kind, dur: media.get(key).dur }, { track: overlayTarget(p), start: time });
        else p = T.addClip(p, { src: key, name: file.name, kind, dur: media.get(key).dur });
      } catch { toast(`${file.name}: ${t('err.unsupported')}`); }
    }
    apply(p);
  }

  // ---------- «Медиа»: все открытые файлы плитками (core/mediabin.js) ----------
  const MB_MIME = 'application/x-formatbox-media';
  const bin = [];               // ключи медиа в порядке импорта
  let binKind = 'all', binSig = '';
  const binAdd = (key) => { if (!bin.includes(key)) bin.push(key); };
  const binMeta = () => bin.filter((k) => media.has(k)).map((k) => { const m = media.get(k); return { key: k, name: m.file?.name || k, kind: m.kind, dur: m.dur }; });
  // Импорт кладёт файлы только в «Медиа» (как монтажные программы); на дорожку - «+», двойной щелчок или перетаскивание
  async function importToBin(list) {
    for (const item of list) {
      let file = item instanceof File ? item : item.file || item.src?.file;
      let srcPath = item.path || item.src?.path || null;
      if (!srcPath && file && app.platform.desktop && window.formatbox?.pathFor) { try { srcPath = window.formatbox.pathFor(file) || null; } catch { srcPath = null; } }
      if (!file && srcPath) { try { file = new File([await app.platform.read({ src: { path: srcPath } })], item.name); } catch { file = null; } }
      if (!file) continue;
      try {
        const key = await loadMedia(file, kindOfFile(file));
        media.get(key).path = srcPath;
        maybeProxy(key);
        binAdd(key);
      } catch { toast(`${file.name}: ${t('err.unsupported')}`); }
    }
    renderBin(true);
  }
  // Файл из «Медиа» на дорожку: laneKind/x/tid - куда бросили (нет - щелчок «+»: видео и фото в конец главной, звук - в отметку)
  function addFromBin(key, laneKind = null, x = 0, tid = undefined) {
    const m = media.get(key);
    if (!m) return;
    const d = MB.dropTarget(laneKind, x, pxPerSec(), m.kind), name = m.file?.name || key;
    const p = P();
    if (d.action === 'audio') apply(T.addAudio(p, { src: key, name, dur: m.dur, start: laneKind ? d.start : time, track: laneKind === 'audio' ? tid : undefined }));
    else if (d.action === 'overlay') apply(K.addOverlay(p, { src: key, name, kind: m.kind, dur: m.dur }, { track: tid, start: d.start }));
    else apply(T.addClip(p, { src: key, name, kind: m.kind, dur: m.dur }));
  }
  function renderBin(force = false) {
    const list = $('#edBinList');
    if (!list) return;
    const meta = binMeta(), items = MB.binItems(P(), meta, { kind: binKind }), counts = MB.kindCounts(meta);
    for (const b of root.querySelectorAll('#edBinKinds [data-kind]')) {
      b.setAttribute('aria-selected', String(b.dataset.kind === binKind));
      b.title = counts[b.dataset.kind] ? `${t(`ed.bin.${b.dataset.kind}`)}: ${counts[b.dataset.kind]}` : t(`ed.bin.${b.dataset.kind}`);
    }
    $('#edBinCount').textContent = counts.all ? String(counts.all) : '';
    const sig = `${binKind}|${items.map((i) => `${i.key}:${i.uses}`).join(',')}`;
    if (!force && sig === binSig) return;
    binSig = sig;
    list.innerHTML = '';
    if (!items.length) {
      const e = document.createElement('div'); e.className = 'ed-bin-empty'; e.textContent = t(meta.length ? 'ed.binNone' : 'ed.binEmpty');
      list.append(e);
      return;
    }
    for (const it of items) {
      const m = media.get(it.key);
      const el = document.createElement('div');
      el.className = `ed-bin-item ${it.kind}`; el.draggable = true; el.tabIndex = 0; el.dataset.key = it.key;
      el.setAttribute('role', 'button'); el.title = it.name; el.setAttribute('aria-label', `${it.name}. ${t('ed.binAdd')}`);
      const th = document.createElement('span'); th.className = 'ed-bin-th';
      if (it.kind === 'image') { const im = document.createElement('img'); im.src = m.url; im.alt = ''; th.append(im); }
      else if (it.kind === 'video') {
        const v = document.createElement('video'); v.muted = true; v.preload = 'metadata'; v.playsInline = true; v.src = m.url;
        v.addEventListener('loadedmetadata', () => { try { v.currentTime = Math.min(1, (v.duration || 0) / 3); } catch { /* */ } }, { once: true });
        th.append(v);
      } else th.innerHTML = '<svg width="34" height="22" viewBox="0 0 34 22" aria-hidden="true"><path d="M1 11h2M5 7v8M9 3v16M13 6v10M17 1v20M21 5v12M25 8v6M29 4v14M33 10v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      if (it.kind !== 'image') { const d = document.createElement('span'); d.className = 'ed-bin-dur'; d.textContent = MB.fmtDur(it.dur); th.append(d); }
      if (it.uses) { const u = document.createElement('span'); u.className = 'ed-bin-used'; u.textContent = '✓'; u.title = t('ed.binUsed', { n: it.uses }); th.append(u); }
      const add = document.createElement('button'); add.type = 'button'; add.className = 'ed-bin-add icon'; add.textContent = '+'; add.title = t('ed.binAdd'); add.setAttribute('aria-label', add.title); add.tabIndex = -1;
      add.addEventListener('click', (e) => { e.stopPropagation(); addFromBin(it.key); });
      th.append(add);
      const nm = document.createElement('span'); nm.className = 'ed-bin-name'; nm.textContent = it.name;
      el.append(th, nm);
      el.addEventListener('dblclick', () => addFromBin(it.key));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); addFromBin(it.key); } });
      el.addEventListener('dragstart', (e) => { e.dataTransfer.setData(MB_MIME, it.key); e.dataTransfer.effectAllowed = 'copy'; });
      list.append(el);
    }
  }

  // Имя на дорожке и в свойствах: у стикера - его название (у смайла - сам смайл), не имя файла
  function shownName(name) {
    const s = STK.parseSticker(name);
    if (!s) return name;
    return STK.isEmoji(s.id) ? `${t('ed.stk.emoji')} ${STK.emojiChar(s.id)}` : t(`ed.stk.${s.id}`);
  }
  // Стикер: картинка size x size; фигура - контур из core/stickers.js цветом с тёмной обводкой, смайл - символ шрифта
  function stickerCanvas(id, color, size) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    if (STK.isEmoji(id)) {
      g.font = `${Math.round(size * 0.78)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(STK.emojiChar(id), size / 2, size * 0.54);
      return c;
    }
    const pts = STK.shapePoints(id);
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x * size, y * size) : g.moveTo(x * size, y * size)));
    g.closePath();
    g.fillStyle = color; g.fill();
    g.lineJoin = 'round'; g.lineWidth = Math.max(1, size * 0.02); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.stroke();
    return c;
  }
  const stickerFile = (id, color) => new Promise((resolve) => stickerCanvas(id, color, 512).toBlob((b) => resolve(new File([b], STK.stickerName(id, color), { type: 'image/png' })), 'image/png'));
  async function addSticker(id, color) {
    const file = await stickerFile(id, color);
    const key = await loadMedia(file, 'image');
    const p = P();
    apply(K.addOverlay(p, { src: key, name: file.name, kind: 'image', dur: media.get(key).dur }, { track: overlayTarget(p), start: time }));
    const o = P().overlay[P().overlay.length - 1];
    sels = [{ track: 'overlay', id: o.id }];
    render();
  }
  async function recolorSticker(it, color) {
    const s = STK.parseSticker(it.name);
    if (!s || !s.color || s.color === color) return;
    const file = await stickerFile(s.id, color);
    const key = await loadMedia(file, 'image');
    const p = P();
    apply({ ...p, overlay: p.overlay.map((o) => (o.id === it.id ? { ...o, src: key, name: file.name } : o)) });
  }
  // Открытый проект: стикеры без файла рисуются заново по имени
  async function restoreStickers(p) {
    let q = p;
    for (const name of T.missingSources(p)) {
      const s = STK.parseSticker(name);
      if (!s) continue;
      const key = await loadMedia(await stickerFile(s.id, s.color || STK.DEFAULT_COLOR), 'image');
      q = T.attachSource(q, name, key);
    }
    return q;
  }

  // Этап 11б. ПК: видео больше 1080p в просмотре заменяется прокси-копией 540p (плавно); экспорт - из исходника
  const PROXY_PIXELS = 1920 * 1080;
  async function maybeProxy(key) {
    const m = media.get(key);
    if (!m || m.kind !== 'video' || !m.path || !app.platform.proxy || !(m.el.videoWidth * m.el.videoHeight > PROXY_PIXELS)) return;
    m.proxy = 'wait';
    root.dataset.proxyWait = String((+root.dataset.proxyWait || 0) + 1);
    try {
      const r = await app.platform.proxy(m.path, {});
      const url = URL.createObjectURL(new Blob([r.bytes], { type: 'video/mp4' }));
      const t0 = m.el.currentTime;
      m.el.src = url;
      m.el.addEventListener('loadedmetadata', () => { try { m.el.currentTime = t0; } catch { /* ещё не готов */ } draw(); }, { once: true });
      m.proxy = r.path;
      root.dataset.proxies = String((+root.dataset.proxies || 0) + 1);
    } catch { m.proxy = null; }
  }

  // Куда класть «поверх»: выбранная дорожка поверх, если не заперта, иначе первая незапертая (нет - новая)
  function overlayTarget(p) {
    const t = selTrack && K.trackOf(p, selTrack);
    if (t && t.kind === 'overlay' && !t.locked) return t.id;
    return K.tracksOf(p, 'overlay').find((x) => !x.locked)?.id;
  }

  // Звук для дорожки звука - свой <audio> на файл (отделённый звук видео не дёргает картинку того же файла)
  const audioEls = new Map();
  function audioEl(src) {
    let el = audioEls.get(src);
    if (!el) { el = new Audio(media.get(src).url); el.preload = 'auto'; audioEls.set(src, el); }
    return el;
  }

  // ---------- кадр ----------
  function size() {
    const [w, hh] = CV.frameSize(P());
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
    root.querySelector('.ed-screen').style.aspectRatio = `${w} / ${hh}`;
    root.querySelector('.ed-screen').style.setProperty('--ar', String(w / hh));
    return [w, hh];
  }

  // Клип в кадре со свойствами этапа 3: кадрирование, поворот, отражение, место, размер, прозрачность (тот же
  // прямоугольник frameRect, что и в экспорте); у «поверх» ещё хромакей и режим наложения
  const COMPOSITE = { normal: 'source-over', multiply: 'multiply', screen: 'screen', overlay: 'overlay', darken: 'darken', lighten: 'lighten', add: 'lighter' };
  const keyCanvas = document.createElement('canvas');
  function drawClip(c, srcT, { alpha = 1, dx = 0, over = false, target = cx, noFx = false } = {}) {
    const m = media.get(c.src);
    // этап 7б: клип главной дорожки с эффектами - сначала весь его кадр (на чёрном, как в экспорте), потом эффекты
    if (!over && !noFx && m && FX.hasEffects(c)) {
      const [W, H] = [canvas.width, canvas.height];
      const g = fxLayer(W, H);
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      const r = drawClip(c, srcT, { target: g, noFx: true });
      applyEffects(g, W, H, c, KF.localOf(c, srcT) ?? 0);
      target.save(); target.globalAlpha = alpha; target.drawImage(fxCanvas, dx, 0); target.restore();
      return r;
    }
    const [W, H] = [canvas.width, canvas.height];
    const f = F.fx(c);
    const el = m?.el;
    if (m && m.kind === 'video' && !(rate > 0) && Math.abs(el.currentTime - srcT) > 0.04) { try { el.currentTime = srcT; } catch { /* ещё не готов */ } }
    const iw = (el && (el.videoWidth || el.naturalWidth)) || 16, ih = (el && (el.videoHeight || el.naturalHeight)) || 9;
    let cw = iw * (1 - f.crop.l - f.crop.r), ch = ih * (1 - f.crop.t - f.crop.b);
    if (f.rot % 180) [cw, ch] = [ch, cw];
    const r = over ? K.overlayRect(c, cw, ch, W, H) : F.frameRect(c, iw, ih, W, H);
    // этап 5: клип с цветом рисуется в свой слой, его точки идут через ту же математику, что и экспорт
    // (core/color.js), потом слой ложится в кадр с прозрачностью и наложением
    const colored = Boolean(m) && !COL.isPlainColor(P(), c);
    const g = colored ? layer(W, H) : target;
    const a0 = alpha * (over ? c.opacity : f.opacity);
    const op = over ? (COMPOSITE[f.blend] || 'source-over') : 'source-over';
    g.save();
    if (!colored) { g.globalAlpha = a0; g.globalCompositeOperation = op; }
    if (!m) { g.fillStyle = '#333'; g.fillRect(dx + r.x, r.y, r.w, r.h); g.restore(); return r; }
    // источник: кадрированный кусок; хромакей - через свой холст
    const sx = iw * f.crop.l, sy = ih * f.crop.t, sw = iw * (1 - f.crop.l - f.crop.r), sh = ih * (1 - f.crop.t - f.crop.b);
    let img = el, ix = sx, iy = sy;
    if (over && f.key) {
      keyCanvas.width = Math.max(1, Math.round(sw)); keyCanvas.height = Math.max(1, Math.round(sh));
      const g = keyCanvas.getContext('2d', { willReadFrequently: true });
      try {
        g.drawImage(el, sx, sy, sw, sh, 0, 0, keyCanvas.width, keyCanvas.height);
        const d = g.getImageData(0, 0, keyCanvas.width, keyCanvas.height);
        const kr = parseInt(f.key.color.slice(1, 3), 16), kg = parseInt(f.key.color.slice(3, 5), 16), kb = parseInt(f.key.color.slice(5, 7), 16);
        const lo = f.key.sim * 441, hi = lo + Math.max(1, f.key.soft * 441);
        for (let i = 0; i < d.data.length; i += 4) {
          const dist = Math.hypot(d.data[i] - kr, d.data[i + 1] - kg, d.data[i + 2] - kb);
          if (dist < hi) d.data[i + 3] = dist <= lo ? 0 : Math.round((d.data[i + 3] * (dist - lo)) / (hi - lo));
        }
        g.putImageData(d, 0, 0);
        img = keyCanvas; ix = 0; iy = 0;
      } catch { /* кадр ещё не готов */ }
    }
    const iw2 = img === keyCanvas ? keyCanvas.width : sw, ih2 = img === keyCanvas ? keyCanvas.height : sh;
    if (!over) drawBackground(target, c, el, sx, sy, sw, sh, W, H, alpha);
    g.translate(dx + r.x + r.w / 2, r.y + r.h / 2);
    g.rotate(((f.rot + f.angle) * Math.PI) / 180);
    g.scale(f.flipH ? -1 : 1, f.flipV ? -1 : 1);
    const [dw, dh] = f.rot % 180 ? [r.h, r.w] : [r.w, r.h];
    try { g.drawImage(img, ix, iy, iw2, ih2, -dw / 2, -dh / 2, dw, dh); } catch { /* кадр ещё не декодирован */ }
    g.restore();
    if (colored) {
      const a = (f.angle * Math.PI) / 180, hw = Math.abs((r.w / 2) * Math.cos(a)) + Math.abs((r.h / 2) * Math.sin(a)), hh = Math.abs((r.w / 2) * Math.sin(a)) + Math.abs((r.h / 2) * Math.cos(a));
      const ccx = dx + r.x + r.w / 2, ccy = r.y + r.h / 2;
      const x0 = Math.max(0, Math.floor(ccx - hw)), y0 = Math.max(0, Math.floor(ccy - hh)), x1 = Math.min(W, Math.ceil(ccx + hw)), y1 = Math.min(H, Math.ceil(ccy + hh));
      if (x1 > x0 && y1 > y0) {
        try { const d = g.getImageData(x0, y0, x1 - x0, y1 - y0); COL.applyPixels(d.data, P(), c); g.putImageData(d, x0, y0); } catch { /* холст недоступен */ }
      }
      target.save();
      target.globalAlpha = a0; target.globalCompositeOperation = op;
      target.drawImage(layerCanvas, 0, 0);
      target.restore();
    }
    return r;
  }
  // Эффекты в просмотре - те же числа, что в плане ffmpeg (core/effects.js), в том же порядке
  const fxCanvas = document.createElement('canvas'), fxTmp = document.createElement('canvas');
  function fxLayer(W, H) {
    for (const c of [fxCanvas, fxTmp]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = fxCanvas.getContext('2d', { willReadFrequently: true });
    g.setTransform(1, 0, 0, 1, 0, 0);
    return g;
  }
  function applyEffects(g, W, H, c, t) {
    const e = FX.effectsOf(c);
    const tg = fxTmp.getContext('2d', { willReadFrequently: true });
    const copy = () => { tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'copy'; tg.filter = 'none'; tg.drawImage(fxCanvas, 0, 0); tg.globalCompositeOperation = 'source-over'; };
    const pixels = (fn) => { try { const d = g.getImageData(0, 0, W, H); fn(d.data); g.putImageData(d, 0, 0); } catch { /* холст недоступен */ } };
    for (const id of FX.EFFECTS) {
      const k = e[id];
      if (!k) continue;
      if (id === 'blur' || id === 'glow') {
        copy();
        g.save();
        g.filter = `blur(${FX.blurSigma(id === 'blur' ? k : FX.glowK(k), H)}px)`;
        if (id === 'blur') g.globalCompositeOperation = 'copy';
        else { g.globalCompositeOperation = 'screen'; g.globalAlpha = k / 100; }
        g.drawImage(fxTmp, 0, 0);
        g.restore();
      } else if (id === 'grain') pixels((d) => FX.addNoise(d, FX.grainAmp(k)));
      else if (id === 'vignette') {
        const R = Math.hypot(W / 2, H / 2);
        const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, R);
        for (let s = 0; s <= 24; s++) { const v = Math.round(255 * FX.vignetteFactor(k, s / 24)); gr.addColorStop(s / 24, `rgb(${v},${v},${v})`); }
        g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
      } else if (id === 'pixelate') {
        const n = FX.pixelCell(k, H), sw = Math.max(2, Math.round(W / n)), sh = Math.max(2, Math.round(H / n));
        copy();
        g.save(); g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'copy';
        tg.imageSmoothingEnabled = false;
        tg.globalCompositeOperation = 'copy'; tg.drawImage(fxCanvas, 0, 0, W, H, 0, 0, sw, sh); tg.globalCompositeOperation = 'source-over';
        g.drawImage(fxTmp, 0, 0, sw, sh, 0, 0, W, H);
        g.restore(); tg.imageSmoothingEnabled = true;
      } else if (id === 'vhs') pixels((d) => { FX.shiftRB(d, W, H, FX.vhsShift(k, H)); FX.addNoise(d, FX.vhsNoise(k)); FX.saturate(d, FX.vhsSat(k)); });
      else if (id === 'shake') {
        const s = FX.shakeAt(k, t);
        copy();
        g.save(); g.globalCompositeOperation = 'copy';
        g.drawImage(fxTmp, W / 2 - (W * s.z) / 2 + s.dx * W, H / 2 - (H * s.z) / 2 + s.dy * H, W * s.z, H * s.z);
        g.restore();
      }
    }
  }
  const layerCanvas = document.createElement('canvas');
  let layerCtx = null;
  function layer(W, H) {
    if (layerCanvas.width !== W || layerCanvas.height !== H) { layerCanvas.width = W; layerCanvas.height = H; layerCtx = null; }
    layerCtx = layerCtx || layerCanvas.getContext('2d', { willReadFrequently: true });
    layerCtx.clearRect(0, 0, W, H);
    return layerCtx;
  }
  const drawMedia = (clip, srcT, alpha = 1, dx = 0) => drawClip(clip, srcT, { alpha, dx });
  // Этап 7: кадр перехода - оба клипа в свои холсты (вполовину меньше - быстрее), точки смешиваются по формулам
  // xfade (core/transitions.js), итог растягивается в кадр. progress: 1 - только первый, 0 - только второй
  const tcan = [0, 1, 2].map(() => document.createElement('canvas'));
  function transitionFrame(a, aT, b, bT, type, progress) {
    const [W, H] = [canvas.width, canvas.height];
    const w = Math.max(2, Math.round(W / 2)), h = Math.max(2, Math.round(H / 2));
    const ctx = tcan.map((c) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c.getContext('2d', { willReadFrequently: true }); });
    for (const [k, clip, t] of [[0, a, aT], [1, b, bT]]) {
      ctx[k].setTransform(1, 0, 0, 1, 0, 0);
      ctx[k].fillStyle = '#000'; ctx[k].fillRect(0, 0, w, h);
      ctx[k].setTransform(w / W, 0, 0, h / H, 0, 0);
      drawClip(clip, t, { target: ctx[k] });
      ctx[k].setTransform(1, 0, 0, 1, 0, 0);
    }
    const out = ctx[2].createImageData(w, h);
    TR.composite(type, ctx[0].getImageData(0, 0, w, h).data, ctx[1].getImageData(0, 0, w, h).data, out.data, w, h, progress);
    ctx[2].putImageData(out, 0, 0);
    cx.drawImage(tcan[2], 0, 0, W, H);
  }

  // Поверх: вписать в кадр, scale, центр в (x, y), прозрачность - тот же прямоугольник, что и в экспорте
  function drawOverlay(o, srcT) {
    const r = drawClip(o, srcT, { over: true });
    if (isSel('overlay', o.id)) outline(r, F.fx(o).angle);
  }
  // рамка выбранного - повёрнута на наклон предмета
  function outline(r, angle) {
    cx.save();
    cx.translate(r.x + r.w / 2, r.y + r.h / 2);
    cx.rotate((angle * Math.PI) / 180);
    cx.strokeStyle = '#ffd60a'; cx.lineWidth = Math.max(2, canvas.width / 400);
    cx.strokeRect(-r.w / 2, -r.h / 2, r.w, r.h);
    cx.restore();
  }

  function draw() {
    const [W, H] = size();
    cx.fillStyle = '#000';
    cx.fillRect(0, 0, W, H);
    const p = P();
    const f = K.trackOf(p, K.MAIN).hidden ? null : T.frameAt(p, Math.min(time, T.videoDuration(p)));
    if (f) {
      // ключевые кадры: место, размер, наклон, непрозрачность - в этот момент
      const a = KF.atTime('video', f.a, localNow('video', f.a, p));
      const b = f.b && KF.atTime('video', f.b, localNow('video', f.b, p));
      if (b && f.type !== 'fade') transitionFrame(a, f.aT, b, f.bT, f.type, 1 - f.mix);
      else { drawMedia(a, f.aT); if (b) drawMedia(b, f.bT, f.mix); }
      // выбранный главный клип в кадре - рамка (его можно тянуть мышью прямо в просмотре)
      if (isSel('video', f.a.id) && !F.isPlainFx(a)) {
        const m = media.get(a.src); const el = m?.el;
        outline(F.frameRect(a, (el && (el.videoWidth || el.naturalWidth)) || 16, (el && (el.videoHeight || el.naturalHeight)) || 9, W, H), F.fx(a).angle);
      }
    }
    for (const { o, srcT } of K.overlaysAt(p, time)) drawOverlay(KF.atTime('overlay', o, time - o.start), srcT);
    for (const x of T.textsAt(p, time)) {
      drawCaption(cx, x, W, H, TX.animAt(x, time));
      if (isSel('text', x.id)) outline(captionBox(cx, x, W, H), 0);
    }
    $('#edEmpty').hidden = p.video.length + p.overlay.length + p.audio.length + p.text.length > 0;
    if (!$('#edEmpty').hidden) { renderRecent(); for (const f of root.querySelectorAll('.ed-fmt')) f.setAttribute('aria-pressed', String(f.dataset.aspect === p.aspect)); }
    scheduleAutosave();
    const d = T.duration(p);
    $('#edTime').textContent = `${fmtT(time)} / ${fmtT(d)}`;
    $('#edSeek').value = d ? Math.round((time / d) * 1000) : 0;
    placeHead();
    // «Разрезать» зависит от отметки: после перемотки по шкале кнопка не должна оставаться серой
    $('#edSplit').disabled = T.splitAt(p, time) === p;
  }

  // ---------- воспроизведение ----------
  function syncMedia() {
    const p = P();
    const f = T.frameAt(p, time);
    const active = new Set();
    const mainGain = K.trackGain(p, 'video');
    if (f && rate > 0) {
      const m = media.get(f.a.src);
      if (m && m.kind === 'video') {
        active.add(m.el);
        m.el.playbackRate = Math.min(16, f.a.speed * rate);
        m.el.volume = f.a.audioOff ? 0 : Math.min(1, KF.propAt('video', f.a, 'volume', localNow('video', f.a, p)) * mainGain);
        liveSound(m.el, f.a);
        if (Math.abs(m.el.currentTime - f.aT) > 0.3) m.el.currentTime = f.aT;
        if (m.el.paused) m.el.play().catch(() => {});
      }
    }
    if (rate > 0) {
      for (const { o, srcT } of K.overlaysAt(p, time)) {
        const m = media.get(o.src);
        if (!m || m.kind !== 'video') continue;
        active.add(m.el);
        m.el.playbackRate = Math.min(16, o.speed * rate);
        m.el.volume = o.audioOff ? 0 : Math.min(1, KF.propAt('overlay', o, 'volume', time - o.start) * K.trackGain(p, 'overlay', o.id));
        liveSound(m.el, o);
        if (Math.abs(m.el.currentTime - srcT) > 0.3) m.el.currentTime = srcT;
        if (m.el.paused) m.el.play().catch(() => {});
      }
    }
    for (const a of p.audio) {
      if (!media.get(a.src)) continue;
      const el = audioEl(a.src);
      const sp = a.speed || 1;
      const g = T.audioGain({ ...a, volume: KF.propAt('audio', a, 'volume', time - a.start) }, time) * K.trackGain(p, 'audio', a.id);
      const local = time - a.start;
      if (rate > 0 && local >= 0 && local < K.audioLen(a)) {
        active.add(el);
        el.playbackRate = Math.min(16, rate * sp);
        el.preservesPitch = true;
        el.volume = Math.min(1, g);
        liveSound(el, a);
        if (Math.abs(el.currentTime - (a.in + local * sp)) > 0.3) el.currentTime = a.in + local * sp;
        if (el.paused) el.play().catch(() => {});
      }
    }
    for (const el of [...[...media.values()].map((m) => m.el), ...audioEls.values()]) if (el.pause && !active.has(el) && !el.paused) el.pause();
  }

  // Этап 8. Звук в просмотре: эквалайзер, «Эхо» и «Телефон» - узлы WebAudio тех же формул, что фильтры ffmpeg
  // (core/audiofx.js). Граф создаётся элементу, только когда у предмета есть такой звук; потом элемент всегда идёт
  // через граф (так устроен WebAudio), а узлы без дела просто не подключены.
  let actx = null;
  const graphs = new Map();
  function liveSound(el, item) {
    const s = SND.soundOf(item);
    const live = s.bass || s.mid || s.treble || SND.LIVE_VOICES.includes(s.voice);
    let gr = graphs.get(el);
    if (!gr && !live) return null;
    if (!gr) {
      try {
        actx = actx || new AudioContext();
        const src = actx.createMediaElementSource(el);
        const mk = (type, f, q) => { const n = actx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; return n; };
        gr = { src, key: '', eq: Object.fromEntries(Object.entries(SND.EQ).map(([k, d]) => [k, mk(d.type, d.f, d.q)])),
          // у верхних и нижних срезов WebAudio добротность в децибелах: 0,7071 линейно (как highpass/lowpass ffmpeg) = -3,01 дБ
          hp: mk('highpass', SND.PHONE.low, 20 * Math.log10(Math.SQRT1_2)), lp: mk('lowpass', SND.PHONE.high, 20 * Math.log10(Math.SQRT1_2)),
          dry: actx.createGain(), wet: actx.createGain(), delay: actx.createDelay(1) };
        gr.delay.delayTime.value = SND.ECHO.delay;
        graphs.set(el, gr);
      } catch { return null; }
    }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    const key = JSON.stringify(s);
    if (gr.key === key) return gr;
    gr.key = key;
    // переподключить: исходник -> полки и пик (что включены) -> «Телефон» -> сухой + задержка (эхо) -> выход
    for (const n of [gr.src, ...Object.values(gr.eq), gr.hp, gr.lp, gr.dry, gr.wet, gr.delay]) n.disconnect();
    let at = gr.src;
    const chain = [];
    for (const k of Object.keys(SND.EQ)) if (s[k]) { gr.eq[k].gain.value = s[k]; chain.push(gr.eq[k]); }
    if (s.voice === 'telephone') chain.push(gr.hp, gr.lp);
    for (const n of chain) { at.connect(n); at = n; }
    const echo = s.voice === 'echo';
    gr.dry.gain.value = echo ? SND.ECHO.inGain * SND.ECHO.outGain : 1;
    at.connect(gr.dry); gr.dry.connect(actx.destination);
    if (echo) { gr.wet.gain.value = SND.ECHO.decay * SND.ECHO.outGain; at.connect(gr.delay); gr.delay.connect(gr.wet); gr.wet.connect(actx.destination); }
    gr.chain = chain;
    gr.echo = echo;
    return gr;
  }
  // элемент звука предмета (для законов и свойств)
  function soundEl(items, it) {
    if (items === 'audio') return media.get(it.src) ? audioEl(it.src) : null;
    const m = media.get(it.src);
    return m && m.kind === 'video' ? m.el : null;
  }

  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt * rate;
    const d = T.duration(P());
    if (time >= d) { time = d; setRate(0); }
    else if (time <= 0 && rate < 0) { time = 0; setRate(0); }
    syncMedia();
    draw();
    if (playingNow()) raf = requestAnimationFrame(tick);
  }

  const setPlaying = (on) => setRate(on ? 1 : 0);
  // J/K/L и пробел: скорость и направление; назад - кадр за кадром перемоткой (звук молчит)
  function setRate(v) {
    rate = T.duration(P()) > 0 ? v : 0;
    if (rate > 0 && time >= T.duration(P()) - 0.01) time = 0;
    if (rate < 0 && time <= 0.01) time = T.duration(P());
    cancelAnimationFrame(raf);
    if (playingNow()) { last = performance.now(); raf = requestAnimationFrame(tick); }
    syncMedia();
    const rb = $('#edRate');
    rb.hidden = rate === 0 || rate === 1;
    rb.textContent = rate < 0 ? `◀ ×${-rate}` : `×${rate}`;
    const b = $('#edPlay');
    const playing = playingNow();
    b.innerHTML = playing ? '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/></svg>' : '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor"/></svg>';
    b.setAttribute('aria-label', t(playing ? 'ed.pause' : 'ed.play'));
    b.title = b.getAttribute('aria-label');
    if (!playing && primary()) renderInspector();
  }

  // свойства зависят от отметки (ключевые кадры: числа в этот момент, ромбик, переходы к ключам)
  function seek(s) { time = Math.max(0, Math.min(T.duration(P()), s)); if (playingNow()) syncMedia(); draw(); if ((primary() || aiShown()) && !playingNow()) renderInspector(); }

  // ---------- таймлайн ----------
  // масштаб: 1 - всё видно целиком; «+» и Ctrl+колёсико - крупнее, дорожки листаются вбок
  let zoom = 1;
  const pxPerSec = () => { const sc = root.querySelector('.ed-scroll'); return ((sc.clientWidth || 600) / Math.max(10, T.duration(P()) * 1.1)) * zoom; };
  function placeHead() {
    $('#edHead').style.left = `${time * pxPerSec()}px`;
  }
  // Своя полоса прокрутки дорожек (П-705): ползунок = видимая часть шкалы, края ползунка - масштаб (core/hbar.js)
  const tlSpan = () => Math.max(10, T.duration(P()) * 1.1);
  function placeHbar() {
    const sc = root.querySelector('.ed-scroll'), bar = $('#edHbar'), th = $('#edHthumb');
    if (!sc || !bar) return;
    const g = HB.thumbOf({ scrollLeft: sc.scrollLeft, scrollWidth: sc.scrollWidth, clientWidth: sc.clientWidth, bar: bar.clientWidth });
    th.style.left = `${g.left}px`;
    th.style.width = `${g.width}px`;
    bar.dataset.full = g.full ? '1' : '';
  }
  // видимый кусок [t0, t1] (с) во всю ширину дорожек
  function showRange(t0, t1) {
    const sc = root.querySelector('.ed-scroll');
    zoom = Math.max(1, Math.min(40, tlSpan() / Math.max(1e-6, t1 - t0)));
    renderTimeline();
    placeHead();
    sc.scrollLeft = Math.max(0, t0 * pxPerSec());
    placeHbar();
  }
  // Граница просмотра и дорожек (рабочее место во всё окно, П-705): тянуть мышью, стрелки, Home/End, Enter и двойной
  // щелчок - по умолчанию. Высота дорожек хранится долей высоты рабочего места (fb.tlh): окно другого размера - та же доля.
  function wireSplit() {
    const sp = $('#edDivider'), tl = $('#edTimeline'), bar = root.querySelector('.ed-bar');
    const on = () => getComputedStyle(sp).display !== 'none';
    const total = () => Math.max(0, root.clientHeight - sp.offsetHeight - bar.offsetHeight - parseFloat(getComputedStyle(bar).marginBottom || 0));
    let cur = 0;
    const set = (hgt, save) => {
      cur = hgt;
      root.style.setProperty('--tl-h', `${hgt}px`);
      const [lo, hi] = SPL.tlRange(total());
      sp.setAttribute('aria-valuemin', String(lo)); sp.setAttribute('aria-valuemax', String(hi)); sp.setAttribute('aria-valuenow', String(hgt));
      if (save) { try { localStorage.setItem('fb.tlh', String(SPL.tlToStored(hgt, total()))); } catch { /* приватный режим */ } }
    };
    const fromStore = () => { if (on()) set(SPL.tlFromStored(lsGet('fb.tlh'), total()), false); };
    new ResizeObserver(fromStore).observe(root);
    sp.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !on()) return;
      e.preventDefault();
      const y0 = e.clientY, h0 = cur || tl.offsetHeight;
      sp.setPointerCapture?.(e.pointerId);
      sp.classList.add('drag');
      const move = (ev) => set(SPL.tlDrag(h0, ev.clientY - y0, total()), false);
      const up = () => { sp.classList.remove('drag'); set(cur, true); removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
    });
    sp.addEventListener('dblclick', () => { if (on()) set(SPL.tlDefault(total()), true); });
    sp.addEventListener('keydown', (e) => {
      if (!on()) return;
      const n = SPL.tlKey(cur || tl.offsetHeight, e.key, total(), e.shiftKey);
      if (n === null) return;
      e.preventDefault(); e.stopPropagation();
      set(n, true);
    });
  }
  function wireHbar() {
    const sc = root.querySelector('.ed-scroll'), bar = $('#edHbar'), th = $('#edHthumb');
    const dims = () => ({ scrollWidth: sc.scrollWidth, clientWidth: sc.clientWidth, bar: bar.clientWidth });
    sc.addEventListener('scroll', placeHbar, { passive: true });
    new ResizeObserver(placeHbar).observe(sc);
    new ResizeObserver(placeHbar).observe($('#edInner'));
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const side = e.target.dataset?.side;
      const x0 = e.clientX, bx = bar.getBoundingClientRect().left;
      const k = pxPerSec(), t0 = sc.scrollLeft / k, t1 = (sc.scrollLeft + sc.clientWidth) / k, left0 = th.offsetLeft;
      if (!side && !th.contains(e.target)) sc.scrollLeft = HB.scrollForClick(e.clientX - bx, dims());
      const start = { left: th.offsetLeft };
      bar.setPointerCapture?.(e.pointerId);
      bar.classList.add('drag');
      const move = (ev) => {
        const dx = ev.clientX - x0;
        if (side) {
          const g = HB.rangeForHandle({ side, t0, t1, dx, bar: bar.clientWidth, span: tlSpan(), minSpan: tlSpan() / 40 });
          showRange(g.t0, g.t1);
        } else sc.scrollLeft = HB.scrollForThumb((th.contains(e.target) ? left0 : start.left) + dx, dims());
      };
      const up = () => { bar.classList.remove('drag'); removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
    });
    placeHbar();
  }

  function setZoom(z, keepT = time) {
    const sc = root.querySelector('.ed-scroll');
    zoom = Math.max(1, Math.min(40, z));
    renderTimeline();
    placeHead();
    sc.scrollLeft = Math.max(0, keepT * pxPerSec() - sc.clientWidth / 2);
  }

  function block(lane, { id, track, start, len, label, cls = '' }) {
    const k = pxPerSec();
    const b = document.createElement('div');
    b.className = `ed-clip ${track} ${cls}${isSel(track, id) ? ' sel' : ''}`;
    b.dataset.track = track;
    b.style.left = `${start * k}px`;
    b.style.width = `${Math.max(6, len * k)}px`;
    b.dataset.id = id;
    b.tabIndex = 0;
    b.innerHTML = `<span class="h l"></span><span class="lbl"></span><span class="h r"></span>`;
    b.querySelector('.lbl').textContent = label;
    b.title = label;
    b.addEventListener('pointerdown', (e) => dragStart(e, track, id, b));
    b.addEventListener('keydown', (e) => { if (e.key === 'Delete') { deleteSel(); e.preventDefault(); } });
    lane.append(b);
    return b;
  }

  // Порядок сверху вниз, как в CapCut: подписи, поверх (верхняя дорожка - выше), главная, звук
  function laneOrder(p) {
    const of = (kind) => K.tracksOf(p, kind);
    return [...of('text').reverse(), ...of('overlay').reverse(), ...of('main'), ...of('audio')];
  }
  const ICON = {
    eye: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/></svg>',
    sound: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2.5 6h2.5l3.5-3v10l-3.5-3H2.5z" fill="currentColor"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5"/></svg>',
    lock: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
  };
  function trackName(p, tr) {
    if (tr.kind === 'main') return t('ed.trackVideo');
    const n = K.tracksOf(p, tr.kind).indexOf(tr) + 1;
    return `${t(`ed.track.${tr.kind}`)} ${n}`;
  }
  // Шапка дорожки: имя (щелчок - свойства дорожки), скрыть, заглушить, замок
  function trackHead(p, tr) {
    const hd = document.createElement('div');
    hd.className = `ed-th ${tr.kind}${selTrack === tr.id && !sels.length ? ' sel' : ''}`;
    hd.dataset.tid = tr.id;
    const name = document.createElement('button');
    name.type = 'button'; name.className = 'ed-tname'; name.textContent = trackName(p, tr); name.title = name.textContent;
    name.addEventListener('click', () => { selTrack = tr.id; sels = []; render(); });
    hd.append(name);
    // три места всегда (значки одного вида - один под другим): у звука нечего скрыть, у подписей - заглушить
    const toggles = [tr.kind !== 'audio' && ['hidden', 'eye', 'ed.hide'], tr.kind !== 'text' && ['muted', 'sound', 'ed.mute'], ['locked', 'lock', 'ed.lock']];
    for (const tg of toggles) {
      if (!tg) { const ph = document.createElement('span'); ph.className = 'ed-tbtn ph'; hd.append(ph); continue; }
      const [key, icon, tip] = tg;
      const b = document.createElement('button');
      b.type = 'button'; b.className = `ed-tbtn ${key}`; b.innerHTML = ICON[icon];
      b.setAttribute('aria-pressed', String(tr[key])); b.title = t(tip); b.setAttribute('aria-label', `${b.title}: ${name.textContent}`);
      b.addEventListener('click', () => apply(K.setTrack(P(), tr.id, { [key]: !tr[key] })));
      hd.append(b);
    }
    return hd;
  }

  function renderTimeline() {
    const p = P();
    const k = pxPerSec();
    const lay = T.layout(p);
    const labels = $('#edLabels'), lanes = $('#edLanes');
    labels.innerHTML = ''; lanes.innerHTML = '';
    const laneOf = {};
    for (const tr of laneOrder(p)) {
      const lane = document.createElement('div');
      lane.className = `ed-lane ${tr.kind === 'main' ? '' : tr.kind === 'overlay' ? 'mid' : 'short'}${tr.locked ? ' locked' : ''}${tr.hidden || tr.muted ? ' dim' : ''}`;
      lane.dataset.tid = tr.id; lane.dataset.kind = tr.kind;
      if (tr.kind === 'main') lane.id = 'laneVideo';
      lane.addEventListener('pointerdown', (e) => { if (e.target === lane) { sels = []; selTrack = tr.id; seek((e.clientX - lane.getBoundingClientRect().left) / pxPerSec()); render(); } });
      lanes.append(lane);
      labels.append(trackHead(p, tr));
      laneOf[tr.id] = lane;
    }
    const lv = laneOf[K.MAIN];
    const waveJobs = [];
    p.video.forEach((c, i) => {
      const b = block(lv, { id: c.id, track: 'video', start: lay[i].start, len: lay[i].len, label: `${c.name || '?'}${c.speed !== 1 ? ` ×${c.speed}` : ''}`, cls: c.kind });
      filmstrip(b, c, lay[i].len * k);
      if (c.kind === 'video' && c.src && media.get(c.src)) {
        loadWave(c.src);
        const w = waves.get(c.src);
        if (w && w !== 'wait') { const cv = document.createElement('canvas'); cv.className = 'wave'; b.append(cv); waveJobs.push([cv, c.src, c.in, c.out, c.volume ?? 1]); }
      }
      if (lay[i].overlap > 0) { const ov = document.createElement('span'); ov.className = 'ov'; ov.style.width = `${lay[i].overlap * k}px`; b.append(ov); }
      keyMarks(b, 'video', c, lay[i].start);
    });
    for (const o of p.overlay) {
      const b = block(laneOf[o.track], { id: o.id, track: 'overlay', start: o.start, len: K.overlayLen(o), label: `${shownName(o.name) || '?'}${o.speed !== 1 ? ` ×${o.speed}` : ''}`, cls: `video ${o.kind}` });
      filmstrip(b, o, K.overlayLen(o) * k);
      keyMarks(b, 'overlay', o, o.start);
    }
    for (const a of p.audio) {
      const b = block(laneOf[a.track], { id: a.id, track: 'audio', start: a.start, len: K.audioLen(a), label: `${a.name || '♪'}${(a.speed || 1) !== 1 ? ` ×${a.speed}` : ''}` });
      if (a.src && media.get(a.src)) {
        loadWave(a.src);
        const cv = document.createElement('canvas'); cv.className = 'wave full'; b.prepend(cv);
        waveJobs.push([cv, a.src, a.in, a.out, a.volume]);
      }
      keyMarks(b, 'audio', a, a.start);
      // метки ритма - тонкие черты на клипе музыки
      for (const x of SND.beatMarks(a)) { const d = document.createElement('span'); d.className = 'beat'; d.style.left = `${(x - a.start) * pxPerSec()}px`; b.append(d); }
    }
    for (const x of p.text) block(laneOf[x.track], { id: x.id, track: 'text', start: x.start, len: x.end - x.start, label: x.text || '…' });
    const ruler = $('#edRuler');
    ruler.innerHTML = '';
    const total = Math.max(10, T.duration(p) * 1.1);
    // «+ дорожка» под шапками
    const add = document.createElement('div');
    add.className = 'ed-tadd';
    for (const kind of ['overlay', 'audio', 'text']) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-tplus'; b.dataset.kind = kind; b.textContent = `+ ${t(`ed.track.${kind}`)}`; b.title = t('ed.addTrack');
      b.addEventListener('click', () => { const q = K.addTrack(P(), kind); selTrack = q.tracks.at(-1).id; sels = []; apply(q); });
      add.append(b);
    }
    labels.append(add);
    $('#edInner').style.width = `${Math.max(root.querySelector('.ed-scroll').clientWidth, total * k)}px`;
    // шаг меток: не теснее 56 px
    const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((x) => x * k >= 64) || 600;
    for (let s = 0; s <= total; s += step) { const m = document.createElement('span'); m.style.left = `${s * k}px`; m.textContent = fmtT(s).replace(/\.0$/, ''); ruler.append(m); }
    // волна - после раскладки (холсту нужен размер)
    for (const [cv, src, a, b, g] of waveJobs) drawWave(cv, src, a, b, g);
  }

  // Ромбики ключевых кадров на клипе; щелчок - отметка на ключ и клип выбран
  function keyMarks(b, items, c, start) {
    const k = pxPerSec();
    for (const l of KF.keyLocals(c)) {
      const d = document.createElement('span');
      d.className = 'kf';
      d.style.left = `${l * k}px`;
      d.dataset.local = String(l);
      d.title = t('ed.keyframe');
      d.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        sels = [{ track: items, id: c.id }];
        selTrack = K.itemTrack(P(), items, c.id)?.id || null;
        time = Math.max(0, Math.min(T.duration(P()), start + l));
        render();
      });
      b.append(d);
    }
  }

  // Полоса кадров на клипе: видео - миниатюры по месту в исходнике, фото - сама картинка повтором
  function filmstrip(b, c, widthPx) {
    const m = c.src && media.get(c.src);
    if (!m) return;
    const strip = document.createElement('span');
    strip.className = 'thumbs';
    if (c.kind === 'image') {
      strip.style.backgroundImage = `url("${m.url}")`;
      strip.dataset.ok = '1';
    } else {
      const vw = m.el.videoWidth || 16, vh = m.el.videoHeight || 9;
      const tw = Math.max(24, Math.round((THUMB_H * vw) / vh));
      for (const tt of thumbTimes(c, widthPx, tw)) {
        const img = document.createElement('img');
        img.alt = ''; img.draggable = false; img.width = tw; img.height = THUMB_H;
        img.dataset.k = `${c.src}@${tt}`;
        const url = thumbUrl(c.src, tt);
        if (url) { img.src = url; img.dataset.ok = '1'; }
        strip.append(img);
      }
    }
    b.prepend(strip);
  }

  // Перетаскивание: тело клипа видео - порядок, края - обрезка; звук и текст - место, края текста - время
  // Магнит: тянутый край (или ближний край куска) прилипает к краям других клипов, звука, подписей, к 0 и к
  // отметке, если ближе SNAP_PX пикселей; линия показывает, к чему прилипло. N или кнопка-магнит - выключить.
  function showSnap(to) {
    const s = $('#edSnap');
    s.hidden = to === null;
    if (to !== null) s.style.left = `${to * pxPerSec()}px`;
    root.dataset.snapTo = to === null ? '' : String(to);
  }

  function dragStart(e, track, id, el) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const add = e.ctrlKey || e.metaKey || e.shiftKey;
    if (add) { sels = toggleSelect(sels, { track, id }, true); render(); return; }
    selTrack = K.itemTrack(P(), track, id)?.id || null;
    // запертая дорожка: выбрать можно (посмотреть свойства), двигать - нет
    if (K.isLocked(P(), track, id)) { sels = [{ track, id }]; render(); return; }
    if (!isSel(track, id)) sels = [{ track, id }];
    else sels = [...sels.filter((s) => !(s.track === track && s.id === id)), { track, id }];
    const edge = e.target.classList.contains('h') ? (e.target.classList.contains('l') ? 'l' : 'r') : null;
    const k = pxPerSec();
    const tol = SNAP_PX / k;
    const x0 = e.clientX;
    const p0 = P();
    let next = p0;
    // клипы видео после тянутого едут вместе с ним - к ним не липнуть
    const vi = p0.video.findIndex((v) => v.id === id);
    const exclude = track === 'video' ? p0.video.slice(vi).map((v) => v.id) : [id];
    const pts = magnet ? snapPoints(p0, { exclude, playhead: time }) : [];
    const lay0 = T.layout(p0);
    el.setPointerCapture?.(e.pointerId);
    const move = (ev) => {
      let ds = (ev.clientX - x0) / k;
      let to = null;
      const edgeSnap = (at) => { const s = snap(at + ds, pts, tol); to = s.to; ds = s.t - at; };
      if (track === 'video') {
        const c = p0.video.find((v) => v.id === id);
        if (edge === 'l') { edgeSnap(lay0[vi].start); next = T.trimClip(p0, id, c.in + ds * c.speed, c.out); }
        else if (edge === 'r') { edgeSnap(lay0[vi].end); next = T.trimClip(p0, id, c.in, c.out + ds * c.speed); }
        else {
          const lay = T.layout(p0);
          const i = p0.video.findIndex((v) => v.id === id);
          const center = lay[i].start + lay[i].len / 2 + ds;
          let to = lay.filter((x, j) => j !== i && x.start + x.len / 2 < center).length;
          next = T.moveClip(p0, id, to);
          el.style.transform = `translateX(${ds * k}px)`;
        }
      } else if (track === 'audio') {
        const a = p0.audio.find((v) => v.id === id);
        const s = snapSpan(Math.max(0, a.start + ds), K.audioLen(a), pts, tol);
        to = s.to;
        next = T.updateAudio(p0, id, { start: s.start });
      } else if (track === 'overlay') {
        const o = p0.overlay.find((v) => v.id === id);
        if (edge === 'l') { edgeSnap(o.start); const d = Math.max(-o.in / o.speed, ds); next = K.updateOverlay(p0, id, { in: o.in + d * o.speed, start: o.start + d }); }
        else if (edge === 'r') { edgeSnap(o.start + K.overlayLen(o)); next = K.updateOverlay(p0, id, { out: o.out + ds * o.speed }); }
        else { const s = snapSpan(Math.max(0, o.start + ds), K.overlayLen(o), pts, tol); to = s.to; next = K.updateOverlay(p0, id, { start: s.start }); }
      } else {
        const x = p0.text.find((v) => v.id === id);
        if (edge === 'l') { edgeSnap(x.start); next = T.updateText(p0, id, { start: Math.min(x.end - T.MIN_LEN, x.start + ds) }); }
        else if (edge === 'r') { edgeSnap(x.end); next = T.updateText(p0, id, { end: x.end + ds }); }
        else {
          const s = snapSpan(Math.max(0, x.start + ds), x.end - x.start, pts, tol);
          to = s.to;
          next = T.updateText(p0, id, { start: s.start, end: s.start + x.end - x.start });
        }
      }
      showSnap(to);
      if (track !== 'video' || edge) { h = { ...h, present: next }; renderTimeline(); draw(); }
    };
    const up = (ev) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      showSnap(null);
      // отпустили над другой дорожкой того же вида - перенос туда (звук, подписи, поверх)
      if (!edge && track !== 'video') {
        const lane = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.ed-lane');
        if (lane && lane.dataset.tid && K.ITEMS_OF[lane.dataset.kind] === track) next = K.moveToTrack(next, track, id, lane.dataset.tid);
      }
      h = { ...h, present: p0 };
      apply(next === p0 ? p0 : next);
      renderInspector();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    render();
  }

  // ---------- свойства выбранного ----------
  function field(label, input) {
    const row = document.createElement('label');
    row.className = 'ed-field';
    const s = document.createElement('span');
    s.textContent = t(label);
    row.append(s, input);
    return row;
  }
  function numIn(v, step, onSet, { min = 0, max } = {}) {
    const i = document.createElement('input');
    i.type = 'number'; i.step = step; i.min = min; if (max != null) i.max = max;
    i.value = r2(v);
    i.addEventListener('change', () => onSet(+i.value));
    return i;
  }
  function selIn(value, opts, onSet) {
    const s = document.createElement('select');
    for (const [v, key] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t(key); s.append(o); }
    s.value = value;
    s.addEventListener('change', () => onSet(s.value));
    return s;
  }

  function renderInspector() {
    const box = $('#edInsp');
    // свойства перерисовываются при каждой перемотке (ключевые кадры) - прокрутка не должна прыгать вверх
    const keep = box.scrollTop;
    requestAnimationFrame(() => { if (box.scrollTop !== keep && box.scrollHeight > keep) box.scrollTop = keep; });
    if (aiShown()) { box.innerHTML = `<h3>${t('ed.aiTitle')}</h3>`; aiInspector(box); enhanceAll(box); return; }
    box.innerHTML = `<h3>${t('ed.inspector')}</h3>`;
    if (sels.length > 1) {
      const m = document.createElement('p'); m.className = 'ed-name'; m.textContent = t('ed.multi', { n: sels.length });
      const hint = document.createElement('p'); hint.className = 'dim'; hint.textContent = t('ed.multiHint');
      box.append(m, hint);
      return;
    }
    const it = findSel();
    const trk = !it && selTrack ? K.trackOf(P(), selTrack) : null;
    if (trk) { trackInspector(box, trk); enhanceAll(box); return; }
    if (!it) { const p = document.createElement('p'); p.className = 'dim'; p.textContent = t('ed.nothing'); box.append(p); canvasFields(box); enhanceAll(box); return; }
    const sel = primary();
    const p = P();
    const id = it.id;
    const locked = K.isLocked(p, sel.track, id);
    if (locked) { const l = document.createElement('p'); l.className = 'dim ed-lockednote'; l.textContent = t('ed.lockedNote'); box.append(l); }
    const title = document.createElement('p');
    title.className = 'ed-name';
    title.textContent = shownName(it.name) || it.text || '';
    box.append(title);
    if (sel.track !== 'text') keyRow(box, sel.track, it);
    if (sel.track === 'video') {
      if (it.kind === 'image') box.append(field('ed.len', numIn(it.out - it.in, 0.1, (v) => apply(T.trimClip(p, id, it.in, it.in + v)), { min: T.MIN_LEN })));
      else {
        box.append(field('ed.in', numIn(it.in, 0.1, (v) => apply(T.trimClip(p, id, v, it.out)), { max: it.dur })));
        box.append(field('ed.out', numIn(it.out, 0.1, (v) => apply(T.trimClip(p, id, it.in, v)), { max: it.dur })));
        if (it.hasAudio) box.append(kField('video', it, 'ed.volume', 'volume', 100, 5, { max: 200 }));
      }
      box.append(field('ed.speed', selIn(String(it.speed), SPEED_OPTS, (v) => apply(T.setSpeed(p, id, +v)))));
      if (p.video[0].id !== id) {
        box.append(field('ed.trans', selIn(it.trans?.type || '', [['', 'ed.trans.none'], ...TR.TRANSITIONS.map((k) => [k, `ed.trans.${k}`])], (v) => apply(T.setTransition(p, id, v, it.trans?.dur ?? 0.5)))));
        if (it.trans) box.append(field('ed.transDur', numIn(it.trans.dur, 0.1, (v) => apply(T.setTransition(p, id, it.trans.type, v)), { min: 0.1, max: T.TRANS_MAX })));
      }
      if (it.hasAudio && !it.audioOff && it.kind === 'video' && !it.reverse && !it.curve) box.append(actBtn('ed.detach', () => apply(K.detachAudio(p, 'video', id))));
      if (it.kind === 'video') {
        const sb = actBtn(sceneJob?.id === id ? 'ed.scenesStop' : 'ed.scenes', () => (sceneJob?.id === id ? (sceneJob.stop = true) : splitScenes(it)));
        sb.id = 'edScenes'; sb.title = t('ed.scenesTip');
        if (sceneJob?.id === id) sb.textContent = t('ed.scenesRun', { p: Math.round(sceneJob.p * 100) });
        box.append(sb);
        if (window.formatbox?.aiCutout) {
          const rb = actBtn('ed.reframe', () => { if (!reframeJob) reframeClip(it); });
          rb.id = 'edReframe'; rb.title = t('ed.reframeTip'); rb.disabled = Boolean(reframeJob);
          if (reframeJob?.id === id) rb.textContent = reframeJob.text;
          box.append(rb);
        }
      }
      fxFields(box, 'video', it, p);
      colorFields(box, 'video', it);
      effectFields(box, it);
      if (it.kind === 'video') soundFields(box, 'video', it);
    } else if (sel.track === 'overlay') {
      box.append(field('ed.start', numIn(it.start, 0.1, (v) => apply(K.updateOverlay(p, id, { start: v })))));
      if (it.kind === 'image') box.append(field('ed.len', numIn(it.out - it.in, 0.1, (v) => apply(K.updateOverlay(p, id, { out: it.in + v })), { min: T.MIN_LEN })));
      else {
        box.append(field('ed.in', numIn(it.in, 0.1, (v) => apply(K.updateOverlay(p, id, { in: v, out: it.out })), { max: it.dur })));
        box.append(field('ed.out', numIn(it.out, 0.1, (v) => apply(K.updateOverlay(p, id, { in: it.in, out: v })), { max: it.dur })));
        // фон в видео (п. 12, только ПК): кусок клипа без фона - поверх видна главная дорожка
        if (window.formatbox?.aiVideoCut && it.kind === 'video') {
          const cb = actBtn(bgJob?.id === id ? 'ed.bgCutStop' : 'ed.bgCut', () => (bgJob?.id === id ? bgJob.stop() : !bgJob && cutClipBg(it)));
          cb.id = 'edBgCut'; cb.title = t('ed.bgCutTip'); cb.disabled = Boolean(bgJob && bgJob.id !== id);
          if (bgJob?.id === id) cb.textContent = bgJob.text;
          box.append(cb);
        }
        if (it.hasAudio) box.append(kField('overlay', it, 'ed.volume', 'volume', 100, 5, { max: 200 }));
        box.append(field('ed.speed', selIn(String(it.speed), SPEED_OPTS, (v) => apply(K.updateOverlay(p, id, { speed: +v })))));
      }
      placeFields(box, 'overlay', it);
      if (it.hasAudio && !it.audioOff && !it.reverse && !it.curve) box.append(actBtn('ed.detach', () => apply(K.detachAudio(p, 'overlay', id))));
      // стикер-фигура: цвет образцами (картинка рисуется заново, имя файла - с новым цветом)
      const stk = STK.parseSticker(it.name);
      if (stk && stk.color) box.append(field('ed.stickerColor', swatches(stk.color, (c) => recolorSticker(it, c), 'sticker')));
      fxFields(box, 'overlay', it, p);
      colorFields(box, 'overlay', it);
      if (it.kind === 'video') soundFields(box, 'overlay', it);
    } else if (sel.track === 'audio') {
      box.append(field('ed.start', numIn(it.start, 0.1, (v) => apply(T.updateAudio(p, id, { start: v })))));
      box.append(field('ed.in', numIn(it.in, 0.1, (v) => apply(T.updateAudio(p, id, { in: v, out: it.out })), { max: it.dur })));
      box.append(field('ed.out', numIn(it.out, 0.1, (v) => apply(T.updateAudio(p, id, { in: it.in, out: v })), { max: it.dur })));
      box.append(kField('audio', it, 'ed.volume', 'volume', 100, 5, { max: 200 }));
      box.append(field('ed.fadeIn', numIn(it.fadeIn, 0.1, (v) => apply(T.updateAudio(p, id, { fadeIn: v })))));
      box.append(field('ed.fadeOut', numIn(it.fadeOut, 0.1, (v) => apply(T.updateAudio(p, id, { fadeOut: v })))));
      box.append(field('ed.speed', selIn(String(it.speed || 1), SPEED_OPTS, (v) => apply(T.updateAudio(p, id, { speed: +v })))));
      soundFields(box, 'audio', it);
    } else {
      const ta = document.createElement('textarea');
      ta.rows = 2; ta.value = it.text; ta.id = 'edTextInput';
      ta.addEventListener('input', () => { h = { ...h, present: T.updateText(h.present, id, { text: ta.value }) }; draw(); renderTimeline(); });
      ta.addEventListener('change', () => { const now = h.present; h = { ...h, present: p }; apply(now); });
      box.append(field('ed.text', ta));
      box.append(field('ed.textStart', numIn(it.start, 0.1, (v) => apply(T.updateText(p, id, { start: v })))));
      box.append(field('ed.textEnd', numIn(it.end, 0.1, (v) => apply(T.updateText(p, id, { end: v })))));
      box.append(field('ed.size', numIn(it.size, 2, (v) => apply(T.updateText(p, id, { size: v })), { min: 12, max: 200 })));
      // свои образцы цвета вместо системного выбора
      const col = document.createElement('span');
      col.className = 'swatches';
      for (const c of ['#ffffff', '#111111', '#ffd60a', '#ff4d6d', '#4cc9f0', '#80ed99', '#b388ff', '#ff9f1c']) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'swatch'; b.style.setProperty('--c', c);
        b.setAttribute('aria-label', c); b.setAttribute('aria-pressed', String(it.color === c));
        b.addEventListener('click', () => apply(T.updateText(p, id, { color: c })));
        col.append(b);
      }
      box.append(field('ed.color', col));
      box.append(field('ed.pos', selIn(it.pos, T.TEXT_POS.map((x) => [x, `ed.pos.${x}`]), (v) => apply(T.updateText(p, id, { pos: v })))));
      box.append(field('ed.font', selIn(it.font, T.FONTS.map((x) => [x, `ed.font.${x}`]), (v) => apply(T.updateText(p, id, { font: v })))));
      textStyleFields(box, it);
    }
    if (locked) for (const el of box.querySelectorAll('input, select, textarea, button')) el.disabled = true;
    enhanceAll(box);
  }

  // Свойства этапа 3: повтор, стоп-кадр, реверс, кривая скорости, поворот, отражения, кадрирование, место/размер/
  // прозрачность главного клипа, у «поверх» - режим наложения и хромакей
  function fxFields(box, items, it, p) {
    const id = it.id;
    const f = F.fx(it);
    const set = (patch) => apply(K.setFx(p, items, id, patch));
    const row = document.createElement('div');
    row.className = 'ed-acts';
    const b = (key, fn, pressed) => { const x = actBtn(key, fn); x.dataset.fx = key; if (pressed !== undefined) x.setAttribute('aria-pressed', String(pressed)); row.append(x); return x; };
    b('ed.duplicate', () => apply(K.duplicate(p, items, id)));
    if (items === 'video' && it.kind === 'video') b('ed.freeze', () => apply(K.freezeAt(p, time)));
    b('ed.rotate', () => set({ rot: f.rot + 90 }));
    b('ed.flipH', () => set({ flipH: !f.flipH }), f.flipH);
    b('ed.flipV', () => set({ flipV: !f.flipV }), f.flipV);
    if (it.kind === 'video') b('ed.reverse', () => set({ reverse: !f.reverse }), f.reverse);
    if (it.kind === 'video') { const st = b('ed.stab', () => set({ stab: !f.stab }), f.stab); st.id = 'edStab'; st.title = t('ed.stabTip'); }
    box.append(row);
    if (it.kind === 'video' && f.stab) { const n = document.createElement('p'); n.className = 'dim'; n.id = 'edStabNote'; n.textContent = t('ed.stabNote'); box.append(n); }
    if (it.kind === 'video') box.append(field('ed.curve', selIn(f.curve || '', [['', 'ed.curve.none'], ...Object.keys(F.CURVES).map((k) => [k, `ed.curve.${k}`])], (v) => set({ curve: v || null }))));
    if (items === 'video') placeFields(box, 'video', it);
    for (const side of ['l', 't', 'r', 'b']) box.append(field(`ed.crop.${side}`, numIn(f.crop[side] * 100, 1, (v) => set({ crop: { [side]: v / 100 } }), { max: F.CROP_MAX * 100 })));
    if (items === 'overlay') {
      box.append(field('ed.blend', selIn(f.blend, F.BLENDS.map((x) => [x, `ed.blend.${x}`]), (v) => set({ blend: v }))));
      const keys = document.createElement('span');
      keys.className = 'swatches';
      for (const [c, key] of [['', 'ed.key.off'], ['#00ff00', 'ed.key.green'], ['#0000ff', 'ed.key.blue']]) {
        const x = document.createElement('button');
        x.type = 'button'; x.className = c ? 'swatch' : 'swatch none'; if (c) x.style.setProperty('--c', c);
        x.setAttribute('aria-label', t(key)); x.title = t(key); x.dataset.key = c || 'off';
        x.setAttribute('aria-pressed', String((f.key?.color || '') === c));
        x.addEventListener('click', () => set({ key: c ? { color: c, sim: f.key?.sim ?? 0.3, soft: f.key?.soft ?? 0.1 } : null }));
        keys.append(x);
      }
      box.append(field('ed.key', keys));
      if (f.key) box.append(field('ed.keySim', numIn(f.key.sim * 100, 1, (v) => set({ key: { ...f.key, sim: v / 100 } }), { min: 1, max: 100 })));
    }
  }

  // Этап 4. Поле свойства, у которого бывают ключи: число в момент отметки; правка - ключ в этот момент (если у
  // свойства уже есть ключи) или обычное поле. Свойство с ключами помечено ромбиком.
  function kField(items, it, label, prop, mul, step, lim) {
    const local = localNow(items, it);
    // между ключами число дробное - в поле до десятых
    const row = field(label, numIn(Math.round(KF.propAt(items, it, prop, local) * mul * 10) / 10, step, (v) => apply(KF.setProps(P(), items, it.id, { [prop]: v / mul }, local)), lim));
    row.dataset.prop = prop;
    if (KF.isKeyed(it, prop)) row.classList.add('keyed');
    return row;
  }
  function placeFields(box, items, it) {
    box.append(kField(items, it, 'ed.posX', 'x', 100, 1, { max: 100 }));
    box.append(kField(items, it, 'ed.posY', 'y', 100, 1, { max: 100 }));
    box.append(kField(items, it, 'ed.scale', 'scale', 100, 5, { min: 5, max: 400 }));
    box.append(kField(items, it, 'ed.opacity', 'opacity', 100, 5, { max: 100 }));
    box.append(kField(items, it, 'ed.angle', 'angle', 1, 1, { min: -3600, max: 3600 }));
  }
  // Ключевые кадры: ◀ к предыдущему, ◆ поставить / снять в момент отметки, ▶ к следующему; плавность ключа под
  // отметкой; сбросить анимацию
  function keyRow(box, items, it) {
    const local = localNow(items, it);
    const inClip = local >= -1e-9 && local <= KF.itemLen(it) + 1e-9;
    const start = time - local;
    const on = inClip && KF.hasKeyAt(it, local);
    const row = document.createElement('div');
    row.className = 'ed-acts ed-keys';
    const mk = (id, key, html, fn, off) => {
      const b = document.createElement('button');
      b.type = 'button'; b.id = id; b.className = 'ed-act'; b.dataset.act = key; b.innerHTML = html;
      b.title = t(key); b.setAttribute('aria-label', t(key)); b.disabled = off;
      b.addEventListener('click', fn);
      row.append(b);
      return b;
    };
    const prev = KF.nextKey(it, local, -1), next = KF.nextKey(it, local, 1);
    mk('edPrevKey', 'ed.prevKey', '◀', () => seek(start + prev), prev === null);
    const kb = mk('edKey', 'ed.keyframe', '<span class="dia" aria-hidden="true"></span>', () => apply(KF.toggleKey(P(), items, it.id, local)), !inClip);
    kb.append(t('ed.keyframe'));
    kb.setAttribute('aria-pressed', String(on));
    mk('edNextKey', 'ed.nextKey', '▶', () => seek(start + next), next === null);
    box.append(row);
    if (on) box.append(field('ed.ease', selIn(KF.easeAt(it, local), KF.EASES.map((e) => [e, `ed.ease.${e}`]), (v) => apply(KF.setEaseAt(P(), items, it.id, local, v)))));
    if (KF.hasKeys(it)) { const c = actBtn('ed.clearKeys', () => apply(KF.clearKeys(P(), items, it.id, local))); c.id = 'edClearKeys'; box.append(c); }
  }

  // Этап 5. Цвет: фильтр-набор с силой, ползунки (яркость, контраст, насыщенность, температура, оттенок, тени,
  // света), LUT .cube с силой, «Сбросить цвет». Ползунок двигается - кадр меняется сразу, в историю - одна правка.
  // правка ползунком: live - кадр сразу (без истории), иначе - одна правка от состояния p0 на момент показа свойств
  const liveGo = (p0) => (next, live) => { if (live) { h = { ...h, present: next }; draw(); } else { h = { ...h, present: p0 }; apply(next); } };
  function slider(label, value, min, max, fn, key) {
    const row = document.createElement('div');
    row.className = 'ed-slider';
    if (key) row.dataset.adj = key;
    const lab = document.createElement('span');
    lab.textContent = t(label);
    const num = document.createElement('input');
    num.type = 'number'; num.min = min; num.max = max; num.step = 1; num.value = value; num.setAttribute('aria-label', t(label));
    const rng = document.createElement('input');
    rng.type = 'range'; rng.min = min; rng.max = max; rng.step = 1; rng.value = value; rng.setAttribute('aria-label', t(label));
    // одно и то же значение второй раз не записывается (поле, убранное перерисовкой, ещё шлёт change при потере фокуса)
    let last = value;
    const commit = (v) => { if (v === last) return; last = v; fn(v, false); };
    rng.addEventListener('input', () => { num.value = rng.value; fn(+rng.value, true); });
    rng.addEventListener('change', () => commit(+rng.value));
    rng.addEventListener('dblclick', () => commit(0 < min ? min : 0));
    num.addEventListener('change', () => commit(+num.value));
    row.append(lab, num, rng);
    return row;
  }
  function colorFields(box, items, it) {
    const p0 = P();
    const id = it.id;
    // live: кадр сразу (без истории), иначе - одна правка от состояния на момент показа свойств
    const go = liveGo(p0);
    const head = document.createElement('h4');
    head.className = 'ed-sub'; head.textContent = t('ed.color');
    box.append(head);
    box.append(field('ed.filter', selIn(it.filter?.id || '', [['', 'ed.filter.none'], ...Object.keys(COL.PRESETS).map((k) => [k, `ed.filter.${k}`])], (v) => apply(COL.setFilter(P(), items, id, v || null, it.filter?.k ?? 100)))));
    if (it.filter) box.append(slider('ed.filterK', it.filter.k, 0, 100, (v, live) => go(COL.setFilter(p0, items, id, it.filter.id, v), live), 'filterK'));
    for (const k of COL.ADJ) box.append(slider(`ed.adj.${k}`, it.color?.[k] || 0, -100, 100, (v, live) => go(COL.setColor(p0, items, id, { [k]: v }), live), k));
    const row = document.createElement('div');
    row.className = 'ed-acts';
    const load = actBtn('ed.lutLoad', () => $('#edLutFile').click());
    load.id = 'edLutLoad';
    row.append(load);
    if (it.lut) { const rm = actBtn('ed.lutRemove', () => apply(COL.setLut(P(), items, id, null))); rm.id = 'edLutRemove'; row.append(rm); }
    box.append(row);
    if (it.lut) {
      const nm = document.createElement('p'); nm.className = 'dim ed-lutname'; nm.textContent = p0.luts[it.lut.id].name;
      box.append(nm, slider('ed.lutK', it.lut.k, 0, 100, (v, live) => go(COL.setLut(p0, items, id, it.lut.id, v), live), 'lutK'));
    }
    if (it.color || it.filter || it.lut) { const rs = actBtn('ed.colorReset', () => apply(COL.resetColor(P(), items, id))); rs.id = 'edColorReset'; box.append(rs); }
  }

  // Этап 9. Холст (ничего не выбрано): свой размер кадра и фон - чёрный, цвет, размытый клип, картинка
  function canvasFields(box) {
    const p = P();
    // этап 11: у открытого проекта не хватает файлов - выбрать их (узнаются по имени)
    const miss = T.missingSources(p);
    if (miss.length) {
      const n = document.createElement('p'); n.className = 'dim'; n.id = 'edMissing'; n.textContent = t('ed.missingList', { names: miss.join(', ') });
      const b = actBtn('ed.relink', () => $('#edRelinkFile').click()); b.id = 'edRelink';
      box.append(n, b);
    }
    const head = document.createElement('h4');
    head.className = 'ed-sub'; head.textContent = t('ed.canvas');
    box.append(head);
    if (p.aspect === 'custom') {
      const [w, h] = CV.frameSize(p);
      const wi = numIn(w, 2, (v) => apply(T.setAspect(P(), 'custom', [v, CV.frameSize(P())[1]])), { min: CV.SIZE_MIN, max: CV.SIZE_MAX });
      wi.id = 'edCanvasW';
      const hi = numIn(h, 2, (v) => apply(T.setAspect(P(), 'custom', [CV.frameSize(P())[0], v])), { min: CV.SIZE_MIN, max: CV.SIZE_MAX });
      hi.id = 'edCanvasH';
      box.append(field('ed.canvasW', wi), field('ed.canvasH', hi));
    }
    const bg = CV.bgOf(p);
    const kind = bg ? bg.kind : 'black';
    const sel = selIn(kind, CV.BG_KINDS.map((k) => [k, `ed.bg.${k}`]), (v) => {
      if (v === 'image') { $('#edBgFile').click(); return; }
      apply(CV.setBg(P(), v === 'color' ? { kind: 'color', color: bg?.color || CV.BG_COLOR } : v === 'blur' ? { kind: 'blur', blur: 50 } : null));
    });
    sel.id = 'edBg';
    box.append(field('ed.bg', sel));
    if (kind === 'color') box.append(field('ed.bgColor', swatches(bg.color, (c) => apply(CV.setBg(P(), { kind: 'color', color: c })), 'bg')));
    if (kind === 'blur') {
      const p0 = P();
      const s = slider('ed.bgBlur', bg.blur, 1, 100, (v, live) => liveGo(p0)(CV.setBg(p0, { kind: 'blur', blur: v }), live));
      s.dataset.bg = 'blur';
      box.append(s);
    }
    if (kind === 'image') { const n = document.createElement('p'); n.className = 'dim'; n.id = 'edBgName'; n.textContent = bg.name; box.append(n); }
  }
  // Фон под клипом главной дорожки: прямоугольник «покрыть кадр»; размытый - сам клип (кадрирование и поворот те же)
  function drawBackground(g, c, el, sx, sy, sw, sh, W, H, alpha = 1) {
    const bg = CV.bgOf(P());
    if (!bg) return;
    g.save();
    // фон - с прозрачностью перехода, но не клипа: прозрачность клипа - поверх фона, как в экспорте
    g.globalAlpha = alpha; g.globalCompositeOperation = 'source-over';
    if (bg.kind === 'color') { g.fillStyle = bg.color; g.fillRect(0, 0, W, H); g.restore(); return; }
    if (bg.kind === 'image') {
      const m = bg.src && media.get(bg.src);
      if (m) { const r = CV.coverRect(m.el.naturalWidth || 16, m.el.naturalHeight || 9, W, H); try { g.drawImage(m.el, r.x, r.y, r.w, r.h); } catch { /* не готово */ } }
      g.restore();
      return;
    }
    const f = F.fx(c);
    const [cw, ch] = f.rot % 180 ? [sh, sw] : [sw, sh];
    // края размытия не темнеют (за краем у холста пусто, ffmpeg же повторяет крайние точки): покрываем кадр с запасом
    // в три сигмы с каждой стороны - картинка фона крупнее на доли процента, на размытом это не видно
    const m3 = 3 * CV.bgSigma(bg.blur, H);
    const r = CV.coverRect(cw, ch, W + 2 * m3, H + 2 * m3);
    g.beginPath(); g.rect(0, 0, W, H); g.clip();
    g.filter = `blur(${CV.bgSigma(bg.blur, H)}px)`;
    g.translate(W / 2, H / 2);
    g.rotate((f.rot * Math.PI) / 180);
    const [mx, my] = [f.flipH ? -1 : 1, f.flipV ? -1 : 1];   // фон повёрнут и отражён, как клип
    g.scale(mx, my);
    const [dw, dh] = f.rot % 180 ? [r.h, r.w] : [r.w, r.h];
    try { g.drawImage(el, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh); } catch { /* кадр не готов */ }
    g.restore();
  }

  // Этап 8. Звук предмета: эквалайзер, голос, шумоподавление, выравнивание; у музыки ещё метки ритма
  function soundFields(box, items, it) {
    const p0 = P();
    const go = liveGo(p0);
    const s = SND.soundOf(it);
    const head = document.createElement('h4');
    head.className = 'ed-sub'; head.textContent = t('ed.sound');
    box.append(head);
    for (const k of Object.keys(SND.EQ)) {
      const sl = slider(`ed.eq.${k}`, s[k] || 0, -SND.EQ_MAX, SND.EQ_MAX, (v, live) => go(SND.setSound(p0, items, it.id, { [k]: v }), live));
      sl.dataset.eq = k;
      box.append(sl);
    }
    const voice = selIn(s.voice || '', [['', 'ed.voice.none'], ...SND.VOICES.map((v) => [v, `ed.voice.${v}`])], (v) => apply(SND.setSound(P(), items, it.id, { voice: v || null })));
    voice.id = 'edVoice';
    box.append(field('ed.voice', voice));
    const dn = slider('ed.denoise', s.denoise || 0, 0, 100, (v, live) => go(SND.setSound(p0, items, it.id, { denoise: v }), live));
    dn.dataset.eq = 'denoise';
    box.append(dn);
    const row = document.createElement('div');
    row.className = 'ed-acts';
    const nb = actBtn('ed.norm', () => apply(SND.setSound(P(), items, it.id, { norm: !s.norm })));
    nb.id = 'edNorm'; nb.setAttribute('aria-pressed', String(Boolean(s.norm)));
    row.append(nb);
    box.append(row);
    // честно: чего просмотр не играет
    const off = [];
    if (s.voice && !SND.LIVE_VOICES.includes(s.voice)) off.push(t(`ed.voice.${s.voice}`));
    if (s.denoise) off.push(t('ed.denoise'));
    if (s.norm) off.push(t('ed.norm'));
    if (off.length) { const n = document.createElement('p'); n.className = 'dim ed-note'; n.id = 'edSoundNote'; n.textContent = t('ed.soundExportOnly', { list: off.join(', ') }); box.append(n); }
    if (items === 'audio') {
      const r2 = document.createElement('div');
      r2.className = 'ed-acts';
      const bb = actBtn('ed.beats', () => findBeats(it));
      bb.id = 'edBeats';
      r2.append(bb);
      if (it.beats) { const cl = actBtn('ed.beatsClear', () => apply(SND.setBeats(P(), it.id, null))); cl.id = 'edBeatsClear'; r2.append(cl); }
      box.append(r2);
      if (it.beats) { const n = document.createElement('p'); n.className = 'dim'; n.id = 'edBpm'; n.textContent = t('ed.bpm', { n: it.beats.length, bpm: beatBpm(it.beats) }); box.append(n); }
    }
  }
  const beatBpm = (b) => (b.length > 1 ? Math.round((60 * (b.length - 1)) / (b[b.length - 1] - b[0])) : 0);
  // «Разрезать по сценам»: кадры клипа по шкале (шаг 0,25 с, свой невидимый <video>), скачки подписи - смена плана,
  // граница уточняется делением пополам; разрез - одной правкой (Ctrl+Z). Повторное нажатие - стоп.
  let sceneJob = null;
  async function splitScenes(it) {
    const m = media.get(it.src);
    if (!m || sceneJob) return;
    const lay = T.layout(P()).find((x) => x.id === it.id);
    if (!lay) return;
    sceneJob = { id: it.id, p: 0, stop: false };
    renderInspector();
    const el = document.createElement('video');
    el.muted = true; el.preload = 'auto'; el.src = m.url;
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36;
    const cg = cv.getContext('2d', { willReadFrequently: true });
    try {
      await new Promise((r) => { el.onloadeddata = r; el.onerror = r; });
      const sigAt = async (tl) => { await seekTo(el, F.srcAt(it, tl - lay.start)); cg.drawImage(el, 0, 0, 64, 36); return SC.frameSig(cg.getImageData(0, 0, 64, 36).data, 64, 36); };
      const times = SC.sampleTimes(lay.start, lay.end);
      const sigs = [];
      for (const [k, tl] of times.entries()) {
        if (sceneJob.stop) { toast(t('ed.scenesStopped')); return; }
        sigs.push(await sigAt(tl));
        if (k % 8 === 0) { sceneJob.p = k / times.length * 0.9; const b = $('#edScenes'); if (b) b.textContent = t('ed.scenesRun', { p: Math.round(sceneJob.p * 100) }); }
      }
      const cuts = [];
      for (const i of SC.sceneCuts(sigs, times)) {
        let lo = times[i - 1], hi = times[i];
        for (let k = 0; k < 4; k++) [lo, hi] = SC.refineStep(lo, hi, sigs[i - 1], sigs[i], await sigAt((lo + hi) / 2));
        cuts.push(Math.round(hi * 1000) / 1000);
      }
      root.dataset.scenes = cuts.join(',');
      if (!cuts.length) { toast(t('ed.scenesNone')); return; }
      let q = P();
      for (const c of cuts) q = T.splitAt(q, c);
      apply(q);
      toast(t('ed.scenesDone', { n: cuts.length + 1 }));
    } catch { toast(t('ed.scenesNone')); } finally { sceneJob = null; el.removeAttribute('src'); el.load(); renderInspector(); }
  }

  // «Кадр по человеку» (ПК, ИИ офлайн): вертикальный кадр (16:9 -> 9:16), клип заполняет его, камера едет за главным
  // предметом - центр маски U²-Net (u2netp, модель качается при первом нажатии) каждые 0,5 с, путь сглажен; ключи x/y
  // и масштаб - одной правкой (Ctrl+Z).
  // Фон в видео: u2netp (скачать при первом разе), кусок клипа покадрово в главном процессе -> WebM с прозрачностью,
  // клип переходит на копию (K.swapSource), отмена - Ctrl+Z
  let bgJob = null;
  async function cutClipBg(it) {
    const m = media.get(it.src);
    if (!m?.path) { toast(t('ed.bgCutNoPath')); return; }
    const fb = window.formatbox;
    const jid = `bg-${Date.now()}`;
    const show = (text) => { bgJob.text = text; const b = $('#edBgCut'); if (b) b.textContent = text; };
    bgJob = { id: it.id, text: t('ed.bgCutRun', { p: 0 }), stop: () => fb.cancel(jid) };
    renderInspector();
    let off = null;
    try {
      const info = await fb.aiInfo();
      if (info.models?.u2netp?.state !== 'ready') {
        const gid = `${jid}-get`;
        bgJob.stop = () => fb.cancel(gid);
        off = fb.onProgress(({ id, p }) => { if (id === gid) show(t('ed.reframeGet', { p: Math.round(p * 100) })); });
        const r = await fb.aiGet({ id: gid, model: 'u2netp' });
        off(); off = null;
        if (!r.ok) throw new Error(String(r.error || '').split(':')[0] === 'offline' ? 'ai-offline' : r.error);
        bgJob.stop = () => fb.cancel(jid);
      }
      off = fb.onProgress(({ id, p }) => { if (id === jid) show(t('ed.bgCutRun', { p: Math.round(p * 100) })); });
      const r = await fb.aiVideoCut({ id: jid, input: m.path, from: it.in, to: it.out });
      if (!r.ok) throw new Error(r.error);
      const name = `${(it.name || 'video').replace(/\.[^.]+$/, '')}-bg.webm`;
      const key = await loadMedia(new File([await fb.read(r.path)], name, { type: 'video/webm' }), 'video');
      const nm = media.get(key);
      nm.path = r.path;
      const q = K.swapSource(P(), 'overlay', it.id, { src: key, name, dur: nm.dur || (it.out - it.in), hasAudio: it.hasAudio });
      root.dataset.bgCut = `${it.id}|${name}`;
      apply(q);
      toast(t('ed.bgCutDone'));
    } catch (e) {
      const msg = String(e?.message || 'failed');
      root.dataset.bgCutError = msg;
      if (msg !== 'canceled') toast(errorText(t, msg)); else toast(t('ed.bgCutStopped'));
    } finally { off?.(); bgJob = null; renderInspector(); }
  }
  let reframeJob = null;
  async function reframeClip(it) {
    const m = media.get(it.src);
    const lay = T.layout(P()).find((x) => x.id === it.id);
    if (!m || !lay) return;
    const fb = window.formatbox;
    const show = (text) => { reframeJob.text = text; const b = $('#edReframe'); if (b) b.textContent = text; };
    reframeJob = { id: it.id, text: t('ed.reframeRun', { p: 0 }) };
    renderInspector();
    const el = document.createElement('video');
    el.muted = true; el.preload = 'auto';
    const loaded = new Promise((r) => { el.onloadeddata = () => r(true); el.onerror = () => r(false); });
    el.src = m.url;
    let off = null;
    try {
      const info = await fb.aiInfo();
      if (info.models?.u2netp?.state !== 'ready') {
        const gid = `rf-get-${Date.now()}`;
        off = fb.onProgress(({ id, p }) => { if (id === gid) show(t('ed.reframeGet', { p: Math.round(p * 100) })); });
        const r = await fb.aiGet({ id: gid, model: 'u2netp' });
        if (!r.ok) { root.dataset.reframeError = String(r.error || '').split(':')[0]; toast(errorText(t, String(r.error || '').split(':')[0] === 'offline' ? 'ai-offline' : r.error)); return; }
      }
      if (!(await loaded)) throw new Error('unsupported');
      const iw = el.videoWidth || 16, ih = el.videoHeight || 9;
      const cv = document.createElement('canvas'); cv.width = U2_SIZE; cv.height = U2_SIZE;
      const cg = cv.getContext('2d', { willReadFrequently: true });
      const len = lay.end - lay.start, times = [], pts = [];
      for (let tl = 0; tl < len - 1e-6 && times.length < 600; tl += RF.SAMPLE) times.push(Math.round(tl * 1000) / 1000);
      for (const [k, tl] of times.entries()) {
        await seekTo(el, F.srcAt(it, tl));
        cg.drawImage(el, 0, 0, U2_SIZE, U2_SIZE);
        const r = await fb.aiCutout({ id: `rf-${k}`, model: 'u2netp', input: u2Input(cg.getImageData(0, 0, U2_SIZE, U2_SIZE).data, U2_SIZE, U2_SIZE) });
        if (!r.ok) throw new Error(r.error);
        pts.push(RF.maskCenter(u2Mask(r.pred, U2_SIZE, 80, 45), 80, 45));
        show(t('ed.reframeRun', { p: Math.round(((k + 1) / times.length) * 100) }));
      }
      let q = P();
      if (q.aspect === '16:9' || !q.aspect) q = T.setAspect(q, '9:16');
      const [W, H] = CV.frameSize(q);
      const rf = RF.reframe(pts, times, iw, ih, W, H);
      q = KF.setProps(q, 'video', it.id, { scale: rf.scale }, 0);
      for (const k of rf.keys) { q = KF.setKey(q, 'video', it.id, 'x', k.t, k.x); q = KF.setKey(q, 'video', it.id, 'y', k.t, k.y); }
      root.dataset.reframe = `${rf.keys.length}|${rf.scale.toFixed(3)}`;
      root.dataset.reframePts = pts.map((q) => (q ? q.u.toFixed(2) : '-')).join(',');
      apply(q);
      toast(t('ed.reframeDone'));
    } catch (e) { root.dataset.reframeError = String(e?.message || 'failed'); toast(errorText(t, e?.message)); } finally { off?.(); reframeJob = null; el.removeAttribute('src'); el.load(); renderInspector(); }
  }

  async function findBeats(it) {
    const m = media.get(it.src);
    if (!m) return;
    try {
      const ctx = new OfflineAudioContext(1, 1, 44100);
      const buf = await ctx.decodeAudioData(await m.file.arrayBuffer());
      const n = buf.length, mono = new Float32Array(n);
      for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
      const { beats } = SND.detectBeats(mono, buf.sampleRate);
      if (!beats.length) { toast(t('ed.noBeats')); return; }
      apply(SND.setBeats(P(), it.id, beats));
    } catch { toast(t('ed.noBeats')); }
  }

  // Этап 7б. Эффекты клипа главной дорожки: ползунок силы у каждого (0 - выключен), «Убрать эффекты»
  function effectFields(box, it) {
    const p0 = P();
    const go = liveGo(p0);
    const head = document.createElement('h4');
    head.className = 'ed-sub'; head.textContent = t('ed.effects');
    box.append(head);
    const e = FX.effectsOf(it);
    for (const id of FX.EFFECTS) {
      const s = slider(`ed.fx.${id}`, e[id] || 0, 0, 100, (v, live) => go(FX.setEffect(p0, it.id, id, v), live));
      s.dataset.fx = id;
      box.append(s);
    }
    if (FX.hasEffects(it)) { const b = actBtn('ed.fxClear', () => apply(FX.EFFECTS.reduce((q, id) => FX.setEffect(q, it.id, id, 0), P()))); b.id = 'edFxClear'; box.append(b); }
  }

  // Этап 6. Стиль подписи: шаблон, жирный / курсив, выравнивание, место X / Y, обводка, тень, подложка, анимации
  const SWATCHES = ['#ffffff', '#111111', '#ffd60a', '#ff4d6d', '#4cc9f0', '#80ed99', '#b388ff', '#ff9f1c'];
  function swatches(cur, onPick, name) {
    const col = document.createElement('span');
    col.className = 'swatches';
    if (name) col.dataset.sw = name;
    for (const c of SWATCHES) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.style.setProperty('--c', c);
      b.setAttribute('aria-label', c); b.setAttribute('aria-pressed', String(cur === c));
      b.addEventListener('click', () => onPick(c));
      col.append(b);
    }
    return col;
  }
  function textStyleFields(box, it) {
    const id = it.id;
    const s = TX.style(it);
    const up = (patch) => apply(T.updateText(P(), id, patch));
    box.append(field('ed.template', selIn('', [['', 'ed.template.pick'], ...Object.keys(TX.TEMPLATES).map((k) => [k, `ed.template.${k}`])], (v) => { if (v) apply(T.applyTemplate(P(), id, v)); })));
    // начертание и выравнивание - двумя рядами
    const row = document.createElement('div');
    row.className = 'ed-acts';
    const row2 = document.createElement('div');
    row2.className = 'ed-acts ed-align';
    const tg = (r, key, on, fn) => { const b = actBtn(key, fn); b.setAttribute('aria-pressed', String(on)); r.append(b); return b; };
    tg(row, 'ed.bold', s.bold, () => up({ bold: !s.bold }));
    tg(row, 'ed.italic', s.italic, () => up({ italic: !s.italic }));
    for (const a of TX.ALIGNS) tg(row2, `ed.align.${a}`, s.align === a, () => up({ align: a }));
    box.append(row, row2);
    const cy = TX.textCenter(it, canvas.width, canvas.height).cy / canvas.height;
    const px = field('ed.posX', numIn(s.x * 100, 1, (v) => up({ x: v / 100 }), { max: 100 })); px.dataset.prop = 'tx';
    const py = field('ed.posY', numIn(Math.round(cy * 1000) / 10, 1, (v) => up({ y: v / 100 }), { max: 100 })); py.dataset.prop = 'ty';
    box.append(px, py);
    // обводка
    const ol = s.outline;
    box.append(field('ed.outline', swatches(ol?.color, (c) => up({ outline: { color: c, w: ol?.w || 12 } }), 'outline')));
    const ow = field('ed.outlineW', numIn(ol ? ol.w : 0, 1, (v) => up({ outline: v > 0 ? { color: ol?.color || '#000000', w: v } : null }), { max: 40 })); ow.dataset.prop = 'outlineW';
    box.append(ow);
    // тень
    const sh = s.shadow;
    box.append(field('ed.shadow', swatches(sh?.color, (c) => up({ shadow: { ...(sh || { blur: 12, dx: 0, dy: 4 }), color: c } }), 'shadow')));
    if (sh) {
      const sb = field('ed.shadowBlur', numIn(sh.blur, 1, (v) => up({ shadow: { ...sh, blur: v } }), { max: 60 })); sb.dataset.prop = 'shadowBlur';
      box.append(sb, actBtn('ed.shadowOff', () => up({ shadow: null })));
    }
    // подложка
    const bg = s.bg;
    box.append(field('ed.capBg', swatches(bg?.color, (c) => up({ bg: { ...(bg || { alpha: 60, pad: 24, radius: 12 }), color: c } }), 'bg')));
    if (bg) {
      const ba = field('ed.bgAlpha', numIn(bg.alpha, 5, (v) => up({ bg: { ...bg, alpha: v } }), { max: 100 })); ba.dataset.prop = 'bgAlpha';
      box.append(ba, actBtn('ed.bgOff', () => up({ bg: null })));
    }
    // анимации
    for (const side of ['in', 'out']) {
      const a = s.anim[side];
      const list = side === 'in' ? TX.ANIM_IN : TX.ANIM_OUT;
      box.append(field(`ed.anim.${side}`, selIn(a?.type || '', [['', 'ed.anim.none'], ...list.map((k) => [k, `ed.anim.${k}`])], (v) => up({ anim: { [side]: v ? { type: v, d: a?.d ?? TX.ANIM_D } : null } }))));
      if (a) { const d = field('ed.animD', numIn(a.d, 0.1, (v) => up({ anim: { [side]: { ...a, d: v } } }), { min: 0.1, max: 5 })); d.dataset.prop = `anim-${side}`; box.append(d); }
    }
  }

  const SPEED_OPTS = [['0.25', '×0.25'], ['0.5', '×0.5'], ['0.75', '×0.75'], ['1', '×1'], ['1.5', '×1.5'], ['2', '×2'], ['3', '×3'], ['4', '×4']];
  function actBtn(key, fn) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ed-act'; b.textContent = t(key); b.dataset.act = key;
    b.addEventListener('click', fn);
    return b;
  }
  // Свойства дорожки: громкость (не у подписей), скрыть, заглушить, замок, удалить
  function trackInspector(box, tr) {
    const p = P();
    const title = document.createElement('p');
    title.className = 'ed-name';
    title.textContent = trackName(p, tr);
    box.append(title);
    if (tr.kind !== 'text') box.append(field('ed.trackVolume', numIn(tr.volume * 100, 5, (v) => apply(K.setTrack(p, tr.id, { volume: v / 100 })), { max: 200 })));
    const n = tr.kind === 'main' ? p.video.length : p[K.ITEMS_OF[tr.kind]].filter((x) => x.track === tr.id).length;
    const info = document.createElement('p'); info.className = 'dim'; info.textContent = t('ed.trackItems', { n });
    box.append(info);
    const del = actBtn('ed.removeTrack', () => { selTrack = null; apply(K.removeTrack(p, tr.id)); });
    del.id = 'edRemoveTrack';
    del.disabled = K.removeTrack(p, tr.id) === p;
    box.append(del);
  }

  // Del: всё выделенное, видео - со сдвигом звука и подписей за ним (как в CapCut)
  function deleteSel() {
    pruneSel();
    if (!sels.length) return;
    const next = removeSelection(P(), sels);
    // запертое не удаляется и остаётся выбранным (видно, почему не ушло)
    sels = sels.filter((x) => K.isLocked(P(), x.track, x.id));
    apply(next);
  }
  function selectAll() {
    const p = P();
    sels = ['video', 'audio', 'text'].flatMap((track) => p[track].map((x) => ({ track, id: x.id })));
    render();
  }
  function setMagnet(on) {
    magnet = on;
    $('#edMagnet').setAttribute('aria-pressed', String(on));
    root.dataset.magnet = on ? '1' : '0';
  }

  function render() {
    if ($('#edAspect').value !== P().aspect) { $('#edAspect').value = P().aspect; syncSelect($('#edAspect')); }
    $('#edUndo').disabled = !h.past.length;
    $('#edRedo').disabled = !h.future.length;
    $('#edDelete').disabled = !sels.length;
    $('#edSplit').disabled = T.splitAt(P(), time) === P();
    $('#edExport').disabled = exporting || !(T.duration(P()) > 0);
    if (!exporting) $('#edExport').textContent = exportLabel();
    $('#edExportCancel').hidden = !exporting;
    $('#edExportOpts').hidden = exporting;
    $('#edZoomOut').disabled = zoom <= 1;
    $('#edAi').setAttribute('aria-pressed', String(aiShown()));
    renderTimeline();
    renderInspector();
    renderBin();
    draw();
  }

  // ---------- проект и экспорт ----------
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  async function textPng(x) {
    const [W, H] = CV.frameSize(P());
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    drawCaption(c.getContext('2d'), x, W, H);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function doExport() {
    const p = P();
    if (!(T.duration(p) > 0)) { toast(t('ed.nothingToExport')); return; }
    const miss = T.missingSources(p);
    if (miss.length) { toast(t('ed.missing', { names: miss.join(', ') })); return; }
    exporting = true;
    // остановить можно сразу, ещё пока читаются файлы (12.12: щелчок до запуска ffmpeg пропадал)
    exportCtl = new AbortController();
    const signal = exportCtl.signal;
    render();
    try {
      // ПК: родной ffmpeg (быстро, 4K60) - главный процесс сам строит план из проекта
      if (app.platform.editExport) { await nativeExport(p, signal); return; }
      const ext = EO.extOf(exportOpts);
      const res = await webRender(p, exportOpts, signal, (v) => { $('#edExport').textContent = t('ed.exporting', { p: Math.round(v * 100) }); root.dataset.exportProgress = String(v); });
      // сохранение по общему закону имён: «имя-edit.mp4»; браузер - скачивание (или выбранная папка), ПК - рядом
      // с первым клипом или в выбранной папке
      const first = p.video[0] ? media.get(p.video[0].src) : (p.audio[0] ? media.get(p.audio[0].src) : null);
      const pseudo = { name: p.video[0]?.name || p.audio[0]?.name || 'video.mp4', src: first?.path ? { path: first.path } : {} };
      const out = await app.platform.save(pseudo, res.bytes, ext, 'edit');
      const blob = new Blob([res.bytes], { type: EXPORT_MIME[ext] || 'application/octet-stream' });
      if (out.url) download(out.name, blob);
      root.dataset.exported = String(res.bytes.length);
      root.dataset.exportName = out.name;
      if (root.dataset.exportUrl) URL.revokeObjectURL(root.dataset.exportUrl);
      root.dataset.exportUrl = URL.createObjectURL(blob);   // для законов и повторного просмотра
      if (out.url) URL.revokeObjectURL(out.url);
      toast(t('ed.exported', { name: out.name }));
    } catch (e) {
      // сообщение есть всегда (12.12: ошибка без текста давала пустую подсказку)
      const msg = (e && e.message) || String(e || '') || 'ffmpeg-failed';
      if (msg === 'canceled') toast(t('ed.exportCanceled'));
      else toast(errorText(t, msg));
      root.dataset.exportError = msg;
      if (e?.log) root.dataset.exportLog = String(e.log).slice(-2000);
    } finally {
      exporting = false;
      exportCtl = null;
      render();
    }
  }

  // Монтаж в браузере (ffmpeg.wasm): файлы клипов, картинки подписей, LUT -> байты результата. Этап 12 берёт отсюда
  // звук монтажа (WAV) для поиска пауз.
  async function webRender(p, opts, signal, progress) {
    const { ffmpegRun, ffmpegHasAudio } = await import('./ffmpeg-web.js');
    const files = [];
    const names = { video: [], audio: [], text: [] };
    let q = p;
    for (const [i, c] of p.video.entries()) {
      const m = media.get(c.src);
      const ext = (m.file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
      const name = `ed${i}.${ext}`;
      const bytes = new Uint8Array(await m.file.arrayBuffer());
      files.push({ name, bytes });
      names.video.push(name);
      if (c.kind === 'video') { const has = await ffmpegHasAudio({ bytes, ext }); q = { ...q, video: q.video.map((v) => (v.id === c.id ? { ...v, hasAudio: has } : v)) }; }
    }
    const bgi = CV.bgOf(p);
    if (bgi?.kind === 'image' && media.get(bgi.src)) {
      const m = media.get(bgi.src);
      const ext = (m.file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
      files.push({ name: `bg.${ext}`, bytes: new Uint8Array(await m.file.arrayBuffer()) });
      names.bg = `bg.${ext}`;
    }
    names.overlay = [];
    for (const [i, o] of p.overlay.entries()) {
      const m = media.get(o.src);
      const ext = (m.file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
      const name = `ov${i}.${ext}`;
      const bytes = new Uint8Array(await m.file.arrayBuffer());
      files.push({ name, bytes });
      names.overlay.push(name);
      if (o.kind === 'video') { const has = await ffmpegHasAudio({ bytes, ext }); q = { ...q, overlay: q.overlay.map((v) => (v.id === o.id ? { ...v, hasAudio: has } : v)) }; }
    }
    for (const [i, a] of p.audio.entries()) {
      const m = media.get(a.src);
      const ext = (m.file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
      const name = `mu${i}.${ext}`;
      files.push({ name, bytes: new Uint8Array(await m.file.arrayBuffer()) });
      names.audio.push(name);
    }
    for (const [i, x] of p.text.entries()) { const name = `tx${i}.png`; files.push({ name, bytes: await textPng(x) }); names.text.push(name); }
    // LUT клипов - своими файлами с силой клипа (имена знает план)
    for (const f of COL.lutFiles(q)) files.push({ name: f.name, bytes: new TextEncoder().encode(f.text) });
    const ext = EO.extOf(opts);
    const plan = exportPlan(q, names, { output: `edit.${ext}`, ...opts });
    if (signal.aborted) throw new Error('canceled');
    return ffmpegRun(files, plan.args, `edit.${ext}`, { signal, duration: plan.duration, progress });
  }

  // Этап 11. Автосохранение (через секунду тишины после правки) и недавние проекты; пустой редактор предлагает
  // продолжить. Сохранение проекта в файл тоже кладёт его в недавние.
  let projectId = RC.newProjectId();
  let autosaveTimer = null, lastSaved = '';
  const readLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
  const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(autosaveNow, RC.AUTOSAVE_DELAY);
  }
  function autosaveNow() {
    const p = P();
    if (!RC.hasContent(p)) return;
    const json = T.saveProject(p);
    if (json === lastSaved) return;
    lastSaved = json;
    const entry = { id: projectId, name: RC.projectTitle(p), savedAt: Date.now(), json };
    writeLS('fb.autosave', entry);
    writeLS('fb.recent', RC.addRecent(readLS('fb.recent', []), entry));
    root.dataset.autosaved = String(entry.savedAt);
  }
  function renderRecent() {
    const box = $('#edRecent');
    const list = readLS('fb.recent', []).filter((e) => e && e.json);
    box.textContent = '';
    if (!list.length) return;
    const h = document.createElement('p'); h.className = 'dim'; h.textContent = t('ed.recent');
    box.append(h);
    for (const e of list.slice(0, 5)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-recent-item'; b.dataset.id = e.id;
      const when = new Date(e.savedAt);
      b.textContent = `${e.name || t('ed.untitled')} · ${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      b.addEventListener('click', (ev) => { ev.stopPropagation(); openRecent(e); });
      box.append(b);
    }
  }
  async function openRecent(e) {
    try {
      const p = await restoreStickers(T.loadProject(e.json));
      projectId = e.id; lastSaved = e.json;
      sels = []; time = 0;
      apply(p);
      const miss = T.missingSources(p);
      if (miss.length) toast(t('ed.missing', { names: miss.join(', ') }), 6000);
    } catch { toast(t('ed.badProject')); }
  }

  // Этап 10б. Экспорт в ПК-версии: пути файлов (или байты, если пути нет - стикер), картинки подписей, настройки
  // Файлы монтажа для главного процесса: путь (разрешённый) или байты, если пути нет (стикер)
  async function nativeSources(p) {
    const src = async (m) => {
      if (m.path) return m.path;
      const ext = (m.file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
      return { bytes: new Uint8Array(await m.file.arrayBuffer()), ext };
    };
    const sources = { video: [], overlay: [], audio: [], bg: null };
    for (const c of p.video) sources.video.push(await src(media.get(c.src)));
    for (const o of p.overlay) sources.overlay.push(await src(media.get(o.src)));
    for (const a of p.audio) sources.audio.push(await src(media.get(a.src)));
    const bgi = CV.bgOf(p);
    if (bgi?.kind === 'image' && media.get(bgi.src)) sources.bg = await src(media.get(bgi.src));
    return sources;
  }
  async function nativeExport(p, signal) {
    const sources = await nativeSources(p);
    const texts = [];
    for (const x of p.text) texts.push({ bytes: await textPng(x) });
    if (signal.aborted) throw new Error('canceled');
    const res = await app.platform.editExport({ project: T.saveProject(p), sources, texts, opts: exportOpts }, { signal, progress: (v) => { $('#edExport').textContent = t('ed.exporting', { p: Math.round(v * 100) }); root.dataset.exportProgress = String(v); } });
    root.dataset.exported = String(res.bytes);
    root.dataset.exportName = res.name;
    root.dataset.exportPath = res.path;
    toast(t('ed.exported', { name: res.name }));
  }

  // Этап 10. Настройки экспорта: формат, разрешение, кадров в секунду, качество; запоминаются; отмена идущего
  const EXPORT_MIME = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4' };
  const exportLabel = () => `${t('ed.export')} ${exportOpts.format.toUpperCase()}`;
  const exportBox = $('#edExportBox');
  function setExportOpts(patch) {
    exportOpts = EO.cleanOpts({ ...exportOpts, ...patch });
    try { localStorage.setItem('fb.exportOpts', JSON.stringify(exportOpts)); } catch { /* приватный режим */ }
    renderExportBox();
    render();
  }
  function renderExportBox() {
    exportBox.textContent = '';
    const h4 = document.createElement('h4'); h4.className = 'ed-sub'; h4.textContent = t('ed.exportOpts');
    const frame = CV.frameSize(P());
    const audio = EO.isAudioOnly(exportOpts);
    const fmt = selIn(exportOpts.format, EO.FORMATS.map((f) => [f, `ed.fmt.${f}`]), (v) => setExportOpts({ format: v }));
    fmt.id = 'edExportFormat';
    exportBox.append(h4, field('ed.fmt', fmt));
    if (!audio) {
      const res = selIn(String(exportOpts.res), EO.RES.map((r) => [String(r), r === 'project' ? 'ed.res.project' : `ed.res.${r}`]), (v) => setExportOpts({ res: v === 'project' ? v : +v }));
      res.id = 'edExportRes';
      // в подпись варианта - готовый размер
      for (const o of res.options) { const [w, h] = EO.outSize(frame, { ...exportOpts, res: o.value === 'project' ? 'project' : +o.value }); o.textContent += ` - ${w}×${h}`; }
      const fps = selIn(String(exportOpts.fps), EO.FPS.map((f) => [String(f), 'ed.fpsN']), (v) => setExportOpts({ fps: +v }));
      for (const o of fps.options) o.textContent = t('ed.fpsN', { n: o.value });
      fps.id = 'edExportFps';
      exportBox.append(field('ed.res', res), field('ed.fps', fps));
    }
    if (exportOpts.format !== 'wav') {
      const q = selIn(exportOpts.quality, EO.QUALITY.map((k) => [k, `ed.q.${k}`]), (v) => setExportOpts({ quality: v }));
      q.id = 'edExportQuality';
      exportBox.append(field('ed.quality', q));
    }
    const [w, h] = EO.outSize(frame, exportOpts);
    const sum = document.createElement('p'); sum.className = 'dim'; sum.id = 'edExportSum';
    sum.textContent = audio ? t('ed.exportSumAudio', { fmt: exportOpts.format.toUpperCase() }) : t('ed.exportSum', { w, h, fps: EO.outFps(exportOpts), fmt: exportOpts.format.toUpperCase() });
    exportBox.append(sum);
    enhanceAll(exportBox);
  }
  $('#edExportOpts').addEventListener('click', (e) => {
    e.stopPropagation();
    const open = exportBox.hidden;
    if (open) renderExportBox();
    exportBox.hidden = !open;
    $('#edExportOpts').setAttribute('aria-expanded', String(open));
    if (open) {
      const r = $('#edExportOpts').getBoundingClientRect(), bw = exportBox.offsetWidth, bh = exportBox.offsetHeight;
      exportBox.style.left = `${Math.max(8, Math.min(innerWidth - bw - 8, r.right - bw))}px`;
      exportBox.style.top = `${Math.max(8, r.top - bh - 8)}px`;
    }
  });
  document.addEventListener('click', (e) => {
    const path = e.composedPath();
    // списки внутри окна открываются своим всплывающим окном (.dd-pop) - щелчок по ним окно не закрывает
    if (!exportBox.hidden && !path.includes(exportBox) && !path.includes($('#edExportOpts')) && !path.some((n) => n.classList?.contains('dd-pop'))) { exportBox.hidden = true; $('#edExportOpts').setAttribute('aria-expanded', 'false'); }
  });
  $('#edExportCancel').addEventListener('click', () => exportCtl?.abort());
  // Esc закрывает окна стикеров и настроек экспорта, фокус - обратно на их кнопку
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    for (const [box, btn] of [[exportBox, '#edExportOpts'], [stickerBox, '#edAddSticker']]) {
      if (box.hidden || document.querySelector('.dd-pop')) continue;
      box.hidden = true; $(btn).setAttribute('aria-expanded', 'false'); $(btn).focus(); e.stopPropagation();
    }
  }, true);

  // ---------- Этап 12. ИИ офлайн: субтитры из речи (whisper.cpp, ПК), вырезать паузы и «эээ», монтаж по тексту, SRT ----------
  // Панель - в «Свойствах», пока ничего не выбрано (кнопка «ИИ» снимает выбор). Расчёт - в главном процессе (ПК) или
  // ffmpeg.wasm (паузы в браузере); ход и «Остановить» - на кнопке; проект правится одной правкой (отмена - Ctrl+Z).
  const setPref = (k, v) => { aiPref[k] = v; try { localStorage.setItem(`fb.${{ model: 'aiModel', lang: 'aiLang', pause: 'aiPause', pauses: 'aiPauses', fillers: 'aiFillers' }[k]}`, typeof v === 'boolean' ? (v ? '1' : '0') : String(v)); } catch { /* приватный режим */ } };
  async function loadAiInfo() {
    if (!app.platform.whisperInfo) return;
    try { aiInfo = await app.platform.whisperInfo(); } catch { aiInfo = { whisper: null, models: [] }; }
    root.dataset.aiReady = aiInfo.whisper ? '1' : '0';
    if (aiShown()) renderInspector();
  }
  $('#edAi').addEventListener('click', () => {
    if (aiShown()) aiOpen = false;
    else { aiOpen = true; sels = []; selTrack = null; if (!aiInfo) loadAiInfo(); }
    render();
  });
  const aiErr = (e) => { const msg = (e && e.message) || 'ffmpeg-failed'; root.dataset.aiError = msg; toast(msg === 'canceled' ? t('ed.aiCanceled') : errorText(t, msg)); };
  function aiProgress(v) {
    if (!aiJob) return;
    aiJob.p = v;
    const b = root.querySelector(aiJob.kind === 'subs' ? '#edAiSubs' : '#edAiCut');
    if (b) b.textContent = t(aiJob.kind === 'subs' ? 'ed.aiRunning' : 'ed.aiAnalyzing', { p: Math.round(v * 100) });
  }
  async function runAi(kind, fn) {
    if (aiJob) return;
    aiJob = { kind, ctl: new AbortController(), p: 0 };
    renderInspector();
    try { await fn(aiJob.ctl.signal); } catch (e) { aiErr(e); } finally { aiJob = null; render(); }
  }
  // Субтитры: речь всего монтажа -> фразы и слова (время шкалы) -> строки на новой дорожке подписей; речь - в проект
  function runSubs() {
    return runAi('subs', async (signal) => {
      const p = P();
      const res = await app.platform.transcribe({ project: T.saveProject(p), sources: await nativeSources(p), model: aiPref.model || aiInfo.models[0].name, lang: aiPref.lang }, { signal, progress: aiProgress });
      // речь - по раскладке на момент распознавания (если клипы двигали, пока шло, - она сразу «устарела»)
      const sp = SP.setSpeech(p, res).speech;
      const lines = SP.linesOf(sp.segs);
      let q = { ...P(), speech: sp };
      q = SP.addSubtitles(q, lines);
      apply(q);
      root.dataset.aiSubs = String(lines.length);
      toast(lines.length ? t('ed.aiDone', { n: lines.length }) : t('ed.aiNoSpeech'));
    });
  }
  // Тишина монтажа без распознавания: ПК - главный процесс, браузер - звук монтажа через ffmpeg.wasm (WAV)
  async function silencesOf(p, signal) {
    if (app.platform.pauses) return (await app.platform.pauses({ project: T.saveProject(p), sources: await nativeSources(p) }, { signal, progress: aiProgress })).sil;
    const res = await webRender({ ...p, text: [] }, EO.cleanOpts({ format: 'wav' }), signal, aiProgress);
    const ctx = new OfflineAudioContext(1, 1, 44100);
    const buf = await ctx.decodeAudioData(res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.byteLength));
    const n = buf.length, mono = new Float32Array(n);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
    return SP.silences(mono, buf.sampleRate);
  }
  function runCut() {
    return runAi('cut', async (signal) => {
      const p = P();
      const fresh = SP.speechFresh(p);
      const sil = fresh && p.speech.sil.length ? p.speech.sil : (aiPref.pauses ? await silencesOf(p, signal) : []);
      if (P() !== p) { toast(t('ed.aiChanged')); return; }
      const ranges = SP.cutRanges({ sil, segs: fresh ? p.speech.segs : [] }, { pauses: aiPref.pauses, fillers: aiPref.fillers && fresh, min: aiPref.pause }, T.videoDuration(p));
      const { project, removed } = SP.removeRanges(p, ranges);
      root.dataset.aiCut = String(removed.length);
      if (!removed.length) { toast(t('ed.aiCutNone')); return; }
      apply(project);
      toast(t('ed.aiCutDone', { n: removed.length, s: r2(removed.reduce((a, [x, y]) => a + (y - x), 0)) }));
    });
  }
  function cutPhrase(g) {
    const { project, removed } = SP.removeRanges(P(), [SP.phraseRange(g)]);
    if (removed.length) apply(project);
    else toast(t('ed.aiCutNone'));
  }
  function aiInspector(box) {
    const p = P();
    const desk = Boolean(app.platform.transcribe);
    const para = (key, cls = 'dim', vars) => { const e = document.createElement('p'); e.className = cls; e.textContent = t(key, vars); return e; };
    const sub = (key) => { const e = document.createElement('h4'); e.className = 'ed-sub'; e.textContent = t(key); return e; };
    const stop = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ed-act'; b.id = 'edAiStop'; b.textContent = t('ed.aiStop'); b.addEventListener('click', () => aiJob?.ctl.abort()); return b; };
    const busy = (kind) => aiJob && aiJob.kind === kind;
    box.append(para('ed.aiPrivate'));
    // --- речь в текст
    box.append(sub('ed.aiSpeech'));
    let canSubs = false;
    if (!desk) box.append(para('ed.aiWebOnly', 'dim ed-ai-note'));
    else if (!aiInfo) box.append(para('ed.aiLoading'));
    else if (!aiInfo.whisper) {
      box.append(para('ed.aiNoWhisper', 'ed-ai-warn'), para('ed.aiGetWhisper'));
      const a = document.createElement('a');
      a.href = 'https://github.com/ggml-org/whisper.cpp/releases'; a.target = '_blank'; a.rel = 'noopener'; a.className = 'ed-ai-link'; a.textContent = t('ed.aiReleases');
      const pick = actBtn('ed.aiPick', async () => {
        const r = await app.platform.whisperPick();
        aiInfo = { whisper: r.whisper, models: r.models };
        if (r.error) toast(t('ed.aiPickBad'));
        renderInspector();
      });
      pick.id = 'edAiPick';
      box.append(a, pick);
    } else {
      box.append(para('ed.aiWhisper', 'dim', { v: aiInfo.whisper.version }));
      if (!aiInfo.models.length) box.append(para('ed.aiNoModel', 'ed-ai-warn'));
      else {
        if (!aiInfo.models.some((m) => m.name === aiPref.model)) aiPref.model = aiInfo.models[0].name;
        const mb = (n) => `${Math.round(n / 1048576)} MB`;
        const ms = selIn(aiPref.model, [], (v) => setPref('model', v));
        for (const m of aiInfo.models) { const o = document.createElement('option'); o.value = m.name; o.textContent = `${m.name.replace(/^ggml-|\.bin$/gi, '')} · ${mb(m.size)}`; ms.append(o); }
        ms.value = aiPref.model; ms.id = 'edAiModel';
        box.append(field('ed.aiModel', ms));
        canSubs = true;
      }
      const ls = selIn(aiPref.lang, SP.LANGS.map((l) => [l, `ed.lang.${l}`]), (v) => setPref('lang', v));
      ls.id = 'edAiLang';
      box.append(field('ed.aiLang', ls));
    }
    const subs = document.createElement('button');
    subs.type = 'button'; subs.id = 'edAiSubs'; subs.className = 'primary ed-ai-go';
    subs.textContent = busy('subs') ? t('ed.aiRunning', { p: Math.round(aiJob.p * 100) }) : t('ed.aiSubs');
    subs.disabled = !canSubs || !p.video.length || Boolean(aiJob);
    subs.addEventListener('click', runSubs);
    box.append(subs);
    if (busy('subs')) box.append(stop());
    // --- текст речи (монтаж по тексту)
    box.append(sub('ed.aiText'));
    if (!p.speech) box.append(para('ed.aiTextEmpty'));
    else if (!SP.speechFresh(p)) box.append(para('ed.aiStale', 'ed-ai-warn'));
    else {
      box.append(para('ed.aiTextHint'));
      const list = document.createElement('div'); list.className = 'ed-ai-text'; list.id = 'edAiText';
      for (const g of p.speech.segs) {
        const row = document.createElement('div'); row.className = 'ed-phrase';
        if (time >= g.s && time < g.e) row.classList.add('now');
        const go = document.createElement('button'); go.type = 'button'; go.className = 'ed-ph-go';
        const tm = document.createElement('span'); tm.className = 'ed-ph-t'; tm.textContent = fmtT(g.s);
        go.append(tm, document.createTextNode(g.text));
        go.addEventListener('click', () => seek(g.s + 0.001));
        const x = document.createElement('button'); x.type = 'button'; x.className = 'ed-ph-cut icon'; x.textContent = '✕';
        x.title = t('ed.aiCutPhrase'); x.setAttribute('aria-label', `${t('ed.aiCutPhrase')}: ${g.text}`);
        x.disabled = Boolean(aiJob);
        x.addEventListener('click', () => cutPhrase(g));
        row.append(go, x);
        list.append(row);
      }
      box.append(list);
    }
    // --- вырезать лишнее
    box.append(sub('ed.aiCut'));
    const fresh = SP.speechFresh(p);
    const chk = (id, key, on, onSet, disabled = false) => {
      const row = document.createElement('label'); row.className = 'ed-ai-check';
      const c = document.createElement('input'); c.type = 'checkbox'; c.id = id; c.checked = on; c.disabled = disabled;
      c.addEventListener('change', () => { onSet(c.checked); renderInspector(); });
      const sp = document.createElement('span'); sp.textContent = t(key);
      row.append(c, sp);
      return row;
    };
    const pr = chk('edAiPauses', 'ed.aiPauses', aiPref.pauses, (v) => setPref('pauses', v));
    const ps = selIn(String(aiPref.pause), PAUSES.map((v) => [String(v), 'ed.secN']), (v) => setPref('pause', +v));
    // десятичная запятая по языку окна (ru - «0,4 с»)
    for (const o of ps.options) o.textContent = t('ed.secN', { n: document.documentElement.lang === 'ru' ? o.value.replace('.', ',') : o.value });
    ps.id = 'edAiPause';
    pr.append(ps);
    box.append(pr, chk('edAiFillers', 'ed.aiFillers', aiPref.fillers && fresh, (v) => setPref('fillers', v), !fresh));
    if (!fresh) box.append(para('ed.aiFillersHint', 'dim ed-ai-note'));
    const cut = document.createElement('button');
    cut.type = 'button'; cut.id = 'edAiCut'; cut.className = 'ed-act ed-ai-go';
    cut.textContent = busy('cut') ? t('ed.aiAnalyzing', { p: Math.round(aiJob.p * 100) }) : t('ed.aiCutBtn');
    cut.disabled = !p.video.length || Boolean(aiJob) || (!aiPref.pauses && !(aiPref.fillers && fresh));
    cut.addEventListener('click', runCut);
    box.append(cut);
    if (busy('cut')) box.append(stop());
    // --- SRT
    box.append(sub('ed.aiSrt'));
    const row = document.createElement('div'); row.className = 'ed-ai-row';
    const out = actBtn('ed.aiSrtOut', () => {
      const lines = SP.linesOfTrack(P());
      if (!lines.length) { toast(t('ed.aiSrtNone')); return; }
      const base = (P().video[0]?.name || 'subtitles').replace(/\.[^.]+$/, '');
      download(`${base}.srt`, new Blob([SP.toSrt(lines)], { type: 'application/x-subrip' }));
      root.dataset.srtOut = SP.toSrt(lines);
    });
    out.id = 'edAiSrtOut';
    const inp = actBtn('ed.aiSrtIn', () => $('#edSrtFile').click());
    inp.id = 'edAiSrtIn';
    row.append(out, inp);
    box.append(row);
  }
  $('#edSrtFile').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const lines = SP.parseSrt(await f.text());
    if (!lines.length) { toast(t('ed.aiSrtBad')); return; }
    apply(SP.addSubtitles(P(), lines));
    toast(t('ed.aiSrtAdded', { n: lines.length }));
  });

  // ---------- мышь в просмотре ----------
  // Щелчок по картинке выбирает то, что сверху (поверх, потом главный клип); тянуть - место (x, y), колёсико над
  // выбранным - размер. Одна правка в истории на одно перетаскивание.
  function hitAt(px, py) {
    const p = P();
    const [W, H] = [canvas.width, canvas.height];
    const dims = (c) => { const el = media.get(c.src)?.el; return [(el && (el.videoWidth || el.naturalWidth)) || 16, (el && (el.videoHeight || el.naturalHeight)) || 9]; };
    // наклонённый предмет: точку поворачиваем обратно вокруг его центра
    const inside = (r, angle = 0) => {
      const a = (-angle * Math.PI) / 180, cxr = r.x + r.w / 2, cyr = r.y + r.h / 2;
      const qx = cxr + (px - cxr) * Math.cos(a) - (py - cyr) * Math.sin(a), qy = cyr + (px - cxr) * Math.sin(a) + (py - cyr) * Math.cos(a);
      return qx >= r.x && qx <= r.x + r.w && qy >= r.y && qy <= r.y + r.h;
    };
    // подписи сверху всего (этап 6: тянуть мышью)
    for (const x of [...T.textsAt(p, time)].reverse()) if (inside(captionBox(cx, x, W, H))) return { track: 'text', id: x.id };
    for (const { o: o0 } of K.overlaysAt(p, time).reverse()) {
      const o = KF.atTime('overlay', o0, time - o0.start);
      const [iw, ih] = dims(o);
      const f = F.fx(o);
      let cw = iw * (1 - f.crop.l - f.crop.r), ch = ih * (1 - f.crop.t - f.crop.b);
      if (f.rot % 180) [cw, ch] = [ch, cw];
      if (inside(K.overlayRect(o, cw, ch, W, H), f.angle)) return { track: 'overlay', id: o.id };
    }
    const fr = K.trackOf(p, K.MAIN).hidden ? null : T.frameAt(p, Math.min(time, T.videoDuration(p)));
    const a = fr && KF.atTime('video', fr.a, localNow('video', fr.a, p));
    if (a && inside(F.frameRect(a, ...dims(a), W, H), F.fx(a).angle)) return { track: 'video', id: a.id };
    return null;
  }
  const toCanvas = (e) => { const b = canvas.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * canvas.width, ((e.clientY - b.top) / b.height) * canvas.height]; };
  // место и размер в момент отметки; правка мышью - ключ в этот момент, если у свойства есть ключи
  const itemOf = (q, s) => q[s.track].find((x) => x.id === s.id);
  const placeOf = (q, s) => {
    const c = itemOf(q, s);
    if (s.track === 'text') return { x: TX.style(c).x, y: TX.textCenter(c, canvas.width, canvas.height).cy / canvas.height, scale: c.size / 100 };
    const l = localNow(s.track, c, q); return { x: KF.propAt(s.track, c, 'x', l), y: KF.propAt(s.track, c, 'y', l), scale: KF.propAt(s.track, c, 'scale', l) }; };
  const movePlace = (q, s, patch) => (s.track === 'text'
    ? T.updateText(q, s.id, { ...('x' in patch ? { x: patch.x, y: patch.y } : {}), ...('scale' in patch ? { size: Math.round(patch.scale * 100) } : {}) })
    : KF.setProps(q, s.track, s.id, patch, localNow(s.track, itemOf(q, s), q)));
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const [px, py] = toCanvas(e);
    const hit = hitAt(px, py);
    if (!hit) return;
    sels = [hit];
    selTrack = K.itemTrack(P(), hit.track, hit.id)?.id || null;
    if (K.isLocked(P(), hit.track, hit.id)) { render(); return; }
    e.preventDefault();
    const p0 = P();
    const s0 = placeOf(p0, hit);
    let next = p0;
    canvas.setPointerCapture?.(e.pointerId);
    const move = (ev) => {
      const [qx, qy] = toCanvas(ev);
      next = movePlace(p0, hit, { x: s0.x + (qx - px) / canvas.width, y: s0.y + (qy - py) / canvas.height });
      h = { ...h, present: next };
      draw();
    };
    const up = () => {
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      h = { ...h, present: p0 };
      apply(next);
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    render();
  });
  canvas.addEventListener('wheel', (e) => {
    const s = primary();
    if (!s || !['overlay', 'video', 'text'].includes(s.track) || K.isLocked(P(), s.track, s.id)) return;
    const hit = hitAt(...toCanvas(e));
    if (!hit || hit.track !== s.track || hit.id !== s.id) return;
    e.preventDefault();
    const cur = placeOf(P(), s).scale;
    apply(movePlace(P(), s, { scale: Math.round(cur * (e.deltaY < 0 ? 1.05 : 1 / 1.05) * 1000) / 1000 }));
  }, { passive: false });

  // ---------- кнопки и клавиши ----------
  $('#edPlay').addEventListener('click', () => setPlaying(!playingNow()));
  $('#edMagnet').addEventListener('click', () => setMagnet(!magnet));
  $('#edSeek').addEventListener('input', (e) => seek((+e.target.value / 1000) * T.duration(P())));
  $('#edAddMedia').addEventListener('click', () => $('#edFile').click());
  $('#edAddMusic').addEventListener('click', () => $('#edMusic').click());
  $('#edAddOverlay').addEventListener('click', () => $('#edOverlayFile').click());
  $('#edRelinkFile').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  $('#edBgFile').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) { render(); return; }
    try {
      const key = await loadMedia(f, 'image');
      // ПК: путь картинки фона - для экспорта родным ffmpeg
      if (app.platform.desktop && window.formatbox?.pathFor) { try { media.get(key).path = window.formatbox.pathFor(f) || null; } catch { /* без пути - байтами */ } }
      apply(CV.setBg(P(), { kind: 'image', name: f.name, src: key }));
    } catch { toast(`${f.name}: ${t('err.unsupported')}`); }
  });
  // Этап 7в. Стикеры и фигуры: окно выбора (фигуры, смайлы, цвет фигур); выбранный - «поверх» в отметке времени
  let stickerColor = STK.DEFAULT_COLOR;
  const stickerBox = $('#edStickers');
  function renderStickerBox() {
    stickerBox.textContent = '';
    const h4 = document.createElement('h4'); h4.className = 'ed-sub'; h4.textContent = t('ed.stickers');
    const grid = document.createElement('div'); grid.className = 'ed-stk-grid';
    for (const id of STK.STICKERS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-stk'; b.dataset.sticker = id;
      b.setAttribute('aria-label', t(STK.isEmoji(id) ? 'ed.stk.emoji' : `ed.stk.${id}`));
      b.title = b.getAttribute('aria-label');
      const c = stickerCanvas(id, stickerColor, 40); c.setAttribute('aria-hidden', 'true');
      b.append(c);
      b.addEventListener('click', () => { stickerBox.hidden = true; $('#edAddSticker').setAttribute('aria-expanded', 'false'); addSticker(id, stickerColor); });
      grid.append(b);
    }
    const lab = document.createElement('p'); lab.className = 'dim ed-stk-lab'; lab.textContent = t('ed.stickerColor');
    stickerBox.append(h4, lab, swatches(stickerColor, (c) => { stickerColor = c; renderStickerBox(); }, 'stickerPick'), grid);
  }
  $('#edAddSticker').addEventListener('click', (e) => {
    e.stopPropagation();
    const open = stickerBox.hidden;
    if (open) renderStickerBox();
    stickerBox.hidden = !open;
    if (open) {
      // над кнопкой (панель внизу окна), не за краем окна
      const r = $('#edAddSticker').getBoundingClientRect(), bw = stickerBox.offsetWidth, bh = stickerBox.offsetHeight;
      stickerBox.style.left = `${Math.max(8, Math.min(innerWidth - bw - 8, r.left))}px`;
      stickerBox.style.top = `${Math.max(8, r.top - bh - 8)}px`;
    }
    $('#edAddSticker').setAttribute('aria-expanded', String(open));
  });
  // путь события, а не e.target: образец цвета перерисовывает окно, и к этому моменту его кнопки уже нет в документе
  document.addEventListener('click', (e) => { const path = e.composedPath(); if (!stickerBox.hidden && !path.includes(stickerBox) && !path.includes($('#edAddSticker'))) { stickerBox.hidden = true; $('#edAddSticker').setAttribute('aria-expanded', 'false'); } });
  $('#edOverlayFile').addEventListener('change', (e) => { addFiles([...e.target.files], { overlay: true }); e.target.value = ''; });
  $('#edAddText').addEventListener('click', () => {
    const next = T.addText(P(), { text: t('ed.newText'), start: time, end: time + 3 });
    sels = [{ track: 'text', id: next.text[next.text.length - 1].id }];
    apply(next);
    $('#edTextInput')?.focus();
  });
  $('#edFile').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  $('#edMusic').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  $('#edSplit').addEventListener('click', () => apply(T.splitAt(P(), time)));
  $('#edDelete').addEventListener('click', deleteSel);
  $('#edUndo').addEventListener('click', () => { h = T.undo(h); pruneSel(); render(); });
  $('#edRedo').addEventListener('click', () => { h = T.redo(h); pruneSel(); render(); });
  // пустой проект: формат кадра карточками (YouTube, TikTok/Reels, квадрат, пост) и главные действия
  for (const f of root.querySelectorAll('.ed-fmt')) f.addEventListener('click', (e) => { e.stopPropagation(); const sel = $('#edAspect'); sel.value = f.dataset.aspect; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  $('#edAdd2').addEventListener('click', (e) => { e.stopPropagation(); $('#edAddMedia').click(); });
  $('#edOpen2').addEventListener('click', (e) => { e.stopPropagation(); $('#edOpen').click(); });
  $('#edAspect').addEventListener('change', (e) => { apply(T.setAspect(P(), e.target.value)); if (e.target.value === 'custom') { sels = []; render(); } });
  enhanceSelect($('#edAspect'));
  $('#edSave').addEventListener('click', () => { download('project.fbproj', new Blob([T.saveProject(P())], { type: 'application/json' })); autosaveNow(); toast(t('ed.saved')); });
  $('#edOpen').addEventListener('click', () => $('#edProj').click());
  $('#edProj').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const p = await restoreStickers(T.loadProject(await f.text()));
      projectId = RC.newProjectId(); lastSaved = '';
      sels = []; time = 0;
      apply(p);
      const miss = T.missingSources(p);
      if (miss.length) toast(t('ed.missing', { names: miss.join(', ') }), 6000);
    } catch { toast(t('ed.badProject')); }
  });
  $('#edExport').addEventListener('click', doExport);
  // LUT .cube - выбранному клипу (главному или «поверх»); битый файл - сообщение, проект не меняется
  $('#edLutFile').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    const s = primary();
    if (!f || !s || !['video', 'overlay'].includes(s.track)) return;
    try {
      const { project, id } = COL.addLut(P(), f.name, await f.text());
      apply(COL.setLut(project, s.track, s.id, id, 100));
    } catch { toast(t('ed.badLut')); }
  });
  $('#edRuler').addEventListener('pointerdown', (e) => seek((e.clientX - $('#edRuler').getBoundingClientRect().left) / pxPerSec()));
  $('#edZoomIn').addEventListener('click', () => setZoom(zoom * 1.6));
  $('#edZoomOut').addEventListener('click', () => setZoom(zoom / 1.6));
  root.querySelector('.ed-scroll').addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.25 : 0.8)); } }, { passive: false });
  wireHbar();
  wireSplit();
  root.addEventListener('dragover', (e) => e.preventDefault());
  root.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation();
    for (const l of root.querySelectorAll('.ed-lane.drop')) l.classList.remove('drop');
    const key = e.dataTransfer?.getData(MB_MIME);
    if (key) {
      const lane = e.target.closest?.('.ed-lane');
      if (lane) addFromBin(key, lane.dataset.kind, e.clientX - lane.getBoundingClientRect().left, lane.dataset.tid);
      else if (e.target.closest?.('.ed-timeline, .ed-stage')) addFromBin(key);
      return;
    }
    if (e.dataTransfer?.files?.length) addFiles([...e.dataTransfer.files]);
  });
  // перетаскивание из «Медиа»: дорожка под курсором подсвечена
  root.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types?.includes(MB_MIME)) return;
    const lane = e.target.closest?.('.ed-lane');
    for (const l of root.querySelectorAll('.ed-lane.drop')) if (l !== lane) l.classList.remove('drop');
    lane?.classList.add('drop');
  });
  root.addEventListener('dragend', () => { for (const l of root.querySelectorAll('.ed-lane.drop')) l.classList.remove('drop'); });
  // «Медиа»: импорт, отбор по виду, файлы, брошенные на саму панель, - только в «Медиа»
  $('#edBinImport').addEventListener('click', () => {
    if (app.platform.desktop && window.formatbox?.pickFiles) { window.formatbox.pickFiles().then((fs) => { if (fs.length) importToBin(fs); }); return; }
    $('#edBinFile').click();
  });
  $('#edBinFile').addEventListener('change', (e) => { importToBin([...e.target.files]); e.target.value = ''; });
  for (const b of root.querySelectorAll('#edBinKinds [data-kind]')) b.addEventListener('click', () => { binKind = b.dataset.kind; renderBin(true); });
  $('#edBin').addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); $('#edBin').classList.add('drop'); } });
  $('#edBin').addEventListener('dragleave', (e) => { if (!$('#edBin').contains(e.relatedTarget)) $('#edBin').classList.remove('drop'); });
  $('#edBin').addEventListener('drop', (e) => {
    $('#edBin').classList.remove('drop');
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault(); e.stopPropagation();
    importToBin([...e.dataTransfer.files]);
  });
  // Клавиши - одна таблица в ядре (core/strip.js KEYS, она же в справке); здесь только что делает каждое действие
  const ACTIONS = {
    play: () => setPlaying(!playingNow()),
    'shuttle-j': () => setRate(shuttle(rate, 'j')), 'shuttle-k': () => setRate(shuttle(rate, 'k')), 'shuttle-l': () => setRate(shuttle(rate, 'l')),
    split: () => apply(T.splitAt(P(), time)),
    delete: () => deleteSel(),
    undo: () => $('#edUndo').click(), redo: () => $('#edRedo').click(),
    'select-all': () => selectAll(), 'select-none': () => { sels = []; render(); },
    magnet: () => setMagnet(!magnet),
    'step-back': () => seek(time - 0.1), 'step-fwd': () => seek(time + 0.1),
    'jump-back': () => seek(time - 1), 'jump-fwd': () => seek(time + 1),
    start: () => seek(0), end: () => seek(T.duration(P())),
    'zoom-in': () => setZoom(zoom * 1.6), 'zoom-out': () => setZoom(zoom / 1.6),
    save: () => $('#edSave').click(),
  };
  addEventListener('keydown', (e) => {
    if (root.closest('[hidden]') || app.view !== 'editor' || e.target.closest?.('input, textarea, select')) return;
    const act = keyAction(e);
    if (!act) return;
    e.preventDefault();
    ACTIONS[act]();
  });
  addEventListener('resize', () => { if (!root.closest('[hidden]')) render(); });

  function relabel() {
    for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
    for (const el of root.querySelectorAll('[data-tt]')) { el.title = t(el.dataset.tt); el.setAttribute('aria-label', el.title); }
    setRate(rate);
    binSig = '';
    render();
  }

  return {
    addFiles,
    // из «Инструментов»: выбранные в очереди видео - сразу на дорожку
    addJobs: (jobs) => addFiles(jobs.map((j) => ({ name: j.name, path: j.src.path || null, file: j.src.file || null }))),
    show: () => render(),
    hide: () => setPlaying(false),
    relabel,
    draw: () => draw(),
    // для законов
    get project() { return P(); },
    get history() { return h; },
    get time() { return time; },
    get bin() { return binMeta(); },
    importToBin,
    set time(v) { seek(v); },
    select: (track, id, add = false) => { sels = toggleSelect(sels, { track, id }, add); render(); },
    get selection() { return sels.map((s) => ({ ...s })); },
    get selectedTrack() { return selTrack; },
    selectTrack: (id) => { selTrack = id; sels = []; render(); },
    get rate() { return rate; },
    get magnet() { return magnet; },
    pxPerSec: () => pxPerSec(),
    wave: (src) => { const w = waves.get(src); return w && w !== 'wait' ? Math.max(...w.pk) : w === null ? 0 : -1; },
    get media() { return [...media.keys()]; },
    audioLevel: (src) => (audioEls.get(src) ? audioEls.get(src).volume : null),
    // звук просмотра предмета: узлы WebAudio по порядку и их общий отклик (дБ) на частотах hz
    soundPreview: (items, id, hz = []) => {
      const it = P()[items].find((x) => x.id === id);
      const el = it && soundEl(items, it);
      const gr = el && liveSound(el, it);
      if (!gr) return null;
      const f = new Float32Array(hz), mag = new Float32Array(hz.length), ph = new Float32Array(hz.length);
      const db = hz.map(() => 0);
      for (const n of gr.chain) { n.getFrequencyResponse(f, mag, ph); for (let i = 0; i < hz.length; i++) db[i] += 20 * Math.log10(mag[i]); }
      return { nodes: gr.chain.map((n) => ({ type: n.type, f: n.frequency.value, q: n.Q.value, g: n.gain.value })), db, echo: gr.echo ? { dry: gr.dry.gain.value, wet: gr.wet.gain.value, delay: gr.delay.delayTime.value } : null };
    },
    exportPlanNow: () => exportPlan(P(), { video: P().video.map((c, i) => `ed${i}`), overlay: P().overlay.map((o, i) => `ov${i}`), audio: P().audio.map((a, i) => `mu${i}`), text: P().text.map((x, i) => `tx${i}.png`) }),
    doExport,
    // этап 12: речь как от whisper (законы окна без программы распознавания)
    setSpeech: (sp) => apply(SP.setSpeech(P(), sp)),
    // из «Инструментов»: «Субтитры из речи» - панель ИИ сразу открыта
    openAi: () => { aiOpen = true; sels = []; selTrack = null; if (!aiInfo) loadAiInfo(); render(); },
    get aiShown() { return aiShown(); },
  };
}
