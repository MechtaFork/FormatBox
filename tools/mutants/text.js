// Мутанты этапа 6 видеоредактора (текст) - законы tests/core/text.test.js и окна tests/web/text.spec.js
const T = 'tests/core/text.test.js';
const X = 'web/core/text.js';
const P = 'web/core/editplan.js';
const L = 'web/core/timeline.js';
export default [
  { name: 'text: align any string', file: X, from: "  if ('align' in patch) n.align = ALIGNS.includes(patch.align) ? patch.align : 'center';", to: "  if ('align' in patch) n.align = patch.align;", test: T },
  { name: 'text: x unbounded', file: X, from: "  if ('x' in patch) n.x = clamp(num(patch.x, f.x), 0, 1);", to: "  if ('x' in patch) n.x = num(patch.x, f.x);", test: T },
  { name: 'text: outline width unbounded', file: X, from: 'w: clamp(Math.round(num(patch.outline.w, 12)), 0, 40) } : null;', to: 'w: Math.round(num(patch.outline.w, 12)) } : null;', test: T },
  { name: 'text: unknown animation kept', file: X, from: '    const one = (v, list) => (v && list.includes(v.type) ?', to: '    const one = (v, list) => (v ?', test: T },
  { name: 'text: animations longer than caption', file: X, from: '  if (din + dout > D) {', to: '  if (false) {', test: T },
  { name: 'text: entrance keeps full alpha', file: X, from: "  const apply = (type, k) => {               // k: 0 - совсем «не здесь», 1 - на месте\n    alpha *= k;\n", to: "  const apply = (type, k) => {               // k: 0 - совсем «не здесь», 1 - на месте\n", test: T },
  { name: 'text: exit slides the wrong way', file: X, from: '    if (SLIDE[type]) { dx -= SLIDE[type][0] * (1 - e); dy -= SLIDE[type][1] * (1 - e); }', to: '    if (SLIDE[type]) { dx += SLIDE[type][0] * (1 - e); dy += SLIDE[type][1] * (1 - e); }', test: T },
  { name: 'text: exit size ignored', file: X, from: 'dy -= SLIDE[type][1] * (1 - e); }\n    if (SCALE0[type]) scale *= SCALE0[type] + (1 - SCALE0[type]) * e;', to: 'dy -= SLIDE[type][1] * (1 - e); }', test: T },
  { name: 'text: animation curve too rough', file: X, from: '  const add = (a, b) => { for (let j = 0; j <= STEPS; j++) { const t = a + ((b - a) * j) / STEPS;', to: '  const add = (a, b) => { for (let j = 0; j <= 1; j++) { const t = a + ((b - a) * j) / 1;', test: T },
  { name: 'text: plan PNG not looped', file: P, from: "    if (anim) args.push('-loop', '1', '-framerate', String(fps), '-t', r3(total), '-i', files.text[k]);", to: "    if (false) args.push('-loop', '1', '-framerate', String(fps), '-t', r3(total), '-i', files.text[k]);", test: T },
  { name: 'text: plan fade in from zero', file: P, from: '      if (din > 0) chain.push(`fade=t=in:st=${r3(x.start)}:d=${r3(din)}:alpha=1`);', to: '      if (din > 0) chain.push(`fade=t=in:st=0:d=${r3(din)}:alpha=1`);', test: T },
  { name: 'text: plan fade out lost', file: P, from: '      if (dout > 0) chain.push(`fade=t=out:', to: '      if (false) chain.push(`fade=t=out:', test: T },
  { name: 'text: plan slide lost', file: P, from: "    const place = anim && needsSlide(x) ?", to: '    const place = false ?', test: T },
  { name: 'text: plan size lost', file: P, from: '      if (big) {\n        const { cx, cy } = textCenter(x, w, h);', to: '      if (false) {\n        const { cx, cy } = textCenter(x, w, h);', test: T },
  { name: 'text: style ignored on update', file: L, from: "      if (Object.keys(patch).some((k) => k in TEXT_STYLE || k === 'y')) {", to: '      if (false) {', test: T },
  { name: 'text: preset keeps own place', file: L, from: '{ n.pos = patch.pos; delete n.y; }', to: '{ n.pos = patch.pos; }', test: T },
  { name: 'text: template ignored', file: L, from: '  return tpl ? updateText(p, id, tpl) : p;', to: '  return p;', test: T },
];

const E = 'web/app/editor.js';
const app = 'tests/web/text.spec.js';
export const windowMutants = [
  { name: 'text win: background not drawn', file: E, from: '  if (s.bg) {\n    const bx = mx - blockW / 2 - pad,', to: '  if (false) {\n    const bx = mx - blockW / 2 - pad,', app, grep: 'Субтитры' },
  { name: 'text win: preview without animation', file: E, from: '      drawCaption(cx, x, W, H, TX.animAt(x, time));', to: '      drawCaption(cx, x, W, H);', app, grep: 'Вверх' },
  { name: 'text win: animation alpha ignored', file: E, from: '    cx.globalAlpha *= a.alpha;\n', to: '', app, grep: 'Вверх' },
  { name: 'text win: caption not clickable', file: E, from: "    for (const x of [...T.textsAt(p, time)].reverse()) if (inside(captionBox(cx, x, W, H))) return { track: 'text', id: x.id };\n", to: '', app, grep: 'тянется мышью' },
  { name: 'text win: wheel ignores caption', file: E, from: "    if (!s || !['overlay', 'video', 'text'].includes(s.track)", to: "    if (!s || !['overlay', 'video'].includes(s.track)", app, grep: 'тянется мышью' },
  { name: 'text win: align buttons all center', file: E, from: '    for (const a of TX.ALIGNS) tg(row2, `ed.align.${a}`, s.align === a, () => up({ align: a }));', to: "    for (const a of TX.ALIGNS) tg(row2, `ed.align.${a}`, s.align === a, () => up({ align: 'center' }));", app, grep: 'тянется мышью' },
  { name: 'text win: outline 0 keeps outline', file: E, from: "up({ outline: v > 0 ? { color: ol?.color || '#000000', w: v } : null })", to: "up({ outline: { color: ol?.color || '#000000', w: v } })", app, grep: 'тянется мышью' },
  { name: 'text win: export PNG animated twice', file: E, from: '    drawCaption(c.getContext(\'2d\'), x, W, H);', to: "    drawCaption(c.getContext('2d'), x, W, H, { alpha: 0.2, dx: 0, dy: 0, scale: 1 });", app, grep: 'ffmpeg.wasm' },
];
