// Страница «Инструменты»: особые превращения карточками (картинка + одна строка). Нажали карточку - выбрали
// файл - он встал в очередь уже с нужными настройками (или открылось окно / видеоредактор).
import { PRESETS, applyPreset } from '../core/presets.js';
import { KIND_COLOR } from './picker.js';

const IMG = ['image/*', 'heic', 'svg'];
export const ACCEPT = { video: ['video/*', 'mkv', 'gif'], audio: ['audio/*', 'opus'], image: IMG, doc: ['pdf', 'docx', 'odt', 'rtf', 'doc', 'md', 'html', 'txt'], archive: ['zip', '7z', 'tar', 'gz', 'tgz', 'rar', 'xz', 'bz2'], mesh: ['stl', 'obj', '3mf', 'ply', 'glb'] };
const to3d = (mode) => ({ kinds: ['image'], accept: IMG, apply: (j) => ({ to: 'stl', preset: undefined, opts: { ...j.opts, to3d: mode } }) });

// Картинки карточек - свои, кодом (svg), цвет - вид файла
const ART = {
  text3d: '<path d="M20 50 34 14h8l14 36h-9l-3-8H32l-3 8z" style="fill:var(--k)"/><path d="M34 34h8l-4-11z" style="fill:var(--card)"/><path d="M56 50h6l-14-36h-6z" style="fill:var(--k)" opacity=".55"/><path d="M20 50l4 4h9l-4-4zM47 50l4 4h11l-4-4z" style="fill:var(--k)" opacity=".4"/>',
  litho: '<rect x="18" y="12" width="40" height="40" rx="4" style="fill:var(--k)" opacity=".25"/><circle cx="38" cy="27" r="7" style="fill:var(--k)"/><path d="M24 50c2-10 8-14 14-14s12 4 14 14z" style="fill:var(--k)"/><path d="M8 20l10 6M6 32h12M8 44l10-6" stroke="#f5b942" stroke-width="3" stroke-linecap="round"/>',
  keychain: '<circle cx="24" cy="20" r="9" fill="none" style="stroke:var(--k)" stroke-width="4"/><rect x="26" y="24" width="34" height="28" rx="9" style="fill:var(--k)"/><path d="M36 38l5 5 9-11" style="stroke:var(--card)" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  sign: '<rect x="10" y="22" width="56" height="30" rx="5" style="fill:var(--k)" opacity=".35"/><path d="M38 14l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" style="fill:var(--k)"/>',
  cookie: '<path d="M38 52S14 38 14 24a11 11 0 0 1 24-4 11 11 0 0 1 24 4c0 14-24 28-24 28z" fill="none" style="stroke:var(--k)" stroke-width="5" stroke-linejoin="round"/>',
  stencil: '<rect x="12" y="12" width="52" height="40" rx="5" style="fill:var(--k)"/><path d="M38 18l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" style="fill:var(--card)"/>',
  removeBg: '<rect x="12" y="12" width="52" height="40" rx="5" style="fill:var(--card)"/><path d="M12 17v5h5v-5zm10 0v5h5v-5zm10 0v5h5v-5zm10 0v5h5v-5zm10 0v5h5v-5zM17 22v5h5v-5zm10 0v5h5v-5zm10 0v5h5v-5zm10 0v5h5v-5zm10 0v5h5v-5z" style="fill:var(--k)" opacity=".25"/><circle cx="38" cy="32" r="12" style="fill:var(--k)"/>',
  watermark: '<rect x="12" y="12" width="52" height="40" rx="5" style="fill:var(--k)" opacity=".3"/><path d="M16 46l14-16 10 10 8-8 12 14" style="fill:var(--k)"/><text x="38" y="30" font-size="11" font-weight="700" text-anchor="middle" style="fill:var(--text)" opacity=".7" transform="rotate(-18 38 30)">©BOX</text>',
  photo: '<rect x="12" y="12" width="52" height="40" rx="5" style="fill:var(--k)" opacity=".3"/><circle cx="28" cy="25" r="5" style="fill:var(--k)"/><path d="M14 50l16-14 10 8 10-10 14 16z" style="fill:var(--k)"/><path d="M50 10l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" style="fill:var(--k)"/>',
  subs: '<rect x="10" y="12" width="56" height="40" rx="5" style="fill:var(--k)" opacity=".3"/><rect x="18" y="36" width="40" height="5" rx="2.5" style="fill:var(--k)"/><rect x="24" y="44" width="28" height="4" rx="2" style="fill:var(--k)" opacity=".7"/><path d="M38 16l2.2 5 5 2.2-5 2.2L38 31l-2.2-5.6-5-2.2 5-2.2z" style="fill:var(--k)"/>',
  join: '<rect x="8" y="16" width="18" height="14" rx="3" style="fill:var(--k)"/><rect x="8" y="36" width="18" height="14" rx="3" style="fill:var(--k)" opacity=".6"/><path d="M28 23c8 0 8 10 14 10M28 43c8 0 8-10 14-10" style="stroke:var(--k)" stroke-width="3" fill="none"/><rect x="42" y="24" width="26" height="18" rx="3" style="fill:var(--k)"/><path d="M52 29v8l6-4z" style="fill:var(--card)"/>',
};

