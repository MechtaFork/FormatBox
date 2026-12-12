// Мутанты этапа 1 видеоредактора (шкала): привязка и удаление со сдвигом - законы tests/core/snap.test.js
const T = 'tests/core/snap.test.js';
const F = 'web/core/snap.js';
export default [
  { name: 'snap: first point, not the nearest', file: F, from: '(best === null || Math.abs(q - t) < Math.abs(best - t))', to: '(best === null)', test: T },
  { name: 'snap: tolerance ignored', file: F, from: 'if (Math.abs(q - t) <= tol && (best', to: 'if ((best', test: T },
  { name: 'snap: dragged sound sticks to itself', file: F, from: 'for (const a of p.audio) { if (!skip.has(a.id)) pts.push', to: 'for (const a of p.audio) { pts.push', test: T },
  { name: 'snap: no playhead point', file: F, from: '  if (Number.isFinite(playhead)) pts.push(playhead);\n', to: '', test: T },
  { name: 'snap: text edges missing', file: F, from: 'for (const x of p.text) if (!skip.has(x.id)) pts.push(x.start, x.end);', to: '', test: T },
  { name: 'snap: span only by its start', file: F, from: "if (b.to === null || (a.to !== null && Math.abs(a.to - start) <= Math.abs(b.to - start - len)))", to: 'if (a.to !== null || b.to === null)', test: T },
  { name: 'snap: span end moves the length', file: F, from: 'return { start: b.to - len, to: b.to };', to: 'return { start: b.to, to: b.to };', test: T },
  { name: 'ripple: sound and text stay', file: F, from: '  if (!ripple) return q;\n', to: '  return q;\n', test: T },
  { name: 'ripple: off still moves', file: F, from: '  if (!ripple) return q;\n', to: '', test: T },
  { name: 'ripple: text end not moved', file: F, from: 'end: Math.max(0, x.end - d)', to: 'end: x.end', test: T },
];

// Ядро части 2 (core/strip.js): миниатюры, волна, J/K/L, клавиши, выделение - законы tests/core/strip.test.js
const S = 'web/core/strip.js';
const ST = 'tests/core/strip.test.js';
const stripMutants = [
  { name: 'strip: thumbs floor instead of ceil', file: S, from: 'Math.max(1, Math.ceil(widthPx / thumbW))', to: 'Math.max(1, Math.floor(widthPx / thumbW))', test: ST },
  { name: 'strip: thumb past the out point', file: S, from: 'out.push(Math.min(last, Math.max(clip.in, t)));', to: 'out.push(Math.max(clip.in, t));', test: ST },
  { name: 'strip: thumb from cell start', file: S, from: 'const mid = Math.min(widthPx, (i + 0.5) * thumbW) / widthPx;', to: 'const mid = Math.min(widthPx, i * thumbW * 1.5) / widthPx;', test: ST },
  { name: 'strip: peaks only first channel', file: S, from: '  for (const ch of channels) {\n    for (let b = 0;', to: '  for (const ch of channels.slice(0, 1)) {\n    for (let b = 0;', test: ST },
  { name: 'strip: peaks signed', file: S, from: 'const v = Math.abs(ch[i]); if (v > m) m = v;', to: 'const v = ch[i]; if (v > m) m = v;', test: ST },
  { name: 'strip: peaks not clipped', file: S, from: 'out[b] = Math.min(1, m);', to: 'out[b] = m;', test: ST },
  { name: 'strip: slice takes the first peak', file: S, from: '    for (let i = a; i < z; i++) if (pk[i] > m) m = pk[i];', to: '    m = pk[a];', test: ST },
  { name: 'strip: wave height linear', file: S, from: 'return Math.max(0, Math.min(1, (db - WAVE_FLOOR) / -WAVE_FLOOR));', to: 'return Math.min(1, v);', test: ST },
  { name: 'strip: L from reverse keeps going back', file: S, from: "if (key === 'l') return rate <= 0 ? 1 : Math.min(SHUTTLE_MAX, rate * 2);", to: "if (key === 'l') return rate === 0 ? 1 : Math.min(SHUTTLE_MAX, rate * 2);", test: ST },
  { name: 'strip: J without limit', file: S, from: 'Math.max(-SHUTTLE_MAX, rate * 2)', to: 'rate * 2', test: ST },
  { name: 'strip: K does not stop', file: S, from: "  if (key === 'k') return 0;\n", to: '', test: ST },
  { name: 'strip: ctrl ignored in keys', file: S, from: 'Boolean(x.ctrl) === ctrl && ', to: '', test: ST },
  { name: 'strip: russian layout not mapped', file: S, from: "k = code.slice(3).toLowerCase();", to: 'k = k;', test: ST },
  { name: 'strip: selection keeps audio', file: S, from: "  for (const id of ids('audio')) q = removeAudio(q, id);\n", to: '', test: ST },
  { name: 'strip: selection video without ripple', file: S, from: "let q = removeClips(p, ids('video'), { ripple });", to: "let q = removeClips(p, ids('video'), { ripple: false });", test: ST },
  { name: 'strip: ctrl-click never removes', file: S, from: 'return sel.some(same) ? sel.filter((s) => !same(s)) : [...sel, item];', to: 'return sel.some(same) ? sel : [...sel, item];', test: ST },
  { name: 'strip: other track same id treated as same', file: S, from: 'const same = (s) => s.track === item.track && s.id === item.id;', to: 'const same = (s) => s.id === item.id;', test: ST },
];

