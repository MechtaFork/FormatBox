// Окно FormatBox: очередь файлов, наборы, панель настроек, темы и язык. Работа - в run.js.
import { t, setLang, getLang, guessLang, humanSize } from './i18n.js';
import { makePlatform } from './platform.js';
import { createQueue } from '../core/queue.js';
import { errorText } from '../core/errors.js';
import { detect, targetsFor, extOf } from '../core/formats.js';
import { presetsFor, applyPreset } from '../core/presets.js';
import { runJob, runText3d, defaultTarget, releaseJob } from './run.js';
import { renderPanel } from './panel.js';
import { createMenuScene } from './menu.js';
import { renderHelp } from './help.js';
import { openFormatPicker, formatButton, enhanceSelect, enhanceAll, syncSelect, closePopups, KIND_COLOR, openThemePicker, themeSwatch } from './picker.js';
import { allTargets, allSources, targetFor, popularPairs, kindsOverview } from '../core/catalog.js';
import { renderTools, ACCEPT as KIND_ACCEPT } from './tools.js';
import { createEditor } from './editor.js';
import { createPhoto } from './photo.js';

const $ = (sel) => document.querySelector(sel);
// 10 тем (П-705): список, перенос старых имён и эффекты - web/theme.js (AppTheme), цвета - web/themes.css
const AT = globalThis.AppTheme;
const VIEWS = ['convert', 'editor', 'photo', 'tools'];
// дыры в слое эффектов: снег, иней и развёртка не ложатся на просмотр видео, холст фото и дорожки
// и на панели: снег и иней - только на пустом столе окна, под надписями их нет (закон «каждая видимая надпись»)
const FX_HOLES = ['.glass', '.surface', '.convert-home', '.tools-page', '.ed-screen', '.ed-scroll', '#photoRoot canvas', '.tprev', '.pop'];
const params = new URLSearchParams(location.search);
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage off */ } },
};

const app = {
  platform: null,
  jobs: [],
  selected: new Set(),
  nextId: 1,
  queue: null,
  view: 'convert',
  wanted: { from: '', to: '' },   // строка «Конвертировать [из] в [в]»
  pendingTool: null,              // карточка «Инструментов»: применить к следующим добавленным файлам
};
window.formatboxApp = app;

function applyI18n() {
  document.documentElement.lang = getLang();
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-title]')) { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); }
  const cur = AT.current(document.documentElement);
  const opts = AT.THEMES.map((th) => `<option value="${th.id}">${AT.label(th.id, getLang()).name}</option>`).join('');
  for (const id of ['#themeSel', '#menuTheme']) { $(id).innerHTML = opts; $(id).value = cur; }
  renderThemeButtons();
  for (const b of document.querySelectorAll('#menu .seg button')) b.setAttribute('aria-pressed', String(b.dataset.lang === getLang()));
  enhanceSelect($('#langSel'));
  renderModeHead();
  if ($('#helpDlg').open) renderHelp($('#helpDlg'), getLang(), t);
  renderWanted();
  renderPopular();
  renderTools($('#toolsPage'), toolCtx());
  app.editor?.relabel();
  app.photo?.relabel();
  renderAll();
  app.menu?.relayout();
}

function setTheme(th) {
  const id = AT.apply(document.documentElement, th, AT.storage());
  $('#themeSel').value = id;
  $('#menuTheme').value = id;
  renderThemeButtons();
  app.menu?.retheme();
  app.editor?.draw();
  refreshFx();
}