function presetArt(p) {
  const big = { phone: '720p', discord10: '10', email20: '20', audioFromVideo: '♪', gif: 'GIF', mp3: 'MP3', cd: 'CD', nes: 'NES', gameboy: 'GB', web: 'WEB', image1mb: '1', icon: 'ICO', pdf: 'PDF', zip: 'ZIP', stl: 'STL' }[p.id] || p.to.toUpperCase();
  const unit = ['discord10', 'email20', 'image1mb'].includes(p.id) ? '<text x="38" y="50" font-size="9" font-weight="700" text-anchor="middle" style="fill:var(--k)">MB</text>' : '';
  const fs = big.length > 3 ? 15 : 20;
  return `<rect x="14" y="10" width="48" height="44" rx="10" style="fill:var(--k)" opacity=".2"/><text x="38" y="${unit ? 38 : 40}" font-size="${fs}" font-weight="800" text-anchor="middle" style="fill:var(--k)">${big}</text>${unit}`;
}

export const TOOLS = [
  { id: 'text3d', section: '3d', kind: 'mesh', dialog: '#text3dDlg', domId: 'toolText3d', title: 'tool.text3d', line: 'tool.text3d.line' },
  { id: 'litho', section: '3d', kind: 'mesh', title: 'tool.litho', line: 'tool.litho.line', ...to3d('litho') },
  { id: 'keychain', section: '3d', kind: 'mesh', title: 'tool.keychain', line: 'tool.keychain.line', ...to3d('keychain') },
  { id: 'sign', section: '3d', kind: 'mesh', title: 'tool.sign', line: 'tool.sign.line', ...to3d('sign') },
  { id: 'cookie', section: '3d', kind: 'mesh', title: 'tool.cookie', line: 'tool.cookie.line', ...to3d('cookie') },
  { id: 'stencil', section: '3d', kind: 'mesh', title: 'tool.stencil', line: 'tool.stencil.line', ...to3d('stencil') },
  { id: 'removeBg', section: 'media', kind: 'image', title: 'tool.removeBg', line: 'tool.removeBg.line', kinds: ['image'], accept: IMG, apply: (j) => ({ to: 'png', preset: undefined, opts: { ...j.opts, removeBg: true } }) },
  { id: 'watermark', section: 'media', kind: 'image', title: 'tool.watermark', line: 'tool.watermark.line', kinds: ['image'], accept: IMG, apply: (j) => ({ preset: undefined, opts: { ...j.opts, watermark: { text: 'FormatBox', opacity: 0.35 } } }) },
  { id: 'join', section: 'media', kind: 'video', domId: 'toolJoin', title: 'tool.join', line: 'tool.join.line', view: 'editor',
    onOpen: (app) => { const vids = app.jobs.filter((j) => app.selected.has(j.id) && j.kind === 'video'); if (vids.length) app.editor.addJobs(vids); } },
  { id: 'photo', section: 'media', kind: 'image', domId: 'toolPhoto', title: 'tool.photo', line: 'tool.photo.line', view: 'photo' },
  { id: 'subs', section: 'media', kind: 'video', domId: 'toolSubs', title: 'tool.subs', line: 'tool.subs.line', view: 'editor', onOpen: (app) => app.editor.openAi() },
  ...PRESETS.map((p) => ({
    id: `preset-${p.id}`, preset: p.id, section: 'presets', kind: p.kinds[0], title: `preset.${p.id}`, line: `preset.line.${p.id}`,
    kinds: p.kinds, accept: p.kinds.flatMap((k) => ACCEPT[k] || []), apply: (j) => applyPreset(j, p.id),
  })),
];

export function renderTools(root, { t, run }) {
  root.innerHTML = `<div class="tools-head"><h2>${t('tools.title')}</h2><p class="dim">${t('tools.lead')}</p></div>`;
  for (const [section, key] of [['3d', 'tools.3d'], ['media', 'tools.media'], ['presets', 'tools.presets']]) {
    const sec = document.createElement('section');
    sec.className = 'tools-sec';
    sec.innerHTML = `<h3>${t(key)}</h3>`;
    const grid = document.createElement('div');
    // 6 карточек - два ряда по три (12.12: при 5 в ряд шестая висела одна)
    const n = TOOLS.filter((x) => x.section === section).length;
    grid.className = `tool-grid${section === 'presets' ? ' small' : ''}${n === 6 ? ' six' : ''}`;
    for (const tool of TOOLS.filter((x) => x.section === section)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tool-card surface';
      b.dataset.tool = tool.id;
      if (tool.domId) b.id = tool.domId;
      b.style.setProperty('--k', KIND_COLOR[tool.kind] || '#8a8fa3');
      const art = tool.preset ? presetArt(PRESETS.find((p) => p.id === tool.preset)) : ART[tool.id];
      b.innerHTML = `<svg class="tool-art" viewBox="0 0 76 64" aria-hidden="true">${art}</svg><b>${t(tool.title)}</b><small>${t(tool.line)}</small>`;
      b.addEventListener('click', () => run(tool));
      grid.append(b);
    }
    sec.append(grid);
    root.append(sec);
  }
}
