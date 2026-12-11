// Видеоредактор: окно поверх ядра core/timeline.js. Предпросмотр - холст (тот же расчёт кадра, что и в плане
// экспорта), дорожки Видео / Звук / Текст, свойства выбранного, отмена и повтор, проект в файл, экспорт MP4.
import * as T from '../core/timeline.js';
import { exportPlan } from '../core/editplan.js';
import { enhanceAll } from './picker.js';

const FONT_CSS = { sans: 'system-ui, "Segoe UI", sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: 'Consolas, "Courier New", monospace', round: '"Arial Rounded MT Bold", "Trebuchet MS", sans-serif' };
const fmtT = (s) => { const m = Math.floor(s / 60); const r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`; };
const r2 = (v) => Math.round(v * 100) / 100;

// Подпись в кадре: одна функция для предпросмотра и для PNG экспорта (вид совпадает)
export function drawCaption(cx, x, W, H) {
  const px = x.size * (H / 720);
  cx.save();
  cx.font = `700 ${px}px ${FONT_CSS[x.font] || FONT_CSS.sans}`;
  cx.textAlign = 'center';
  cx.textBaseline = 'middle';
  const lines = String(x.text).split('\n');
  const lh = px * 1.2;
  const blockH = lh * lines.length;
  const y0 = x.pos === 'top' ? H * 0.08 + lh / 2 : x.pos === 'center' ? H / 2 - blockH / 2 + lh / 2 : H * 0.92 - blockH + lh / 2;
  cx.lineJoin = 'round';
  cx.lineWidth = Math.max(2, px * 0.12);
  cx.strokeStyle = 'rgba(0,0,0,0.75)';
  cx.fillStyle = x.color;
  lines.forEach((l, i) => { cx.strokeText(l, W / 2, y0 + i * lh); cx.fillText(l, W / 2, y0 + i * lh); });
  cx.restore();
}

export function createEditor(root, { app, t, toast }) {
  let h = T.createHistory(T.newProject());
  let time = 0;
  let playing = false;
  let sel = null;               // { track: 'video'|'audio'|'text', id }
  let raf = 0;
  let last = 0;
  let exporting = false;
  const media = new Map();      // ключ -> { file, url, kind, el, dur }
  let mediaSeq = 0;
  const P = () => h.present;
  const $ = (s) => root.querySelector(s);

  root.innerHTML = `
    <div class="ed-top">
      <div class="ed-stage surface">
        <div class="ed-screen"><canvas id="edCanvas" width="1280" height="720"></canvas>
          <div class="ed-empty" id="edEmpty"><b data-t="ed.empty"></b><span class="dim" data-t="ed.emptyHint"></span></div></div>
        <div class="ed-transport">
          <button type="button" id="edPlay" class="icon play" aria-label=""><svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor"/></svg></button>
          <span id="edTime" class="ed-time"></span>
          <input type="range" id="edSeek" min="0" max="1000" value="0" step="1">
        </div>
      </div>
      <aside class="ed-insp surface" id="edInsp" aria-live="polite"></aside>
    </div>
    <div class="ed-bar surface">
      <button type="button" id="edAddMedia" class="primary">+ <span data-t="ed.addMedia"></span></button>
      <button type="button" id="edAddMusic">+ <span data-t="ed.addMusic"></span></button>
      <button type="button" id="edAddText">+ <span data-t="ed.addText"></span></button>
      <span class="sep"></span>
      <button type="button" id="edSplit" data-t="ed.split"></button>
      <button type="button" id="edDelete" data-t="ed.delete"></button>
      <button type="button" id="edUndo" class="icon" data-tt="ed.undo">↶</button>
      <button type="button" id="edRedo" class="icon" data-tt="ed.redo">↷</button>
      <span class="sep"></span>
      <span class="ed-aspect"><span class="dim" data-t="ed.aspect"></span><span class="seg" id="edAspect" role="group"><button type="button" data-a="16:9">16:9</button><button type="button" data-a="9:16">9:16</button><button type="button" data-a="1:1">1:1</button></span></span>
      <span class="ed-zoom"><button type="button" id="edZoomOut" class="icon" data-tt="ed.zoomOut">−</button><button type="button" id="edZoomIn" class="icon" data-tt="ed.zoomIn">+</button></span>
      <span class="ed-proj">
        <button type="button" id="edOpen" data-t="ed.open" data-tt="ed.openTip"></button>
        <button type="button" id="edSave" data-t="ed.save" data-tt="ed.saveTip"></button>
        <button type="button" id="edExport" class="primary" data-t="ed.export"></button>
      </span>
    </div>
    <div class="ed-timeline surface ed-tl" id="edTimeline">
      <div class="ed-labels"><span data-t="ed.trackVideo"></span><span data-t="ed.trackAudio"></span><span data-t="ed.trackText"></span></div>
      <div class="ed-scroll"><div class="ed-inner" id="edInner">
        <div class="ed-ruler" id="edRuler"></div>
        <div class="ed-lane" id="laneVideo" data-track="video"></div>
        <div class="ed-lane short" id="laneAudio" data-track="audio"></div>
        <div class="ed-lane short" id="laneText" data-track="text"></div>
        <div class="ed-playhead" id="edHead"></div>
      </div></div>
    </div>
    <input type="file" id="edFile" accept="video/*,image/*" multiple hidden>
    <input type="file" id="edMusic" accept="audio/*" multiple hidden>
    <input type="file" id="edProj" accept=".fbproj,.json,application/json" hidden>`;

  const canvas = $('#edCanvas');
  const cx = canvas.getContext('2d');

  // ---------- правки через историю ----------
  function apply(next) {
    h = T.commit(h, next);
    if (sel && !findSel()) sel = null;
    time = Math.min(time, T.duration(P()));
    render();
  }
  const findSel = () => sel && P()[sel.track].find((x) => x.id === sel.id);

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
        el.onseeked = () => { if (!playing) draw(); };
        resolve(key);
      };
      el.onerror = () => reject(new Error('unsupported'));
    });
  }

  async function addFiles(list) {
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
        if (missing) { p = T.attachSource(p, file.name, key); continue; }
        if (kind === 'audio') p = T.addAudio(p, { src: key, name: file.name, dur: media.get(key).dur, start: 0 });
        else p = T.addClip(p, { src: key, name: file.name, kind, dur: media.get(key).dur });
      } catch { toast(`${file.name}: ${t('err.unsupported')}`); }
    }
    apply(p);
  }

  // ---------- кадр ----------
  function size() {
    const [w, hh] = T.ASPECTS[P().aspect];
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
    root.querySelector('.ed-screen').style.aspectRatio = `${w} / ${hh}`;
    return [w, hh];
  }

  function drawMedia(clip, srcT, alpha = 1, dx = 0) {
    const m = media.get(clip.src);
    const [W, H] = [canvas.width, canvas.height];
    if (!m) { cx.fillStyle = '#222'; cx.globalAlpha = alpha; cx.fillRect(dx, 0, W, H); cx.globalAlpha = 1; return; }
    const el = m.el;
    if (m.kind === 'video' && !playing && Math.abs(el.currentTime - srcT) > 0.04) { try { el.currentTime = srcT; } catch { /* ещё не готов */ } }
    const iw = el.videoWidth || el.naturalWidth || W, ih = el.videoHeight || el.naturalHeight || H;
    const k = Math.min(W / iw, H / ih);
    const w = iw * k, hh = ih * k;
    cx.globalAlpha = alpha;
    try { cx.drawImage(el, dx + (W - w) / 2, (H - hh) / 2, w, hh); } catch { /* кадр ещё не декодирован */ }
    cx.globalAlpha = 1;
  }

  function draw() {
    const [W, H] = size();
    cx.fillStyle = '#000';
    cx.fillRect(0, 0, W, H);
    const p = P();
    const f = T.frameAt(p, Math.min(time, T.videoDuration(p)));
    if (f) {
      if (f.b && f.type === 'slide') { drawMedia(f.a, f.aT, 1, -f.mix * W); drawMedia(f.b, f.bT, 1, (1 - f.mix) * W); }
      else { drawMedia(f.a, f.aT); if (f.b) drawMedia(f.b, f.bT, f.mix); }
    }
    for (const x of T.textsAt(p, time)) drawCaption(cx, x, W, H);
    $('#edEmpty').hidden = p.video.length + p.audio.length + p.text.length > 0;
    const d = T.duration(p);
    $('#edTime').textContent = `${fmtT(time)} / ${fmtT(d)}`;
    $('#edSeek').value = d ? Math.round((time / d) * 1000) : 0;
    placeHead();
  }

  // ---------- воспроизведение ----------
  function syncMedia() {
    const p = P();
    const f = T.frameAt(p, time);
    const active = new Set();
    if (f && playing) {
      const m = media.get(f.a.src);
      if (m && m.kind === 'video') {
        active.add(m.el);
        m.el.playbackRate = f.a.speed;
        m.el.volume = Math.min(1, f.a.volume ?? 1);
        if (Math.abs(m.el.currentTime - f.aT) > 0.3) m.el.currentTime = f.aT;
        if (m.el.paused) m.el.play().catch(() => {});
      }
    }
    for (const a of p.audio) {
      const m = media.get(a.src);
      if (!m) continue;
      const g = T.audioGain(a, time);
      const local = time - a.start;
      if (playing && local >= 0 && local < a.out - a.in) {
        active.add(m.el);
        m.el.volume = Math.min(1, g);
        if (Math.abs(m.el.currentTime - (a.in + local)) > 0.3) m.el.currentTime = a.in + local;
        if (m.el.paused) m.el.play().catch(() => {});
      }
    }
    for (const m of media.values()) if (m.el.pause && !active.has(m.el) && !m.el.paused) m.el.pause();
  }

  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    const d = T.duration(P());
    if (time >= d) { time = d; setPlaying(false); }
    syncMedia();
    draw();
    if (playing) raf = requestAnimationFrame(tick);
  }

  function setPlaying(on) {
    playing = on && T.duration(P()) > 0;
    if (playing && time >= T.duration(P()) - 0.01) time = 0;
    cancelAnimationFrame(raf);
    if (playing) { last = performance.now(); raf = requestAnimationFrame(tick); }
    syncMedia();
    const b = $('#edPlay');
    b.innerHTML = playing ? '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/></svg>' : '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor"/></svg>';
    b.setAttribute('aria-label', t(playing ? 'ed.pause' : 'ed.play'));
    b.title = b.getAttribute('aria-label');
  }

  function seek(s) { time = Math.max(0, Math.min(T.duration(P()), s)); if (playing) syncMedia(); draw(); }

  // ---------- таймлайн ----------
  // масштаб: 1 - всё видно целиком; «+» и Ctrl+колёсико - крупнее, дорожки листаются вбок
  let zoom = 1;
  const pxPerSec = () => { const sc = root.querySelector('.ed-scroll'); return ((sc.clientWidth || 600) / Math.max(10, T.duration(P()) * 1.1)) * zoom; };
  function placeHead() {
    $('#edHead').style.left = `${time * pxPerSec()}px`;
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
    b.className = `ed-clip ${track} ${cls}${sel && sel.track === track && sel.id === id ? ' sel' : ''}`;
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

  function renderTimeline() {
    const p = P();
    const k = pxPerSec();
    const lay = T.layout(p);
    const lv = $('#laneVideo'), la = $('#laneAudio'), lt = $('#laneText');
    lv.innerHTML = ''; la.innerHTML = ''; lt.innerHTML = '';
    p.video.forEach((c, i) => {
      const b = block(lv, { id: c.id, track: 'video', start: lay[i].start, len: lay[i].len, label: `${c.name || '?'}${c.speed !== 1 ? ` ×${c.speed}` : ''}`, cls: c.kind });
      if (lay[i].overlap > 0) { const ov = document.createElement('span'); ov.className = 'ov'; ov.style.width = `${lay[i].overlap * k}px`; b.append(ov); }
    });
    for (const a of p.audio) block(la, { id: a.id, track: 'audio', start: a.start, len: a.out - a.in, label: a.name || '♪' });
    for (const x of p.text) block(lt, { id: x.id, track: 'text', start: x.start, len: x.end - x.start, label: x.text || '…' });
    const ruler = $('#edRuler');
    ruler.innerHTML = '';
    const total = Math.max(10, T.duration(p) * 1.1);
    $('#edInner').style.width = `${Math.max(root.querySelector('.ed-scroll').clientWidth, total * k)}px`;
    // шаг меток: не теснее 56 px
    const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((x) => x * k >= 64) || 600;
    for (let s = 0; s <= total; s += step) { const m = document.createElement('span'); m.style.left = `${s * k}px`; m.textContent = fmtT(s).replace(/\.0$/, ''); ruler.append(m); }
  }

  // Перетаскивание: тело клипа видео - порядок, края - обрезка; звук и текст - место, края текста - время
  function dragStart(e, track, id, el) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    sel = { track, id };
    const edge = e.target.classList.contains('h') ? (e.target.classList.contains('l') ? 'l' : 'r') : null;
    const k = pxPerSec();
    const x0 = e.clientX;
    const p0 = P();
    let next = p0;
    el.setPointerCapture?.(e.pointerId);
    const move = (ev) => {
      const ds = (ev.clientX - x0) / k;
      if (track === 'video') {
        const c = p0.video.find((v) => v.id === id);
        if (edge === 'l') next = T.trimClip(p0, id, c.in + ds * c.speed, c.out);
        else if (edge === 'r') next = T.trimClip(p0, id, c.in, c.out + ds * c.speed);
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
        next = T.updateAudio(p0, id, { start: a.start + ds });
      } else {
        const x = p0.text.find((v) => v.id === id);
        if (edge === 'l') next = T.updateText(p0, id, { start: Math.min(x.end - T.MIN_LEN, x.start + ds) });
        else if (edge === 'r') next = T.updateText(p0, id, { end: x.end + ds });
        else next = T.updateText(p0, id, { start: x.start + ds, end: x.end + ds });
      }
      if (track !== 'video' || edge) { h = { ...h, present: next }; renderTimeline(); draw(); }
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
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
    box.innerHTML = `<h3>${t('ed.inspector')}</h3>`;
    const it = findSel();
    if (!it) { const p = document.createElement('p'); p.className = 'dim'; p.textContent = t('ed.nothing'); box.append(p); return; }
    const p = P();
    const id = it.id;
    const title = document.createElement('p');
    title.className = 'ed-name';
    title.textContent = it.name || it.text || '';
    box.append(title);
    if (sel.track === 'video') {
      if (it.kind === 'image') box.append(field('ed.len', numIn(it.out - it.in, 0.1, (v) => apply(T.trimClip(p, id, it.in, it.in + v)), { min: T.MIN_LEN })));
      else {
        box.append(field('ed.in', numIn(it.in, 0.1, (v) => apply(T.trimClip(p, id, v, it.out)), { max: it.dur })));
        box.append(field('ed.out', numIn(it.out, 0.1, (v) => apply(T.trimClip(p, id, it.in, v)), { max: it.dur })));
        box.append(field('ed.volume', numIn((it.volume ?? 1) * 100, 5, (v) => apply(T.setClipVolume(p, id, v / 100)), { max: 200 })));
      }
      box.append(field('ed.speed', selIn(String(it.speed), [['0.25', '×0.25'], ['0.5', '×0.5'], ['0.75', '×0.75'], ['1', '×1'], ['1.5', '×1.5'], ['2', '×2'], ['3', '×3'], ['4', '×4']].map(([v, l]) => [v, l]), (v) => apply(T.setSpeed(p, id, +v)))));
      if (p.video[0].id !== id) {
        box.append(field('ed.trans', selIn(it.trans?.type || '', [['', 'ed.trans.none'], ['fade', 'ed.trans.fade'], ['slide', 'ed.trans.slide']], (v) => apply(T.setTransition(p, id, v, it.trans?.dur ?? 0.5)))));
        if (it.trans) box.append(field('ed.transDur', numIn(it.trans.dur, 0.1, (v) => apply(T.setTransition(p, id, it.trans.type, v)), { min: 0.1, max: T.TRANS_MAX })));
      }
    } else if (sel.track === 'audio') {
      box.append(field('ed.start', numIn(it.start, 0.1, (v) => apply(T.updateAudio(p, id, { start: v })))));
      box.append(field('ed.in', numIn(it.in, 0.1, (v) => apply(T.updateAudio(p, id, { in: v, out: it.out })), { max: it.dur })));
      box.append(field('ed.out', numIn(it.out, 0.1, (v) => apply(T.updateAudio(p, id, { in: it.in, out: v })), { max: it.dur })));
      box.append(field('ed.volume', numIn(it.volume * 100, 5, (v) => apply(T.updateAudio(p, id, { volume: v / 100 })), { max: 200 })));
      box.append(field('ed.fadeIn', numIn(it.fadeIn, 0.1, (v) => apply(T.updateAudio(p, id, { fadeIn: v })))));
      box.append(field('ed.fadeOut', numIn(it.fadeOut, 0.1, (v) => apply(T.updateAudio(p, id, { fadeOut: v })))));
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
    }
    enhanceAll(box);
  }

  function deleteSel() {
    const it = findSel();
    if (!it) return;
    const p = P();
    const next = sel.track === 'video' ? T.removeClip(p, it.id) : sel.track === 'audio' ? T.removeAudio(p, it.id) : T.removeText(p, it.id);
    sel = null;
    apply(next);
  }

  function render() {
    for (const b of root.querySelectorAll('#edAspect button')) b.setAttribute('aria-pressed', String(b.dataset.a === P().aspect));
    $('#edUndo').disabled = !h.past.length;
    $('#edRedo').disabled = !h.future.length;
    $('#edDelete').disabled = !findSel();
    $('#edSplit').disabled = T.splitAt(P(), time) === P();
    $('#edExport').disabled = exporting || !(T.duration(P()) > 0);
    $('#edZoomOut').disabled = zoom <= 1;
    renderTimeline();
    renderInspector();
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
    const [W, H] = T.ASPECTS[P().aspect];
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
    render();
    try {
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
      for (const [i, a] of p.audio.entries()) {
        const m = media.get(a.src);
        const ext = (m.file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
        const name = `mu${i}.${ext}`;
        files.push({ name, bytes: new Uint8Array(await m.file.arrayBuffer()) });
        names.audio.push(name);
      }
      for (const [i, x] of p.text.entries()) { const name = `tx${i}.png`; files.push({ name, bytes: await textPng(x) }); names.text.push(name); }
      const plan = exportPlan(q, names, { output: 'edit.mp4' });
      const res = await ffmpegRun(files, plan.args, 'edit.mp4', { duration: plan.duration, progress: (v) => { $('#edExport').textContent = t('ed.exporting', { p: Math.round(v * 100) }); } });
      // сохранение по общему закону имён: «имя-edit.mp4»; браузер - скачивание (или выбранная папка), ПК - рядом
      // с первым клипом или в выбранной папке
      const first = p.video[0] ? media.get(p.video[0].src) : (p.audio[0] ? media.get(p.audio[0].src) : null);
      const pseudo = { name: p.video[0]?.name || p.audio[0]?.name || 'video.mp4', src: first?.path ? { path: first.path } : {} };
      const out = await app.platform.save(pseudo, res.bytes, 'mp4', 'edit');
      const blob = new Blob([res.bytes], { type: 'video/mp4' });
      if (out.url) download(out.name, blob);
      root.dataset.exported = String(res.bytes.length);
      root.dataset.exportName = out.name;
      if (root.dataset.exportUrl) URL.revokeObjectURL(root.dataset.exportUrl);
      root.dataset.exportUrl = URL.createObjectURL(blob);   // для законов и повторного просмотра
      if (out.url) URL.revokeObjectURL(out.url);
      toast(t('ed.exported', { name: out.name }));
    } catch (e) {
      toast(t(`err.${e.message}`) === `err.${e.message}` ? e.message : t(`err.${e.message}`));
    } finally {
      exporting = false;
      $('#edExport').textContent = t('ed.export');
      render();
    }
  }

  // ---------- кнопки и клавиши ----------
  $('#edPlay').addEventListener('click', () => setPlaying(!playing));
  $('#edSeek').addEventListener('input', (e) => seek((+e.target.value / 1000) * T.duration(P())));
  $('#edAddMedia').addEventListener('click', () => $('#edFile').click());
  $('#edAddMusic').addEventListener('click', () => $('#edMusic').click());
  $('#edAddText').addEventListener('click', () => {
    const next = T.addText(P(), { text: t('ed.newText'), start: time, end: time + 3 });
    sel = { track: 'text', id: next.text[next.text.length - 1].id };
    apply(next);
    $('#edTextInput')?.focus();
  });
  $('#edFile').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  $('#edMusic').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  $('#edSplit').addEventListener('click', () => apply(T.splitAt(P(), time)));
  $('#edDelete').addEventListener('click', deleteSel);
  $('#edUndo').addEventListener('click', () => { h = T.undo(h); if (sel && !findSel()) sel = null; render(); });
  $('#edRedo').addEventListener('click', () => { h = T.redo(h); render(); });
  for (const b of root.querySelectorAll('#edAspect button')) b.addEventListener('click', () => apply(T.setAspect(P(), b.dataset.a)));
  $('#edSave').addEventListener('click', () => { download('project.fbproj', new Blob([T.saveProject(P())], { type: 'application/json' })); toast(t('ed.saved')); });
  $('#edOpen').addEventListener('click', () => $('#edProj').click());
  $('#edProj').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const p = T.loadProject(await f.text());
      sel = null; time = 0;
      apply(p);
      const miss = T.missingSources(p);
      if (miss.length) toast(t('ed.missing', { names: miss.join(', ') }), 6000);
    } catch { toast(t('ed.badProject')); }
  });
  $('#edExport').addEventListener('click', doExport);
  for (const lane of root.querySelectorAll('.ed-lane')) {
    lane.addEventListener('pointerdown', (e) => { if (e.target === lane) { sel = null; seek((e.clientX - lane.getBoundingClientRect().left) / pxPerSec()); render(); } });
  }
  $('#edRuler').addEventListener('pointerdown', (e) => seek((e.clientX - $('#laneVideo').getBoundingClientRect().left) / pxPerSec()));
  $('#edZoomIn').addEventListener('click', () => setZoom(zoom * 1.6));
  $('#edZoomOut').addEventListener('click', () => setZoom(zoom / 1.6));
  root.querySelector('.ed-scroll').addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.25 : 0.8)); } }, { passive: false });
  root.addEventListener('dragover', (e) => e.preventDefault());
  root.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); if (e.dataTransfer?.files?.length) addFiles([...e.dataTransfer.files]); });
  addEventListener('keydown', (e) => {
    if (root.closest('[hidden]') || app.view !== 'editor' || e.target.closest?.('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); setPlaying(!playing); }
    else if ((e.ctrlKey || e.metaKey) && k === 'z' && !e.shiftKey) { e.preventDefault(); $('#edUndo').click(); }
    else if ((e.ctrlKey || e.metaKey) && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); $('#edRedo').click(); }
    else if (k === 's' && !e.ctrlKey) { e.preventDefault(); $('#edSplit').click(); }
    else if (k === 'delete') { e.preventDefault(); deleteSel(); }
    else if (k === 'arrowleft') { e.preventDefault(); seek(time - (e.shiftKey ? 1 : 0.1)); }
    else if (k === 'arrowright') { e.preventDefault(); seek(time + (e.shiftKey ? 1 : 0.1)); }
  });
  addEventListener('resize', () => { if (!root.closest('[hidden]')) render(); });

  function relabel() {
    for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
    for (const el of root.querySelectorAll('[data-tt]')) { el.title = t(el.dataset.tt); el.setAttribute('aria-label', el.title); }
    setPlaying(playing);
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
    set time(v) { seek(v); },
    select: (track, id) => { sel = { track, id }; render(); },
    exportPlanNow: () => exportPlan(P(), { video: P().video.map((c, i) => `ed${i}`), audio: P().audio.map((a, i) => `mu${i}`), text: P().text.map((x, i) => `tx${i}.png`) }),
    doExport,
  };
}