// Кнопка темы: мини-значок в цветах темы + название; щелчок - карточки всех 10 тем
function renderThemeButtons() {
  const th = AT.find(AT.current(document.documentElement));
  const name = AT.label(th.id, getLang()).name;
  for (const id of ['#themeBtn', '#menuThemeBtn']) {
    const b = $(id);
    if (!b) continue;
    b.innerHTML = `${themeSwatch(th)}<span class="v">${name}</span><svg class="chev" width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    b.dataset.themeId = th.id;
    b.title = `${t('theme.title')}: ${name}`;   // на средней ширине имя на кнопке скрыто - видно в подсказке
    b.setAttribute('aria-label', b.title);
  }
}

function openThemes(btn) {
  const cur = AT.find(AT.current(document.documentElement));
  openThemePicker(btn, {
    themes: AT.THEMES, value: cur.id, lang: getLang(), t,
    fx: AT.THEMES.some((x) => x.fx.length) ? AT.fxEnabled(AT.storage()) : null,
    onPick: (id) => setTheme(id),
    onFx: (on) => { AT.setFxEnabled(AT.storage(), on); refreshFx(); },
  });
}

// Слой эффектов темы (снег, иней, развёртка) с дырами над рабочими областями
let fxPending = false;
function refreshFx() {
  if (fxPending) return;
  fxPending = true;
  requestAnimationFrame(() => { fxPending = false; AT.applyFx(document, AT.storage(), FX_HOLES); });
}

// Шапка режима: значок и название режима, строка о нём; заголовок окна - тоже по режиму
function renderModeHead() {
  const v = app.view;
  const head = document.querySelector('header.top');
  if (!head) return;
  head.dataset.mode = v;
  // видео- и фоторедактор - рабочее место во всё окно, без прокрутки страницы (на большом экране, см. modes.css)
  document.body.classList.toggle('ws', v === 'editor' || v === 'photo');
  $('#modeName').textContent = t(`mode.${v}`);
  $('#modeSub').textContent = t(`mode.${v}.sub`);
  const ic = document.querySelector(`#menu .mode[data-mode="${v}"] .mode-ic svg`);
  $('#modeBadge').innerHTML = ic ? ic.outerHTML : '';
  for (const b of document.querySelectorAll('.mode-switch [data-view]')) {
    const s = document.querySelector(`#menu .mode[data-mode="${b.dataset.view}"] .mode-ic svg`);
    const box = b.querySelector('.ms-ic');
    if (s && box && !box.firstChild) box.innerHTML = s.outerHTML;
    b.title = t(`mode.${b.dataset.view}`);
    b.setAttribute('aria-label', b.title);
  }
  document.title = $('#menu').hidden ? `${t(`mode.${v}`)} - FormatBox` : 'FormatBox';
}

function setLanguage(code) {
  setLang(code);
  store.set('fb.lang', code);
  $('#langSel').value = getLang();
  syncSelect($('#langSel'));
  applyI18n();
}

// Стартовый экран: открыт при запуске (кроме ?menu=0), логотип в верхней строке возвращает к нему
export function openMenu() {
  const m = $('#menu');
  m.hidden = false;
  document.body.classList.add('menu-open');
  app.menu.start();
  $('#menuStart').focus({ focusVisible: false, preventScroll: true });   // фокус для клавиатуры, без рамки и без прокрутки к карточке
  renderModeHead();
  refreshFx();
}

export function closeMenu(view) {
  if (view) setView(view);
  const m = $('#menu');
  if (m.hidden) return;
  m.hidden = true;
  document.body.classList.remove('menu-open');
  app.menu.stop();
  renderModeHead();
  refreshFx();
}

function openHelp() {
  const dlg = $('#helpDlg');
  renderHelp(dlg, getLang(), t);
  if (!dlg.open) dlg.showModal();
  dlg.querySelector('.help-body').scrollTop = 0;
  $('#helpClose').focus();
}

export function toast(text, ms = 3200) {
  const el = $('#toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, ms);
}

async function headOf(src) {
  if (src.file) return new Uint8Array(await src.file.slice(0, 4096).arrayBuffer());
  return window.formatbox.head(src.path, 4096);
}

export async function addFiles(list) {
  if (app.view === 'editor' && $('#menu').hidden && !app.pendingTool) { app.editor.addFiles(list); return; }
  const added = [];
  for (const item of list) {
    const src = item instanceof File
      ? (app.platform.desktop ? { path: window.formatbox.pathFor(item), file: item } : { file: item })
      : { path: item.path };
    const name = item.name;
    const size = item.size;
    let head;
    try { head = await headOf(src); } catch { head = new Uint8Array(0); }
    const found = detect(head, name);
    const job = {
      id: app.nextId++, name, size, src,
      ext: found.ext || extOf(name), kind: found.kind,
      to: null, opts: {}, state: 'idle', progress: 0, error: null, result: null, info: null, view: {},
    };
    job.to = targetFor(job, app.wanted.to, defaultTarget(job, app.platform), { desktop: app.platform.desktop });
    app.jobs.push(job);
    added.push(job);
  }
  const tool = app.pendingTool;
  app.pendingTool = null;
  if (tool) {
    const fit = added.filter((j) => tool.kinds.includes(j.kind));
    for (const j of fit) Object.assign(j, tool.apply(j));
    if (fit.length) app.selected = new Set([fit[0].id]);
  } else if (app.selected.size === 0 && added.length) app.selected.add(added[0].id);
  if (list.length) closeMenu('convert');
  renderAll();
}

function selectedJobs() { return app.jobs.filter((j) => app.selected.has(j.id)); }

const KIND_SHORT = { video: '▶', audio: '♪', image: '▣', doc: '≡', archive: '▤', mesh: '◆', gcode: 'G', text3d: 'T' };

// Очередь как у сайтов-конвертеров: у каждого файла его формат -> выбор цели, «Настройки» раскрытием под строкой
function renderQueue() {
  const ul = $('#queue');
  // настройки под строкой файла переживают перерисовку очереди (ход задания перерисовывает только строки):
  // тот же узел вставляется обратно, его содержимое обновляет renderAll
  const keep = document.getElementById('panel');
  keep?.remove();
  ul.innerHTML = '';
  const has = app.jobs.length > 0;
  $('#queueEmpty').hidden = has;
  $('#queueBox').hidden = !has;
  $('#convertHome').hidden = has;
  $('#drop').classList.toggle('small', has);
  $('#drop .drop-text').textContent = t(has ? 'q.dropMore' : 'home.drop');
  $('#addFiles').textContent = t(has ? 'q.addMore' : 'home.pick');
  $('#qCount').textContent = t('q.count', { n: app.jobs.length });
  const firstSel = app.jobs.find((j) => app.selected.has(j.id));
  for (const job of app.jobs) {
    const li = document.createElement('li');
    const open = app.selected.has(job.id);
    li.className = `job ${job.state}${open ? ' sel' : ''}`;
    li.dataset.id = job.id;
    li.tabIndex = 0;
    const kind = job.kind === 'text3d' ? 'mesh' : job.kind;
    const ic = document.createElement('span');
    ic.className = 'ic';
    ic.style.setProperty('--k', KIND_COLOR[kind] || '#8a8fa3');
    ic.textContent = KIND_SHORT[job.kind] || '?';
    ic.setAttribute('aria-hidden', 'true');
    const main = document.createElement('span');
    main.className = 'j-main';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = job.name;
    name.title = job.name;
    const meta = document.createElement('span');
    meta.className = 'meta';
    const state = document.createElement('span');
    state.className = 'state';
    state.textContent = t(`state.${job.state}`);
    const size = document.createElement('span');
    size.textContent = metaText(job);
    size.title = job.state === 'failed' ? String(job.error || '') : '';       // сырой текст ошибки - в подсказке
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.textContent = ' · ';
    meta.append(size, dot, state);
    main.append(name, meta);
    const conv = document.createElement('span');
    conv.className = 'j-conv';
    const from = document.createElement('span');
    from.className = 'from-badge';
    from.textContent = (job.ext || '?').toUpperCase();
    const arrow = document.createElement('span');
    arrow.className = 'arrow';
    arrow.textContent = '→';
    arrow.setAttribute('aria-hidden', 'true');
    const toBtn = formatButton(job.to, { cls: 'job-to' });
    toBtn.setAttribute('aria-label', `${t('opt.to')}: ${(job.to || '').toUpperCase()}`);
    const list = jobTargets(job);
    toBtn.disabled = !list.length || ['running', 'waiting'].includes(job.state);
    toBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openFormatPicker(toBtn, { list, value: job.to, t, title: `${job.name} → ${t('fmt.to').toLowerCase()}`, onPick: (x) => setTarget([job], x) });
    });
    conv.append(from, arrow, toBtn);
    const acts = document.createElement('span');
    acts.className = 'acts';
    if (job.state === 'running' || job.state === 'waiting') acts.append(button('cancel', () => app.queue.cancel(job.qid), 'job-cancel'));
    if (job.state === 'done' && job.result) {
      if (job.result.url) {
        const a = document.createElement('a');
        a.className = 'save';
        a.href = job.result.url;
        a.download = job.result.name;
        a.textContent = t('save');
        acts.append(a);
      } else if (job.result.path && app.platform.show) acts.append(button('show', () => app.platform.show(job.result.path), 'job-show'));
    }
    const gear = button(open ? 'q.hide' : 'q.settings', () => toggleJob(job.id), 'job-gear');
    gear.setAttribute('aria-expanded', String(open));
    acts.append(gear);
    if (!['running', 'waiting'].includes(job.state)) {
      const x = button('remove', () => removeJob(job.id), 'job-remove');
      x.textContent = '×';
      x.setAttribute('aria-label', t('q.removeAria'));
      x.title = t('q.removeAria');
      acts.append(x);
    }
    li.append(ic, main, conv, acts);
    if (job.state === 'running') {
      const bar = document.createElement('progress');
      bar.max = 1; bar.value = job.progress || 0;
      li.append(bar);
    }
    li.addEventListener('click', (e) => {
      if (e.target.closest('button, a, input, select')) return;
      pickJob(job.id, e.ctrlKey || e.metaKey);
    });
    li.addEventListener('keydown', (e) => { if (e.target === li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleJob(job.id); } });
    ul.append(li);
    if (job === firstSel) {
      let box = keep;
      if (!box) {
        box = document.createElement('li');
        box.className = 'job-settings surface';
        box.id = 'panel';
        box.innerHTML = '<div id="panelBody"></div>';
      }
      ul.append(box);
    }
  }
}

