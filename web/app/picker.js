// Свои выпадающие окна вместо системных списков (Алексей 18.11: «выпадающие меню выглядят сейчас плохо»):
// 1) openFormatPicker - сетка форматов по видам с поиском (выбор «во что»);
// 2) enhanceSelect - обычный <select> получает свою кнопку и свой список; сам select остаётся в странице
//    (невидимым) - значение, событие change и доступность с клавиатуры идут через него.
import { groupFormats, searchFormats, KINDS } from '../core/catalog.js';

export const KIND_COLOR = { video: '#7c5cff', audio: '#0fa89a', image: '#e8900c', doc: '#3b7ae8', archive: '#b07a2a', mesh: '#2fae5a', gcode: '#64748b' };
const CHEVRON = '<svg class="chev" width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

let openPop = null;
export function closePopups() {
  if (!openPop) return;
  const { pop, anchor, onClose } = openPop;
  openPop = null;
  pop.remove();
  anchor?.setAttribute('aria-expanded', 'false');
  onClose?.();
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && openPop) { e.stopPropagation(); const a = openPop.anchor; closePopups(); a?.focus(); } }, true);
addEventListener('pointerdown', (e) => { if (openPop && !openPop.pop.contains(e.target) && !openPop.anchor.contains(e.target)) closePopups(); }, true);
addEventListener('resize', () => closePopups());

// Окно под кнопкой; на узком экране - лист снизу во всю ширину
function place(pop, anchor, minW = 0) {
  document.body.append(pop);
  const narrow = innerWidth < 600;
  pop.classList.toggle('sheet', narrow);
  if (narrow) return;
  const M = 20;                                     // закон: всплывающее внутри окна и страницы с отступом >= 20 px
  const r = anchor.getBoundingClientRect();
  const host = anchor.closest('.view, .menu-card')?.getBoundingClientRect();
  const lo = Math.max(M, host ? host.left : M);
  const hi = Math.min(innerWidth - M, host ? host.right : innerWidth - M);
  pop.style.maxWidth = `${hi - lo}px`;
  pop.style.minWidth = `${Math.min(hi - lo, Math.max(minW, r.width))}px`;
  pop.style.maxHeight = `${innerHeight - 2 * M}px`;
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  // кнопка в правой половине - окно прижато к её правому краю, иначе к левому
  let left = (r.left + r.right) / 2 > (lo + hi) / 2 ? r.right - pw : r.left;
  left = Math.max(lo, Math.min(left, hi - pw));
  let top = r.bottom + 6;
  if (top + ph > innerHeight - M && r.top - ph - 6 >= M) top = r.top - ph - 6;
  pop.style.left = `${left}px`;
  pop.style.top = `${Math.max(M, Math.min(top, innerHeight - ph - M))}px`;
}