// Окно этапа 1 (web/app/editor.js) - законы tests/web/editor.spec.js
const E = 'web/app/editor.js';
const app = 'tests/web/editor.spec.js';
const win = [
  { name: 'editor: audio drag without magnet', file: E, from: "        const s = snapSpan(Math.max(0, a.start + ds), K.audioLen(a), pts, tol);", to: "        const s = { start: Math.max(0, a.start + ds), to: null };", app, grep: 'звук, отпущенный' },
  { name: 'editor: magnet key does nothing', file: E, from: '    magnet: () => setMagnet(!magnet),', to: '    magnet: () => {},', app, grep: 'звук, отпущенный' },
  { name: 'editor: magnet tolerance 40 px', file: E, from: 'const SNAP_PX = 8;', to: 'const SNAP_PX = 40;', app, grep: 'звук, отпущенный' },
  { name: 'editor: playhead not a snap point', file: E, from: 'snapPoints(p0, { exclude, playhead: time })', to: 'snapPoints(p0, { exclude })', app, grep: 'магнит' },
  { name: 'editor: video edge not snapped', file: E, from: "else if (edge === 'r') { edgeSnap(lay0[vi].end); next", to: "else if (edge === 'r') { next", app, grep: 'край клипа видео' },
  { name: 'editor: no filmstrip', file: E, from: '      filmstrip(b, c, lay[i].len * k);\n', to: '', app, grep: 'миниатюры' },
  { name: 'editor: one thumb time for all', file: E, from: '      for (const tt of thumbTimes(c, widthPx, tw)) {', to: '      for (const tt of thumbTimes(c, widthPx, tw).map(() => c.in)) {', app, grep: 'миниатюры' },
  { name: 'editor: thumbs short of the clip end', file: E, from: 'for (const tt of thumbTimes(c, widthPx, tw)) {', to: 'for (const tt of thumbTimes(c, widthPx, tw).slice(0, -1)) {', app, grep: 'миниатюры' },
  { name: 'editor: thumb grabbed before the seek', file: E, from: '      await seekTo(g.el, tt);\n', to: '', app, grep: 'миниатюры' },
  { name: 'editor: no wave on audio clips', file: E, from: "        const cv = document.createElement('canvas'); cv.className = 'wave full'; b.prepend(cv);\n        waveJobs.push([cv, a.src, a.in, a.out, a.volume]);", to: "        const cv = document.createElement('canvas'); cv.className = 'wave full'; b.prepend(cv);", app, grep: 'волна' },
  { name: 'editor: wave ignores volume', file: E, from: '      const v = waveHeight(sl[i] * gain);', to: '      const v = waveHeight(sl[i]);', app, grep: 'волна' },
  { name: 'editor: video sound has no wave', file: E, from: "if (w && w !== 'wait') { const cv = document.createElement('canvas'); cv.className = 'wave'; b.append(cv);", to: "if (false) { const cv = document.createElement('canvas'); cv.className = 'wave'; b.append(cv);", app, grep: 'волна' },
  { name: 'editor: L ignored', file: E, from: "'shuttle-l': () => setRate(shuttle(rate, 'l')),", to: "'shuttle-l': () => setRate(rate || 1),", app, grep: 'J/K/L' },
  { name: 'editor: reverse plays forward', file: E, from: '    time += dt * rate;', to: '    time += dt * Math.abs(rate);', app, grep: 'J/K/L' },
  { name: 'editor: rate badge stays hidden', file: E, from: '    rb.hidden = rate === 0 || rate === 1;', to: '    rb.hidden = true;', app, grep: 'J/K/L' },
  { name: 'editor: ctrl-click replaces selection', file: E, from: '    const add = e.ctrlKey || e.metaKey || e.shiftKey;', to: '    const add = false;', app, grep: 'выделение нескольких' },
  { name: 'editor: delete only the last selected', file: E, from: '    const next = removeSelection(P(), sels);', to: '    const next = removeSelection(P(), sels.slice(-1));', app, grep: 'выделение нескольких' },
  { name: 'editor: select all only video', file: E, from: "    sels = ['video', 'audio', 'text'].flatMap(", to: "    sels = ['video'].flatMap(", app, grep: 'выделение нескольких' },
  // 12.12: «S через кнопку» стал равносильным после починки серой кнопки (draw обновляет её) - теперь S режет не там
  { name: 'editor: S splits at a fixed place', file: E, from: '    split: () => apply(T.splitAt(P(), time)),', to: '    split: () => apply(T.splitAt(P(), 0.5)),', app, grep: 'клавиши' },
  { name: 'editor: split button not refreshed on seek', file: E, from: '    $(\'#edSplit\').disabled = T.splitAt(p, time) === p;\n  }', to: '  }', app, grep: 'Разрезать' },
];

// mutate.js берёт default и windowMutants: сюда же ядро части 2 (у него поле test - идёт node --test)
export const windowMutants = [...stripMutants, ...win];