function jobTargets(job) {
  if (job.kind === 'text3d') return ['stl', 'obj', '3mf', 'ply', 'glb'];
  if (job.kind === 'gcode') return ['gcode'];
  if (job.kind === 'image' && job.opts.to3d) return ['stl', 'obj', '3mf', 'ply', 'glb'];
  return targetsFor(job.ext, { desktop: app.platform.desktop }).filter((x) => x !== 'avif' || app.caps.avif);
}

function setTarget(jobs, to) {
  for (const j of jobs) {
    if (['running', 'waiting'].includes(j.state) || !jobTargets(j).includes(to)) continue;
    j.to = to; j.preset = undefined;
    if (['done', 'failed', 'canceled'].includes(j.state)) { j.state = 'idle'; j.error = null; }
  }
  renderAll();
}

// Клик по файлу: открыть его настройки (Ctrl - добавить к выбранным); «Настройки»/«Свернуть» - раскрыть и свернуть
function pickJob(id, multi) {
  if (multi) { if (app.selected.has(id)) app.selected.delete(id); else app.selected.add(id); }
  else app.selected = new Set([id]);
  renderAll();
}

function toggleJob(id) {
  if (app.selected.has(id)) app.selected.delete(id); else app.selected = new Set([id]);
  renderAll();
}

