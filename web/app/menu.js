// Стартовый экран: карточка с кнопками и живой фон - лента везёт карточки файлов в коробку FormatBox,
// из коробки они выходят в новом формате. Расчёт ленты - core/conveyor.js, здесь только рисование.
// Лента всегда НИЖЕ карточки меню с запасом CALM px: рамка вокруг меню спокойная (закон menuBackdrop).
// ?manual=1 - лента стоит, кадры двигают законы (formatboxApp.menu.advance / draw).
import { createConveyor, step, cardView, hiddenShare, BELT, BELT_NARROW } from '../core/conveyor.js';

export const CALM = 64;          // px от низа карточки меню до верха всего, что движется
const KIND_COLOR = { video: '#7c5cff', audio: '#0fa89a', image: '#e8900c', doc: '#3b7ae8', archive: '#b07a2a', mesh: '#2fae5a', gcode: '#64748b', unknown: '#8a8fa3' };

export function createMenuScene(canvas, { manual = false, reduced = false, cardEl, noteText = (k) => k, calm = CALM } = {}) {
  const ctx = canvas.getContext('2d');
  let conv = null;
  let narrow = null;
  let raf = 0;
  let last = 0;
  let colors = null;
  const scene = { conv: null, layout: null, running: false };

  function readColors() {
    const css = getComputedStyle(document.documentElement);
    const v = (n) => css.getPropertyValue(n).trim();
    colors = { text: v('--text'), dim: v('--text-dim'), accent: v('--accent'), accent2: v('--accent-2'), base: v('--app-base'), glass: v('--glass-bg-strong'), border: v('--glass-border'), light: document.documentElement.classList.contains('theme-light') };
  }

  // Где что: лента по всей ширине под карточкой меню, коробка посередине
  function layout() {
    const w = innerWidth;
    const h = innerHeight;
    const isNarrow = w < 700;
    if (narrow !== isNarrow || !conv) {
      narrow = isNarrow;
      conv = createConveyor({ seed: 7, belt: isNarrow ? BELT_NARROW : BELT });
      scene.conv = conv;
    }
    const card = cardEl?.getBoundingClientRect();
    const top = (card ? card.bottom : h * 0.55) + calm;
    const cardW = conv.belt.card * w;
    const cardH = cardW * 1.28;
    const boxW = conv.belt.boxHalf * 2 * w;
    const boxH = Math.min(boxW * 0.82, cardH * 1.9);
    const need = boxH * 1.2 + 40;           // подпись над карточкой + коробка + лента + ролики
    const room = h - top - 12;
    // крупнее, если места много (до 1,3), мельче на низком окне; коробка по ширине всегда как в расчёте ленты
    const s = Math.max(0.35, Math.min(1.3, room / need));
    const spare = Math.max(0, room - need * s);
    const beltY = Math.min(h - 26 * s, top + 30 * s + boxH * s + (calm > 0 ? spare * 0.4 : 0));   // calm <= 0 - только контроль закона
    const cw = Math.min(cardW * s, boxW * 0.8);
    // коробка всегда выше карточки (карточка целиком уходит в щель)
    scene.layout = { w, h, top, s, cardW: cw, cardH: cw * 1.28, boxW, boxH: Math.max(boxH * s, cw * 1.28 * 1.3), beltY, fits: room >= need * 0.5 && beltY + 30 * s <= h };   // мало места под главным выбором - ленты нет совсем (не налезает)
    return scene.layout;
  }

  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    readColors();
    layout();
    draw();
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawBelt(L) {
    const { w, beltY, s } = L;
    const th = 12 * s + 4;
    // тень ленты
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    rr(-20, beltY + th, w + 40, 6 * s + 2, 3);
    ctx.fill();
    // полотно
    const g = ctx.createLinearGradient(0, beltY, 0, beltY + th);
    g.addColorStop(0, colors.light ? '#5d6478' : '#3b3f52');
    g.addColorStop(1, colors.light ? '#3c4254' : '#22252f');
    ctx.fillStyle = g;
    rr(-20, beltY, w + 40, th, th / 2);
    ctx.fill();
    // насечки едут вместе с лентой
    const step = 34 * s + 8;
    const off = (conv.t * conv.belt.speed * w) % step;
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = -step + off; x < w + step; x += step) { ctx.moveTo(x, beltY + 3); ctx.lineTo(x - 6 * s, beltY + th - 3); }
    ctx.stroke();
    // ролики под лентой крутятся
    const rStep = 120 * s + 30;
    const rr0 = 5 * s + 2;
    const ang = (conv.t * conv.belt.speed * w) / rr0;
    for (let x = rStep / 2; x < w; x += rStep) {
      ctx.fillStyle = colors.light ? '#8a90a3' : '#5a5f74';
      ctx.beginPath(); ctx.arc(x, beltY + th + rr0 + 3, rr0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = colors.light ? '#454b5e' : '#2a2d39';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, beltY + th + rr0 + 3); ctx.lineTo(x + Math.cos(ang) * rr0, beltY + th + rr0 + 3 + Math.sin(ang) * rr0); ctx.stroke();
    }
  }

  function glyph(kind, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, r * 0.22);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (kind === 'video') { ctx.moveTo(-r * 0.45, -r * 0.6); ctx.lineTo(r * 0.65, 0); ctx.lineTo(-r * 0.45, r * 0.6); ctx.closePath(); ctx.fill(); }
    else if (kind === 'audio') { for (let i = -2; i <= 2; i++) { const hgt = [0.35, 0.75, 1, 0.6, 0.3][i + 2] * r; ctx.moveTo(i * r * 0.32, -hgt / 1.4); ctx.lineTo(i * r * 0.32, hgt / 1.4); } ctx.stroke(); }
    else if (kind === 'image') { ctx.moveTo(-r * 0.8, r * 0.5); ctx.lineTo(-r * 0.2, -r * 0.25); ctx.lineTo(r * 0.15, r * 0.15); ctx.lineTo(r * 0.4, -r * 0.05); ctx.lineTo(r * 0.8, r * 0.5); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.5, r * 0.18, 0, 7); ctx.fill(); }
    else if (kind === 'doc') { for (let i = -1; i <= 1; i++) { ctx.moveTo(-r * 0.6, i * r * 0.42); ctx.lineTo(r * (i === 1 ? 0.2 : 0.6), i * r * 0.42); } ctx.stroke(); }
    else if (kind === 'archive') { ctx.rect(-r * 0.6, -r * 0.55, r * 1.2, r * 1.1); ctx.stroke(); ctx.beginPath(); for (let i = -2; i <= 1; i++) { ctx.moveTo(-r * 0.1, i * r * 0.25); ctx.lineTo(r * 0.1, i * r * 0.25); } ctx.stroke(); }
    else if (kind === 'mesh') { ctx.moveTo(0, -r * 0.75); ctx.lineTo(r * 0.7, -r * 0.35); ctx.lineTo(r * 0.7, r * 0.4); ctx.lineTo(0, r * 0.8); ctx.lineTo(-r * 0.7, r * 0.4); ctx.lineTo(-r * 0.7, -r * 0.35); ctx.closePath(); ctx.moveTo(-r * 0.7, -r * 0.35); ctx.lineTo(0, 0); ctx.lineTo(r * 0.7, -r * 0.35); ctx.moveTo(0, 0); ctx.lineTo(0, r * 0.8); ctx.stroke(); }
    else { ctx.arc(0, 0, r * 0.5, 0, 7); ctx.stroke(); }
    ctx.restore();
  }

  // Карточка файла: лист с загнутым углом, цветная полоса вида, значок и расширение крупно
  function drawCard(L, c) {
    const v = cardView(conv, c);
    const { cardW: cw, cardH: ch, w, beltY } = L;
    const x = c.x * w - cw / 2;
    const y = beltY - ch - 2;
    const fold = cw * 0.24;
    const col = KIND_COLOR[v.kind] || KIND_COLOR.unknown;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = colors.light ? '#ffffff' : '#f3f4f9';
    ctx.beginPath();
    ctx.moveTo(x + 6, y); ctx.lineTo(x + cw - fold, y); ctx.lineTo(x + cw, y + fold); ctx.lineTo(x + cw, y + ch - 6);
    ctx.quadraticCurveTo(x + cw, y + ch, x + cw - 6, y + ch); ctx.lineTo(x + 6, y + ch); ctx.quadraticCurveTo(x, y + ch, x, y + ch - 6);
    ctx.lineTo(x, y + 6); ctx.quadraticCurveTo(x, y, x + 6, y); ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (colors.light) { ctx.strokeStyle = 'rgba(27,32,48,0.18)'; ctx.lineWidth = 1; ctx.stroke(); }
    // загнутый угол
    ctx.fillStyle = 'rgba(27,32,48,0.16)';
    ctx.beginPath(); ctx.moveTo(x + cw - fold, y); ctx.lineTo(x + cw - fold, y + fold); ctx.lineTo(x + cw, y + fold); ctx.closePath(); ctx.fill();
    // цветной значок вида
    const r = cw * 0.2;
    ctx.fillStyle = col;
    rr(x + cw * 0.14, y + ch * 0.16, cw * 0.5, cw * 0.5, cw * 0.1);
    ctx.fill();
    glyph(v.kind, x + cw * 0.39, y + ch * 0.16 + cw * 0.25, r * 0.85);
    // расширение
    const ext = v.ext.toUpperCase();
    let fs = Math.max(9, cw * 0.26);
    ctx.font = `800 ${fs}px system-ui, "Segoe UI", sans-serif`;
    while (ctx.measureText(ext).width > cw * 0.84 && fs > 8) { fs -= 1; ctx.font = `800 ${fs}px system-ui, "Segoe UI", sans-serif`; }
    ctx.fillStyle = '#1b2030';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(ext, x + cw * 0.12, y + ch * 0.86);
    // полоса вида внизу
    ctx.fillStyle = col;
    rr(x + cw * 0.12, y + ch * 0.9, cw * 0.76, Math.max(2, ch * 0.03), 2);
    ctx.fill();
    // готово: зелёная галочка и подпись набора
    if (v.stage === 'out') {
      const br = Math.max(6, cw * 0.13);
      const bx = x + cw - br * 0.6;
      const by = y + ch - br * 0.6;
      ctx.fillStyle = '#16a34a';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, br * 0.28); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx - br * 0.45, by); ctx.lineTo(bx - br * 0.1, by + br * 0.38); ctx.lineTo(bx + br * 0.5, by - br * 0.35); ctx.stroke();
      if (c.note && L.s > 0.6 && cw > 70) {
        const label = noteText(c.note);
        ctx.font = `600 ${Math.max(12, cw * 0.11)}px system-ui, "Segoe UI", sans-serif`;
        const tw = ctx.measureText(label).width + 14;
        const lx = x + cw / 2 - tw / 2;
        const ly = y - 26;
        // подпись целиком в окне или никак (обрезанная «Для те...» у края выглядит браком)
        if (lx < 6 || lx + tw > L.w - 6) return;
        ctx.fillStyle = colors.light ? 'rgba(255,255,255,0.9)' : 'rgba(20,18,36,0.82)';
        rr(lx, ly, tw, 20, 10); ctx.fill();
        ctx.fillStyle = colors.text;
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx + 7, ly + 10.5);
      }
    }
  }

  // Коробка FormatBox: передняя грань в цветах темы, крышка, щели входа и выхода, стрелки как на значке
  function drawBox(L) {
    const { w, beltY, boxW, boxH } = L;
    const cx = conv.belt.box * w;
    const x = cx - boxW / 2;
    const y = beltY - boxH + 6;
    const lid = boxH * 0.16;
    const g = ctx.createLinearGradient(x, y, x + boxW, y + boxH);
    g.addColorStop(0, colors.accent);
    g.addColorStop(1, colors.accent2);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = g;
    rr(x, y, boxW, boxH, Math.min(26, boxW * 0.14));
    ctx.fill();
    ctx.restore();
    // крышка-подсветка: ярче, когда внутри карточка
    const busy = conv.busy ? 0.55 + 0.25 * Math.sin(conv.t * 9) : 0.25;
    ctx.fillStyle = `rgba(255,255,255,${busy.toFixed(3)})`;
    rr(x + boxW * 0.08, y + lid * 0.35, boxW * 0.84, lid * 0.42, lid * 0.21);
    ctx.fill();
    // щели
    const slotH = L.cardH + 10;
    ctx.fillStyle = 'rgba(8,8,16,0.55)';
    rr(x - 3, beltY - slotH, 10, slotH, 4); ctx.fill();
    rr(x + boxW - 7, beltY - slotH, 10, slotH, 4); ctx.fill();
    // стрелки как на значке программы
    const s = Math.min(boxW, boxH) / 64;
    const ox = cx - 32 * s;
    const oy = y + lid + (boxH - lid) / 2 - 32 * s;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ox + 18 * s, oy + 22 * s); ctx.lineTo(ox + 36 * s, oy + 22 * s); ctx.lineTo(ox + 31 * s, oy + 17 * s);
    ctx.moveTo(ox + 46 * s, oy + 42 * s); ctx.lineTo(ox + 28 * s, oy + 42 * s); ctx.lineTo(ox + 33 * s, oy + 47 * s);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    rr(ox + 14 * s, oy + 30 * s, 10 * s, 10 * s, 2 * s); ctx.fill();
    ctx.beginPath(); ctx.arc(ox + 45 * s, oy + 25 * s, 5 * s, 0, 7); ctx.fill();
  }

  function draw() {
    if (!colors) readColors();
    const L = scene.layout || layout();
    ctx.clearRect(0, 0, L.w, L.h);
    if (!L.fits) return;
    drawBelt(L);
    for (const c of conv.cards) if (hiddenShare(conv, c) < 1) drawCard(L, c);
    drawBox(L);
  }

  function frame(now) {
    if (!scene.running) return;
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    step(conv, dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  scene.start = () => {
    resize();
    if (manual || reduced || scene.running) return;
    scene.running = true;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  scene.stop = () => { scene.running = false; cancelAnimationFrame(raf); };
  scene.advance = (dt) => { step(conv, dt); draw(); };
  scene.draw = () => draw();
  scene.resize = resize;
  scene.relayout = () => { layout(); draw(); };
  scene.retheme = () => { readColors(); draw(); };
  return scene;
}
