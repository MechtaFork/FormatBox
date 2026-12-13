// Мутанты «Разрезать по сценам» - законы tests/core/scenes.test.js и tests/web/scenes.spec.js
const C = 'web/core/scenes.js', tc = 'tests/core/scenes.test.js', E = 'web/app/editor.js', app = 'tests/web/scenes.spec.js';
export default [
  { name: 'scn: no threshold', file: C, from: '    if (v < thresh) continue;\n', to: '', test: tc },
  { name: 'scn: no ratio', file: C, from: '    if (v < ratio * median(near)) continue;\n', to: '', test: tc },
  { name: 'scn: no min gap', file: C, from: '    if (times[i] - last < minGap) continue;\n', to: '', test: tc },
  { name: 'scn: cut one early', file: C, from: '    cuts.push(i); last = times[i];', to: '    cuts.push(i - 1); last = times[i];', test: tc },
  { name: 'scn: refine wrong way', file: C, from: '  return sigDistance(sigMid, sigLo) <= sigDistance(sigMid, sigHi) ? [mid, hi] : [lo, mid];', to: '  return sigDistance(sigMid, sigLo) <= sigDistance(sigMid, sigHi) ? [lo, mid] : [mid, hi];', test: tc },
  { name: 'scn: hist not normalized', file: C, from: '  for (let i = 0; i < 3 * BINS; i++) out[i] = hist[i] / (3 * n);', to: '  for (let i = 0; i < 3 * BINS; i++) out[i] = hist[i] / n;', test: tc },
  { name: 'scn: grid ignored', file: C, from: '  return Math.min(1, hc / 2) * 0.5 + Math.min(1, gr) * 0.5;', to: '  return Math.min(1, hc / 2);', test: tc },
  { name: 'scn: samples unbounded', file: C, from: '  const s = Math.max(step, len / MAX_SAMPLES);', to: '  const s = step;', test: tc },
  { name: 'scn: bad frame accepted', file: C, from: "  if (!(w > 0 && h > 0) || rgba.length < w * h * 4) throw new Error('bad-frame');\n", to: '', test: tc },
];
export const windowMutants = [
  { name: 'scn win: not applied', file: E, from: '      for (const c of cuts) q = T.splitAt(q, c);\n      apply(q);', to: '      for (const c of cuts) q = T.splitAt(q, c);', app, grep: 'Разрезать по сценам' },
  { name: 'scn win: no refine', file: E, from: '        for (let k = 0; k < 4; k++) [lo, hi] = SC.refineStep(', to: '        for (let k = 0; k < 0; k++) [lo, hi] = SC.refineStep(', app, grep: 'Разрезать по сценам' },
  { name: 'scn win: two undo steps', file: E, from: '      for (const c of cuts) q = T.splitAt(q, c);\n      apply(q);', to: '      for (const c of cuts) apply(T.splitAt(P(), c));', app, grep: 'Разрезать по сценам' },
];