function metaText(job) {
  const parts = [humanSize(job.size)];
  if (job.state === 'failed') parts.push(errorText(t, job.error));
  if (job.state === 'done' && job.result) {
    parts.push(job.result.name);
    if (job.result.bytes != null) parts.push(t('size.result', { size: humanSize(job.result.bytes), orig: humanSize(job.size) }));
  }
  return parts.join(' · ');
}

function button(key, fn, cls = '') {
  const b = document.createElement('button');
  b.textContent = t(key);
  b.className = cls;
  b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
  return b;
}

function removeJob(id) {
  const i = app.jobs.findIndex((j) => j.id === id);
  if (i < 0) return;
  app.platform.revoke(app.jobs[i].result);
  releaseJob(app.jobs[i]);
  app.jobs.splice(i, 1);
  app.selected.delete(id);
  renderAll();
}

// Готовые наборы - строкой в настройках файла (подходят только к его виду)
function presetsRow(sel) {
  const kinds = new Set(sel.map((j) => j.kind));
  if (kinds.size !== 1) return null;
  const list = presetsFor([...kinds][0]);
  if (!list.length) return null;
  const bar = document.createElement('div');
  bar.className = 'presets';
  bar.id = 'presetsBar';
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = t('q.presets');
  const box = document.createElement('div');
  box.className = 'chips';
  box.id = 'presets';
  for (const p of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = t(`preset.${p.id}`);
    b.title = t(`preset.line.${p.id}`);
    b.dataset.preset = p.id;
    const on = sel.every((j) => j.preset === p.id);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.addEventListener('click', () => {
      for (const j of sel) if (j.state !== 'running') Object.assign(j, applyPreset(j, p.id), { state: 'idle', result: null });
      renderAll();
    });
    box.append(b);
  }
  bar.append(label, box);
  return bar;
}

