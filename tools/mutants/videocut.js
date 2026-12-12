// Мутанты «Фон в видео» (п. 12) - законы tests/core/videocut.test.js (настоящие ffmpeg и u2netp), tracks.test.js, окно ПК bgcut.spec.js
const B = 'electron/backend/videocut.js', tb = 'tests/core/videocut.test.js', K = 'web/core/tracks.js', tk = 'tests/core/tracks.test.js';
const pc = 'tests/app/bgcut.spec.js', pcCfg = 'playwright.app.config.js';
export default [
  { name: 'vc: size not even', file: B, from: '  const even = (v) => Math.max(2, Math.round((v * k) / 2) * 2);', to: '  const even = (v) => Math.max(2, Math.round(v * k));', test: tb },
  { name: 'vc: size not capped', file: B, from: '  const k = Math.min(1, long / Math.max(w, h));', to: '  const k = 1;', test: tb },
  { name: 'vc: alpha inverted', file: B, from: '  for (let i = 0; i < w * h; i++) rgba[i * 4 + 3] = m[i];', to: '  for (let i = 0; i < w * h; i++) rgba[i * 4 + 3] = 255 - m[i];', test: tb },
  { name: 'vc: no alpha codec', file: B, from: "'-pix_fmt', 'yuva420p', '-b:v', '0'", to: "'-pix_fmt', 'yuv420p', '-b:v', '0'", test: tb },
  { name: 'vc: audio dropped', file: B, from: "'-map', '0:v', '-map', '1:a?',", to: "'-map', '0:v',", test: tb },
  { name: 'vc: whole clip', file: B, from: "const dec = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-ss', String(from), '-to', String(end), '-i', file,", to: "const dec = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-i', file,", test: tb },
  { name: 'vc: no cache', file: B, from: '  if (fs.existsSync(out) && fs.statSync(out).size > 0) return { path: out, cached: true, width: 0, height: 0 };\n', to: '', test: tb },
  { name: 'vc: part kept', file: B, from: '    fs.rmSync(tmp, { force: true });       // остановленная или упавшая копия не остаётся в кэше', to: '', test: tb },
  { name: 'vc: empty ok', file: B, from: "  if (!(end - from > 0)) throw new Error('empty-clip');", to: '', test: tb },
  { name: 'vc: name ignores part', file: B, from: "update(`${path.resolve(file)}|${st.size}|${Math.round(st.mtimeMs)}|${from}|${to}|${model}`)", to: "update(`${path.resolve(file)}|${st.size}|${Math.round(st.mtimeMs)}|${model}`)", test: tb },
  { name: 'vc: swap keeps in', file: K, from: "  const n = { ...c, src, name: name || c.name, dur: num(dur, 0), in: 0, out: len,", to: "  const n = { ...c, src, name: name || c.name, dur: num(dur, 0), in: c.in, out: c.in + len,", test: tk },
  { name: 'vc: swap ignores lock', file: K, from: "  if (!c || c.kind !== 'video' || isLocked(p, items, id) || !(num(dur, 0) > 0)) return p;", to: "  if (!c || c.kind !== 'video' || !(num(dur, 0) > 0)) return p;", test: tk },
  { name: 'vc: alpha lost on load', file: 'web/core/timeline.js', from: ' ...(o.alpha && !image ? { alpha: true } : {}),', to: '', test: tk },
  { name: 'vc: native vp9 decoder', file: 'web/core/editplan.js', from: "    else if (o.alpha) args.push('-c:v', 'libvpx-vp9', '-i', files.overlay[k]);", to: '', test: tk },
];
export const windowMutants = [
  { name: 'vc win: clip not swapped', file: 'web/app/editor.js', from: '      apply(q);\n      toast(t(\'ed.bgCutDone\'));', to: "      toast(t('ed.bgCutDone'));", app: pc, config: pcCfg, grep: 'Убрать фон' },
  // «путь копии потерян» равносилен: без пути экспорт шлёт байты копии (медленнее, итог тот же) - мутант убран
];
