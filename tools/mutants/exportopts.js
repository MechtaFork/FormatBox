// Мутанты этапа 10 видеоредактора (экспорт) - законы tests/core/exportopts.test.js и окна tests/web/export.spec.js
const T = 'tests/core/exportopts.test.js';
const X = 'web/core/exportopts.js';
const P = 'web/core/editplan.js';
export default [
  { name: 'eo: any format', file: X, from: '    format: FORMATS.includes(o.format) ? o.format : DEFAULT_OPTS.format,', to: '    format: o.format || DEFAULT_OPTS.format,', test: T },
  { name: 'eo: any fps', file: X, from: '    fps: FPS.includes(Number(o.fps)) ? Number(o.fps) : DEFAULT_OPTS.fps,', to: '    fps: Number(o.fps) || DEFAULT_OPTS.fps,', test: T },
  { name: 'eo: no 4096 cap', file: X, from: '  if (Math.max(w, h) * k > LONG_MAX) k = LONG_MAX / Math.max(w, h);', to: '', test: T },
  { name: 'eo: odd size', file: X, from: 'const even = (v) => Math.max(2, Math.round(v / 2) * 2);', to: 'const even = (v) => Math.max(2, Math.round(v));', test: T },
  { name: 'eo: gif not capped', file: X, from: "  if (opts.format === 'gif') short = Math.min(short, GIF_SHORT);", to: '', test: T },
  { name: 'eo: gif fps 15', file: X, from: 'GIF_FPS = 12.5;', to: 'GIF_FPS = 15;', test: T },
  { name: 'eo: webm crf as x264', file: X, from: "export const crfOf = (o) => { const q = cleanOpts(o); return q.format === 'webm' ? CRF.vp8[q.quality] : CRF.x264[q.quality]; };", to: 'export const crfOf = (o) => { const q = cleanOpts(o); return CRF.x264[q.quality]; };', test: T },
  { name: 'eo: webm in vp9 (crashes in wasm)', file: X, from: "case 'webm': return [...m, '-c:v', 'libvpx',", to: "case 'webm': return [...m, '-c:v', 'libvpx-vp9',", test: T },
  { name: 'eo: webm sound opus (crashes in wasm)', file: X, from: "'-c:a', 'libvorbis', '-q:a', String(VORBIS_Q[q.quality])]", to: "'-c:a', 'libopus']", test: T },
  { name: 'eo: mp3 as aac', file: X, from: "case 'mp3': return [...m, '-c:a', 'libmp3lame',", to: "case 'mp3': return [...m, '-c:a', 'aac',", test: T },
  { name: 'eo: plan ignores resolution', file: P, from: '  if (ow !== w || oh !== h) { graph.push(', to: '  if (false) { graph.push(', test: T },
  { name: 'eo: gif keeps sound', file: P, from: "'[gp2][gpal]paletteuse=dither=bayer:bayer_scale=4[vg]', '[aout]anullsink');\n    vo = 'vg'; ao = null;", to: "'[gp2][gpal]paletteuse=dither=bayer:bayer_scale=4[vg]', '[aout]anullsink');\n    vo = 'vg';", test: T },
  { name: 'eo: audio only keeps picture', file: P, from: '  if (isAudioOnly(opts)) { graph.push(`[${vo}]nullsink`); vo = null; }', to: '', test: T },
  { name: 'eo: plan gif fps uncapped', file: P, from: "const fps = opts.format === 'gif' ? Math.min(fps0, GIF_FPS) : fps0;", to: 'const fps = fps0;', test: T },
  { name: 'ee: source count unchecked', file: 'electron/backend/editexport.js', from: "  if (sources.video.length !== p0.video.length ||", to: '  if (false ||', test: 'tests/core/editexport.test.js' },
  { name: 'ee: audio not probed', file: 'electron/backend/editexport.js', from: "(c.kind === 'video' ? { ...c, hasAudio: await hasA(sources.video[k]) } : c)", to: '(c)', test: 'tests/core/editexport.test.js' },
  { name: 'ee: options ignored', file: 'electron/backend/editexport.js', from: '{ output, ...o });', to: '{ output });', test: 'tests/core/editexport.test.js' },
  { name: 'ee: name without tag', file: 'electron/backend/editexport.js', from: "saveResult(path.join(tmp, output), out.source, ext, out.dir, 'edit');", to: "saveResult(path.join(tmp, output), out.source, ext, out.dir, '');", test: 'tests/core/editexport.test.js' },
  { name: 'ee: temp left behind', file: 'electron/backend/editexport.js', from: '    fs.rmSync(tmp, { recursive: true, force: true });', to: '', test: 'tests/core/editexport.test.js' },
];

const E = 'web/app/editor.js';
const app = 'tests/web/export.spec.js';
export const windowMutants = [
  { name: 'eo win: label always MP4', file: E, from: "const exportLabel = () => `${t('ed.export')} ${exportOpts.format.toUpperCase()}`;", to: "const exportLabel = () => `${t('ed.export')} MP4`;", app, grep: 'настройки экспорта' },
  { name: 'eo win: options not remembered', file: E, from: "    try { localStorage.setItem('fb.exportOpts', JSON.stringify(exportOpts)); } catch { /* приватный режим */ }", to: '', app, grep: 'настройки экспорта' },
  { name: 'eo win: export ignores options', file: E, from: "      const plan = exportPlan(q, names, { output: `edit.${ext}`, ...exportOpts });", to: "      const plan = exportPlan(q, names, { output: `edit.${ext}`, format: exportOpts.format });", app, grep: 'WEBM 720p' },
  { name: 'eo win: cancel does nothing', file: E, from: "  $('#edExportCancel').addEventListener('click', () => exportCtl?.abort());", to: '', app, grep: 'Остановить' },
  { name: 'eo win: cancel not passed', file: E, from: '`edit.${ext}`, { signal,', to: '`edit.${ext}`, {', app, grep: 'Остановить' },
];