export function renderAll() {
  renderQueue();
  const sel = selectedJobs();
  const body = $('#panelBody');
  if (sel.length && body) {
    renderPanel(body, sel, { app, t, toast, compact: true, rerender: renderAll, targetsFor: jobTargets });
    const row = presetsRow(sel);
    if (row) body.querySelector('h3').after(row);
    // предпросмотр слева, поля справа (на узком - друг под другом)
    const grid = document.createElement('div');
    grid.className = 'settings-grid';
    const right = document.createElement('div');
    right.className = 'settings-fields';
    right.append(...[...body.children].filter((e) => e.matches('.field:not(.sr-only), .group')));
    grid.append(body.querySelector('#preview'), right);
    // нет ни полей, ни предпросмотра (документ в PDF) - одна строка словами вместо пустого места
    if (!right.children.length) right.append(Object.assign(document.createElement('p'), { className: 'dim no-settings', textContent: t('panel.noSettings') }));
    body.querySelector('.row:has(#startSel)').before(grid);
    enhanceAll(body);
  }
  const out = app.platform.outLabel();
  $('#outInfo').textContent = t(out.key, { name: out.name });
  $('#outPick').hidden = !app.platform.canPickFolder;
  $('#outReset').hidden = out.key !== 'out.folder';
  $('#startAll').disabled = !app.jobs.some((j) => ['idle', 'failed', 'canceled'].includes(j.state) && j.to);
  renderAllTo();
}

// «Всё в [формат]»: только форматы, доступные всем файлам очереди
function renderAllTo() {
  const slot = $('#allToSlot');
  const ready = app.jobs.filter((j) => !['running', 'waiting'].includes(j.state));
  const common = ready.length ? jobTargets(ready[0]).filter((x) => ready.every((j) => jobTargets(j).includes(x))) : [];
  slot.innerHTML = '';
  const show = common.length > 0 && ready.length >= 2;
  slot.parentElement.querySelector('.q-allto').hidden = !show;
  if (!show) return;
  const same = ready.every((j) => j.to === ready[0].to) ? ready[0].to : '';
  const b = formatButton(same, { id: 'allTo', label: same ? same.toUpperCase() : t('fmt.choose') });
  b.addEventListener('click', (e) => { e.stopPropagation(); openFormatPicker(b, { list: common, value: same, t, title: t('q.allTo'), onPick: (x) => setTarget(ready, x) }); });
  slot.append(b);
}