// list - доступные форматы, value - текущий; onPick(ext). t - перевод (kind.*, fmt.search, fmt.none, fmt.all)
export function openFormatPicker(anchor, { list, value, onPick, t, title = '', allowAny = false }) {
  if (openPop?.anchor === anchor) { closePopups(); return null; }
  closePopups();
  const pop = document.createElement('div');
  pop.className = 'fmt-pop pop surface';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', title || t('opt.to'));
  const groups = groupFormats(list);
  let kind = 'all';
  pop.innerHTML = `
    ${title ? `<div class="pop-title">${title}</div>` : ''}
    <label class="fmt-search"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><input type="search" placeholder="${t('fmt.search')}" aria-label="${t('fmt.search')}" autocomplete="off"></label>
    <div class="fmt-tabs" role="tablist"></div>
    <div class="fmt-grid"></div>`;
  const tabs = pop.querySelector('.fmt-tabs');
  const grid = pop.querySelector('.fmt-grid');
  const input = pop.querySelector('input');
  const kinds = ['all', ...groups.map((g) => g.kind)];
  if (kinds.length > 2) {
    for (const k of kinds) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.kind = k; b.setAttribute('role', 'tab');
      b.textContent = k === 'all' ? t('fmt.all') : t(`kind.${k}`);
      if (k !== 'all') b.style.setProperty('--k', KIND_COLOR[k]);
      b.addEventListener('click', () => { kind = k; draw(); });
      tabs.append(b);
    }
  } else tabs.hidden = true;
  const pick = (x) => { closePopups(); onPick(x); anchor.focus({ focusVisible: false }); };
  function draw() {
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.kind === kind));
    grid.innerHTML = '';
    const q = input.value;
    let shown = 0;
    if (allowAny && !q) {
      const any = document.createElement('button');
      any.type = 'button'; any.className = 'fmt any'; any.dataset.fmt = '';
      any.innerHTML = `<b>${t('fmt.anyShort')}</b><small>${t('fmt.anyFile')}</small>`;
      any.setAttribute('aria-pressed', String(!value));
      any.addEventListener('click', () => pick(''));
      grid.append(any);
    }
    for (const g of groups) {
      if (kind !== 'all' && g.kind !== kind) continue;
      const found = searchFormats(g.list, q);
      if (!found.length) continue;
      const sec = document.createElement('section');
      sec.className = 'fmt-sec';
      sec.style.setProperty('--k', KIND_COLOR[g.kind]);
      sec.innerHTML = `<h4>${t(`kind.${g.kind}`)}</h4>`;
      const row = document.createElement('div');
      row.className = 'fmt-row';
      for (const x of found) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'fmt'; b.dataset.fmt = x;
        b.textContent = x.toUpperCase();
        b.setAttribute('aria-pressed', String(x === value));
        b.addEventListener('click', () => pick(x));
        row.append(b);
        shown++;
      }
      sec.append(row);
      grid.append(sec);
    }
    if (!shown && !(allowAny && !q)) grid.innerHTML = `<p class="dim fmt-none">${t('fmt.none')}</p>`;
  }
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const first = grid.querySelector('.fmt[data-fmt]:not(.any)') || grid.querySelector('.fmt'); if (first) { e.preventDefault(); first.click(); } }
    if (e.key === 'ArrowDown') { e.preventDefault(); grid.querySelector('.fmt')?.focus(); }
  });
  grid.addEventListener('keydown', (e) => {
    const all = [...grid.querySelectorAll('.fmt')];
    const i = all.indexOf(document.activeElement);
    if (i < 0) return;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[e.key];
    if (step) { e.preventDefault(); (all[i + step] || (step < 0 ? input : all[all.length - 1])).focus(); }
  });
  draw();
  anchor.setAttribute('aria-expanded', 'true');
  place(pop, anchor, 360);
  openPop = { pop, anchor };
  if (innerWidth >= 600) input.focus({ focusVisible: false });
  return pop;
}

// Кнопка выбора формата: «WEBM ⌄», цвет вида слева
export function formatButton(ext, { id, cls = '', label } = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `fmt-btn ${cls}`.trim();
  if (id) b.id = id;
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-expanded', 'false');
  setFormatButton(b, ext, label);
  return b;
}

export function setFormatButton(b, ext, label) {
  b.innerHTML = `<span class="v">${label ?? (ext ? ext.toUpperCase() : '?')}</span>${CHEVRON}`;
  b.dataset.fmt = ext || '';
}

