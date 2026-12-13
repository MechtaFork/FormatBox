// Мутанты этапа 9 видеоредактора (холст) - законы tests/core/canvas.test.js и окна tests/web/canvas.spec.js
const T = 'tests/core/canvas.test.js';
const C = 'web/core/canvas.js';
const P = 'web/core/editplan.js';
const L = 'web/core/timeline.js';
export default [
  { name: 'cv: 4:5 wrong', file: C, from: "'4:5': [1080, 1350]", to: "'4:5': [1080, 1440]", test: T },
  { name: 'cv: size odd', file: C, from: 'const even = (v) => Math.round(v / 2) * 2;', to: 'const even = (v) => Math.round(v);', test: T },
  { name: 'cv: size unbounded', file: C, from: '  return [clamp(even(w), SIZE_MIN, SIZE_MAX), clamp(even(h), SIZE_MIN, SIZE_MAX)];', to: '  return [even(w), even(h)];', test: T },
  { name: 'cv: custom size kept on preset', file: C, from: "  if (aspect !== 'custom') { const { size: _s, ...rest } = p; return { ...rest, aspect }; }", to: "  if (aspect !== 'custom') return { ...p, aspect };", test: T },
  { name: 'cv: any color', file: C, from: "color: HEX.test(String(b.color).toLowerCase()) ? String(b.color).toLowerCase() : BG_COLOR };", to: 'color: b.color };', test: T },
  { name: 'cv: blur unbounded', file: C, from: "return { kind: 'blur', blur: Number.isFinite(k) ? clamp(k, 1, 100) : 50 }; }", to: "return { kind: 'blur', blur: k }; }", test: T },
  { name: 'cv: plan bg ignored', file: P, from: '    if (bg) {\n      back = `bg${k}`;', to: '    if (false) {\n      back = `bg${k}`;', test: T },
  { name: 'cv: plan bg not centered', file: P, from: 'overlay=x=(W-w)/2:y=(H-h)/2:eof_action=pass', to: 'overlay=x=0:y=0:eof_action=pass', test: T },
  { name: 'cv: plan blur bg not cover', file: P, from: 'const cover = `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,fps=${fps}`;', to: 'const cover = `scale=${w}:${h},setsar=1,fps=${fps}`;', test: T },
  { name: 'cv: plan frame size ignores custom', file: C, from: "  if (p.aspect === 'custom') return cleanSize(p.size) || ASPECTS['16:9'];", to: "  if (p.aspect === 'custom') return ASPECTS['16:9'];", test: T },
  { name: 'cv: save keeps bg src', file: L, from: "...(p.bg ? { bg: strip(p.bg) } : {})", to: '...(p.bg ? { bg: p.bg } : {})', test: T },
  { name: 'cv: load drops bg', file: L, from: '  if (d.bg) p = setBg(p, { ...d.bg, src: null });', to: '', test: T },
  { name: 'cv: bg image never missing', file: L, from: "...(p.bg?.kind === 'image' ? [p.bg] : [])].filter((x) => !x.src)", to: '].filter((x) => !x.src)', test: T },
];

const E = 'web/app/editor.js';
const app = 'tests/web/canvas.spec.js';
export const windowMutants = [
  { name: 'cv win: preview ignores bg', file: E, from: '    if (!over) drawBackground(target, c, el, sx, sy, sw, sh, W, H, alpha);', to: '', app, grep: 'фон в просмотре' },
  { name: 'cv win: blur bg not blurred cover', file: E, from: '    const r = CV.coverRect(cw, ch, W + 2 * m3, H + 2 * m3);', to: '    const r = { x: 0, y: 0, w: 1, h: 1 };', app, grep: 'фон в просмотре' },
  { name: 'cv win: custom size fields missing', file: E, from: "    if (p.aspect === 'custom') {\n      const [w, h] = CV.frameSize(p);", to: "    if (false) {\n      const [w, h] = CV.frameSize(p);", app, grep: '6 видов' },
  { name: 'cv win: canvas fixed 16:9', file: E, from: '    const [w, hh] = CV.frameSize(P());', to: "    const [w, hh] = CV.ASPECTS['16:9'];", app, grep: '6 видов' },
];