// Строка «Конвертировать [из] в [в]» - на главном выборе и над очередью
function renderWanted() {
  const desktop = app.platform.desktop;
  for (const [fromId, toId] of [['#homeFromSlot', '#homeToSlot'], ['#dropFromSlot', '#dropToSlot']]) {
    const fs = $(fromId), ts = $(toId);
    fs.innerHTML = ''; ts.innerHTML = '';
    const fromBtn = formatButton(app.wanted.from, { cls: 'from', label: app.wanted.from ? app.wanted.from.toUpperCase() : t('fmt.anyFile') });
    const toList = app.wanted.from ? targetsFor(app.wanted.from, { desktop }) : allTargets({ desktop });
    const toBtn = formatButton(app.wanted.to, { cls: 'to', label: app.wanted.to ? app.wanted.to.toUpperCase() : t('fmt.choose') });
    fromBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openFormatPicker(fromBtn, { list: allSources(), value: app.wanted.from, t, title: t('fmt.from'), allowAny: true, onPick: (x) => {
        app.wanted.from = x;
        if (x && app.wanted.to && !targetsFor(x, { desktop }).includes(app.wanted.to)) app.wanted.to = '';
        renderWanted();
      } });
    });
    toBtn.addEventListener('click', (e) => { e.stopPropagation(); openFormatPicker(toBtn, { list: toList, value: app.wanted.to, t, title: t('fmt.to'), onPick: (x) => { app.wanted.to = x; renderWanted(); } }); });
    fs.append(fromBtn); ts.append(toBtn);
  }
}

// Фильтр окна выбора файлов: формат из строки «из» или файлы, которые берёт инструмент
function setFileAccept(tool) {
  const inp = $('#fileInput');
  const exts = tool ? tool.accept : app.wanted.from ? [app.wanted.from] : null;
  if (exts) inp.setAttribute('accept', exts.map((x) => (x.includes('/') ? x : `.${x}`)).join(','));
  else inp.removeAttribute('accept');
}

function renderPopular() {
  // те же частые превращения - на стартовом экране и в пустом конвертере
  for (const id of ['#popular', '#popular2']) {
    const box = $(id);
    box.innerHTML = '';
    for (const [a, b] of popularPairs({ desktop: app.platform.desktop })) {
      const c = document.createElement('button');
      c.type = 'button';
      c.textContent = `${a.toUpperCase()} → ${b.toUpperCase()}`;
      c.dataset.from = a; c.dataset.to = b;
      c.addEventListener('click', () => { app.wanted = { from: a, to: b }; renderWanted(); setFileAccept(); pickFiles(); });
      box.append(c);
    }
  }
  renderKinds();
}

// Пустой конвертер (UI/UX П-677): виды файлов карточками - что умеет, какие форматы; щелчок - выбор файлов этого вида
function renderKinds() {
  const grid = $('#kindGrid');
  grid.innerHTML = '';
  for (const k of kindsOverview()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'kind-card surface';
    b.dataset.kind = k.kind;
    b.style.setProperty('--k', KIND_COLOR[k.kind]);
    b.setAttribute('aria-label', t('home.pickKind', { kind: t(`kind.${k.kind}`) }));
    const fm = k.shown.map((x) => `<span class="fmt-chip">${x.toUpperCase()}</span>`).join('') + (k.more ? `<span class="fmt-more dim">${t('home.more', { n: k.more })}</span>` : '');
    b.innerHTML = `<span class="kind-dot" aria-hidden="true"></span><b>${t(`kind.${k.kind}`)}</b><small>${t(`home.kindLine.${k.kind}`)}</small><span class="kind-fmts">${fm}</span>`;
    b.addEventListener('click', () => { setFileAccept({ accept: KIND_ACCEPT[k.kind] }); pickFiles(); });
    grid.append(b);
  }
}

async function pickFiles() {
  if (app.platform.desktop) { const files = await window.formatbox.pickFiles(); if (files.length) addFiles(files); }
  else $('#fileInput').click();
}

