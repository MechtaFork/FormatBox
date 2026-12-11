// Мутанты этапа 1 видеоредактора (шкала): привязка и удаление со сдвигом - законы tests/core/snap.test.js
const T = 'tests/core/snap.test.js';
const F = 'web/core/snap.js';
export default [
  { name: 'snap: first point, not the nearest', file: F, from: '(best === null || Math.abs(q - t) < Math.abs(best - t))', to: '(best === null)', test: T },
  { name: 'snap: tolerance ignored', file: F, from: 'if (Math.abs(q - t) <= tol && (best', to: 'if ((best', test: T },
  { name: 'snap: dragged sound sticks to itself', file: F, from: 'for (const a of p.audio) if (!skip.has(a.id)) pts.push', to: 'for (const a of p.audio) pts.push', test: T },
  { name: 'snap: no playhead point', file: F, from: '  if (Number.isFinite(playhead)) pts.push(playhead);\n', to: '', test: T },
  { name: 'snap: text edges missing', file: F, from: 'for (const x of p.text) if (!skip.has(x.id)) pts.push(x.start, x.end);', to: '', test: T },
  { name: 'snap: span only by its start', file: F, from: "if (b.to === null || (a.to !== null && Math.abs(a.to - start) <= Math.abs(b.to - start - len)))", to: 'if (a.to !== null || b.to === null)', test: T },
  { name: 'snap: span end moves the length', file: F, from: 'return { start: b.to - len, to: b.to };', to: 'return { start: b.to, to: b.to };', test: T },
  { name: 'ripple: sound and text stay', file: F, from: '  if (!ripple) return q;\n', to: '  return q;\n', test: T },
  { name: 'ripple: off still moves', file: F, from: '  if (!ripple) return q;\n', to: '', test: T },
  { name: 'ripple: text end not moved', file: F, from: 'end: Math.max(0, x.end - d)', to: 'end: x.end', test: T },
];