// ---------- свой список вместо системного ----------
export function enhanceSelect(sel) {
  if (sel.dataset.dd) { syncSelect(sel); return sel.parentElement; }
  sel.dataset.dd = '1';
  const wrap = document.createElement('span');
  wrap.className = 'dd';
  sel.before(wrap);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dd-btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  btn.tabIndex = -1;                    // с клавиатуры - сам select (стрелки работают), кнопка - для мыши и пальца
  wrap.append(btn, sel);
  sel.classList.add('sr-only');
  sel.addEventListener('change', () => syncSelect(sel));
  sel.addEventListener('focus', () => wrap.classList.add('focus'));
  sel.addEventListener('blur', () => wrap.classList.remove('focus'));
  btn.addEventListener('click', () => {
    if (openPop?.anchor === btn) { closePopups(); return; }
    closePopups();
    const pop = document.createElement('div');
    pop.className = 'dd-pop pop surface';
    pop.setAttribute('role', 'listbox');
    for (const o of sel.options) {
      const it = document.createElement('button');
      it.type = 'button';
      it.className = 'dd-item';
      it.setAttribute('role', 'option');
      it.setAttribute('aria-selected', String(o.selected));
      it.dataset.value = o.value;
      it.textContent = o.textContent;
      it.addEventListener('click', () => {
        closePopups();
        if (sel.value !== o.value) { sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        btn.focus({ focusVisible: false });
      });
      pop.append(it);
    }
    btn.setAttribute('aria-expanded', 'true');
    place(pop, btn);
    openPop = { pop, anchor: btn };
    pop.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  });
  syncSelect(sel);
  return wrap;
}

export function syncSelect(sel) {
  const btn = sel.parentElement?.querySelector('.dd-btn');
  if (!btn) return;
  const o = sel.options[sel.selectedIndex];
  btn.innerHTML = `<span class="v">${o ? o.textContent.replace(/</g, '&lt;') : ''}</span>${CHEVRON}`;
  btn.title = sel.title || '';
  btn.disabled = sel.disabled;
}

// ---------- выбор темы (П-705): карточки с мини-окном FormatBox в цветах темы ----------
// themes - список AppTheme.THEMES, value - текущая, lang - 'ru'|'en'; onPick(id). fx - эффекты включены (или null, если
// у темы их нет), onFx(on). Карточка - кнопка role=option; превью рисуется цветами темы (sw: основа, текст, акцент).
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function themePreview(th) {
  const [bg, text, accent] = th.sw;
  return `<span class="tprev" data-style="${th.style}" style="--pb:${bg};--pt:${text};--pa:${accent}" aria-hidden="true">`
    + '<span class="tp-bar"><i></i><b></b><u></u></span>'
    + '<span class="tp-body"><span class="tp-view"><em></em></span><span class="tp-side"><u></u><u></u><u></u></span></span>'
    + '<span class="tp-track"><s></s><s></s></span></span>';
}
export function themeSwatch(th) {
  const [bg, text, accent] = th.sw;
  return `<span class="tsw" style="--pb:${bg};--pt:${text};--pa:${accent}" aria-hidden="true"></span>`;
}
export function openThemePicker(anchor, { themes, value, lang, onPick, fx, onFx, t }) {
  if (openPop?.anchor === anchor) { closePopups(); return null; }
  closePopups();
  const pop = document.createElement('div');
  pop.className = 'theme-pop pop surface';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', t('theme.title'));
  const cards = themes.map((th) => {
    const name = lang === 'en' ? th.en : th.name, note = lang === 'en' ? th.noteEn : th.note;
    return `<button type="button" class="tcard" role="option" data-theme-id="${th.id}" aria-selected="${th.id === value}" title="${esc(note)}">`
      + `${themePreview(th)}<span class="tc-text"><b>${esc(name)}</b><small>${esc(note)}</small></span><span class="tc-check" aria-hidden="true">✓</span></button>`;
  }).join('');
  pop.innerHTML = `<div class="tp-head"><b>${esc(t('theme.title'))}</b><span class="dim">${esc(t('theme.hint'))}</span></div>`
    + `<div class="tgrid" role="listbox" aria-label="${esc(t('theme.title'))}">${cards}</div>`
    + (fx === null ? '' : `<label class="tp-fx"><input type="checkbox"${fx ? ' checked' : ''}> <span>${esc(t('theme.fx'))}</span></label>`);
  for (const b of pop.querySelectorAll('.tcard')) {
    b.addEventListener('click', () => {
      for (const o of pop.querySelectorAll('.tcard')) o.setAttribute('aria-selected', String(o === b));
      onPick(b.dataset.themeId);
    });
  }
  pop.querySelector('.tp-fx input')?.addEventListener('change', (e) => onFx?.(e.target.checked));
  // стрелки по сетке карточек
  pop.addEventListener('keydown', (e) => {
    const list = [...pop.querySelectorAll('.tcard')], i = list.indexOf(document.activeElement);
    if (i < 0) return;
    const cols = Math.max(1, Math.round(pop.querySelector('.tgrid').offsetWidth / list[0].offsetWidth));
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (!step) return;
    e.preventDefault();
    list[Math.max(0, Math.min(list.length - 1, i + step))].focus();
  });
  anchor.setAttribute('aria-expanded', 'true');
  place(pop, anchor, 300);
  openPop = { pop, anchor };
  (pop.querySelector('.tcard[aria-selected="true"]') || pop.querySelector('.tcard')).focus({ preventScroll: true });
  return pop;
}

export function enhanceAll(root) {
  for (const s of root.querySelectorAll('select')) enhanceSelect(s);
}

export { KINDS };