export function setView(v) {
  closePopups();
  app.view = v;
  for (const [name, id] of [['convert', '#viewConvert'], ['editor', '#viewEditor'], ['photo', '#viewPhoto'], ['tools', '#viewTools']]) $(id).hidden = name !== v;
  for (const b of document.querySelectorAll('.tabs [data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === v));
  if (v === 'editor') app.editor?.show();
  else app.editor?.hide();
  if (v === 'photo') app.photo?.show();
  renderModeHead();
  refreshFx();
}

function toolCtx() {
  return {
    t,
    run: (tool) => {
      if (tool.dialog) { $(tool.dialog).showModal(); return; }
      if (tool.view) { closeMenu(tool.view); tool.onOpen?.(app); return; }
      app.pendingTool = tool;
      setFileAccept(tool);
      pickFiles();
    },
  };
}

let renderPending = false;
function softRender() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => { renderPending = false; renderQueue(); });
}

function startJobs(list) {
  for (const job of list) {
    if (!job.to || ['running', 'waiting'].includes(job.state)) continue;
    app.platform.revoke(job.result);
    Object.assign(job, { state: 'waiting', progress: 0, error: null, result: null });
    job.qid = app.queue.add(job);
  }
  renderAll();
}

function wire() {
  $('#addFiles').addEventListener('click', (e) => { e.stopPropagation(); setFileAccept(); pickFiles(); });
  $('#fileInput').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  const drop = $('#drop');
  const zones = [drop, $('#menuDrop')];
  for (const zone of zones) {
    zone.addEventListener('click', (e) => { if (!e.target.closest('button')) { setFileAccept(); pickFiles(); } });
    zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === zone) { setFileAccept(); pickFiles(); } });
  }
  for (const target of [...zones, document.body]) {
    target.addEventListener('dragover', (e) => { e.preventDefault(); for (const z of zones) z.classList.add('over'); });
    target.addEventListener('dragleave', () => { for (const z of zones) z.classList.remove('over'); });
    target.addEventListener('drop', (e) => {
      e.preventDefault(); e.stopPropagation();
      for (const z of zones) z.classList.remove('over');
      if (e.dataTransfer?.files?.length) addFiles([...e.dataTransfer.files]);
    });
  }
  for (const b of document.querySelectorAll('.tabs [data-view]')) b.addEventListener('click', () => setView(b.dataset.view));
  $('#menuEditor').addEventListener('click', () => closeMenu('editor'));
  $('#menuTools').addEventListener('click', () => closeMenu('tools'));
  $('#menuPhoto').addEventListener('click', () => closeMenu('photo'));
  $('#themeSel').addEventListener('change', (e) => setTheme(e.target.value));
  $('#menuTheme').addEventListener('change', (e) => setTheme(e.target.value));
  for (const id of ['#themeBtn', '#menuThemeBtn']) $(id).addEventListener('click', (e) => openThemes(e.currentTarget));
  // карточка режима - ещё и место для файлов: видео на «Видеоредактор» сразу ложится на дорожку, фото - в фоторедактор
  for (const card of document.querySelectorAll('#menu .mode')) {
    card.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); card.classList.add('over'); });
    card.addEventListener('dragleave', () => card.classList.remove('over'));
    card.addEventListener('drop', (e) => {
      e.preventDefault(); e.stopPropagation();
      card.classList.remove('over');
      const files = [...(e.dataTransfer?.files || [])];
      const mode = card.dataset.mode;
      closeMenu(mode);
      if (!files.length) return;
      if (mode === 'editor') app.editor.addFiles(files);
      else if (mode === 'photo') app.photo.openFile(files[0]);
      else addFiles(files);
    });
  }
  new ResizeObserver(() => refreshFx()).observe(document.body);
  addEventListener('scroll', () => refreshFx(), { passive: true, capture: true });
  $('#langSel').addEventListener('change', (e) => setLanguage(e.target.value));
  for (const b of document.querySelectorAll('#menu .seg button')) b.addEventListener('click', () => setLanguage(b.dataset.lang));
  $('#menuStart').addEventListener('click', () => closeMenu('convert'));
  $('#menuAdd').addEventListener('click', (e) => { e.stopPropagation(); setFileAccept(); pickFiles(); });
  $('#menuHelp').addEventListener('click', openHelp);
  $('#helpBtn').addEventListener('click', openHelp);
  $('#helpClose').addEventListener('click', () => $('#helpDlg').close());
  $('#brandBtn').addEventListener('click', openMenu);
  addEventListener('resize', () => { if (!$('#menu').hidden) app.menu.resize(); });
  $('#startAll').addEventListener('click', () => startJobs(app.jobs.filter((j) => ['idle', 'failed', 'canceled'].includes(j.state))));
  $('#cancelAll').addEventListener('click', () => app.queue.cancelAll());
  $('#clearDone').addEventListener('click', () => {
    for (const j of app.jobs.filter((x) => ['done', 'canceled', 'failed'].includes(x.state))) removeJob(j.id);
    app.queue.clearFinished();
  });
  $('#outPick').addEventListener('click', async () => { try { await app.platform.pickFolder(); } catch { /* отказ */ } renderAll(); });
  $('#outReset').addEventListener('click', () => { app.platform.resetFolder(); renderAll(); });
  $('#text3dDlg').addEventListener('close', () => {
    if ($('#text3dDlg').returnValue !== 'ok') return;
    const text = $('#text3dText').value.trim();
    if (!text) return;
    const job = { id: app.nextId++, name: `${text.slice(0, 40)}.txt`, size: text.length, src: {}, ext: 'txt', kind: 'text3d', text, to: 'stl', opts: { heightMm: +$('#text3dHeight').value || 10 }, state: 'idle', progress: 0, view: {} };
    app.jobs.push(job);
    app.selected = new Set([job.id]);
    closeMenu('convert');
    renderAll();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F1') { e.preventDefault(); openHelp(); return; }
    if (e.key === 'Delete' && document.activeElement?.closest?.('#queue')) for (const j of selectedJobs()) if (!['running', 'waiting'].includes(j.state)) removeJob(j.id);
  });
}

