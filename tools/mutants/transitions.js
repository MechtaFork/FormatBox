// Мутанты этапа 7 видеоредактора (переходы) - законы tests/core/transitions.test.js и окна tests/web/transitions.spec.js
const T = 'tests/core/transitions.test.js';
const R = 'web/core/transitions.js';
const L = 'web/core/timeline.js';
const P = 'web/core/editplan.js';
export default [
  { name: 'trans: wipe left inverted', file: R, from: "    case 'wipeleft': return A(x > W * P ? 0 : 1);", to: "    case 'wipeleft': return A(x > W * P ? 1 : 0);", test: T },
  { name: 'trans: slide left the other way', file: R, from: "      const z = Math.trunc((type === 'slideleft' ? -P : P) * W);", to: "      const z = Math.trunc((type === 'slideleft' ? P : -P) * W);", test: T },
  { name: 'trans: smooth weights not flipped', file: R, from: "    case 'smoothleft': return A(1 - smoothstep(0, 1, 1 + x / W - P * 2));", to: "    case 'smoothleft': return A(smoothstep(0, 1, 1 + x / W - P * 2));", test: T },
  { name: 'trans: circle crop squared', file: R, from: '      const z = Math.pow(2 * Math.abs(P - 0.5), 3) * Math.hypot(W / 2, H / 2);', to: '      const z = Math.pow(2 * Math.abs(P - 0.5), 2) * Math.hypot(W / 2, H / 2);', test: T },
  { name: 'trans: fade black phase', file: R, from: '      const phase = 0.2;', to: '      const phase = 0.4;', test: T },
  { name: 'trans: radial speed', file: R, from: '(P - 0.5) * (Math.PI * 2.5)', to: '(P - 0.5) * (Math.PI * 2)', test: T },
  { name: 'trans: dissolve threshold', file: R, from: "    case 'dissolve': return A(frand(x, y) * 2 + P * 2 - 1.5 >= 0.5 ? 1 : 0);", to: "    case 'dissolve': return A(frand(x, y) * 2 + P * 2 - 1.5 >= 0.8 ? 1 : 0);", test: T },
  { name: 'trans: legacy slide lost', file: R, from: 'export const normalize = (t) => (TRANSITIONS.includes(t) ? t : LEGACY[t] || null);', to: 'export const normalize = (t) => (TRANSITIONS.includes(t) ? t : null);', test: T },
  { name: 'trans: any name accepted', file: L, from: '  const tt = normTrans(type);', to: '  const tt = type;', test: T },
  { name: 'trans: plan always fade', file: P, from: 'xfade=transition=${p.video[k].trans.type}:', to: 'xfade=transition=fade:', test: T },
];

const E = 'web/app/editor.js';
const app = 'tests/web/transitions.spec.js';
export const windowMutants = [
  { name: 'trans win: preview crossfades everything', file: E, from: "      if (b && f.type !== 'fade') transitionFrame(", to: '      if (false) transitionFrame(', app, grep: 'Шторка влево' },
  { name: 'trans win: progress inverted', file: E, from: 'transitionFrame(a, f.aT, b, f.bT, f.type, 1 - f.mix);', to: 'transitionFrame(a, f.aT, b, f.bT, f.type, f.mix);', app, grep: 'Шторка влево' },
];