async function boot() {
  app.platform = await makePlatform();
  // AVIF в списке только там, где canvas умеет его кодировать (Chromium и Electron - нет)
  app.caps = { avif: document.createElement('canvas').toDataURL('image/avif').startsWith('data:image/avif') };
  setLang(store.get('fb.lang', guessLang(navigator.languages)));
  $('#langSel').value = getLang();
  // тему уже поставил theme.js до первой отрисовки (и перенёс старое имя); здесь - только подписи и эффекты
  refreshFx();
  app.queue = createQueue({
    concurrency: 1,
    run: (job, ctl) => {
      const real = job.input;
      const runner = real.kind === 'text3d' ? runText3d : runJob;
      return runner(real, { ...ctl, platform: app.platform, progress: (p) => { real.progress = p; ctl.progress(p); } });
    },
    onChange: (q) => {
      const job = q.input;
      if (q.state === 'running' && job.state !== 'running') job.runs = (job.runs || 0) + 1;
      job.state = q.state === 'failed' ? 'failed' : q.state;
      if (q.state === 'done') { job.result = q.result; }
      if (q.state === 'failed') job.error = q.error;
      if (q.state === 'running' || q.state === 'waiting') softRender();
      else renderAll();
    },
  });
  app.startSelected = startJobs;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  app.menu = createMenuScene($('#menuScene'), {
    manual: params.get('manual') === '1', reduced, cardEl: $('#menu .menu-card'),
    calm: params.get('menucalm') === '0' ? -150 : undefined,   // ?menucalm=0 - машина заходит под карточку: только закон-контроль
    noteText: (k) => (k === 'litho' ? t('note.litho') : t(`preset.${k}`)),
  });
  app.openMenu = openMenu;
  app.closeMenu = closeMenu;
  app.openHelp = openHelp;
  app.editor = createEditor($('#editorRoot'), { app, t, toast });
  app.photo = createPhoto($('#photoRoot'), { app, t, toast });
  wire();
  applyI18n();
  app.setView = setView;
  setView(params.get('view') || 'convert');
  if (params.get('menu') !== '0') openMenu();
  document.body.dataset.ready = '1';
}

boot();
