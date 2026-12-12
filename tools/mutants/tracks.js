// Мутанты этапа 2 видеоредактора (дорожки): ядро - tests/core/tracks.test.js, окно - tests/web/tracks.spec.js
const T = 'tests/core/tracks.test.js';
const K = 'web/core/tracks.js';
const L = 'web/core/timeline.js';
const P = 'web/core/editplan.js';
const S = 'web/core/snap.js';
export default [
  { name: 'tracks: main track removable', file: K, from: "  if (!t || t.kind === 'main') return p;", to: '  if (!t) return p;', test: T },
  { name: 'tracks: last audio track removable', file: K, from: "  if ((t.kind === 'audio' || t.kind === 'text') && tracksOf(p, t.kind).length < 2) return p;\n", to: '', test: T },
  { name: 'tracks: items stay after track removal', file: K, from: ', [items]: p[items].filter((x) => x.track !== id) };', to: ' };', test: T },
  { name: 'tracks: track volume not clamped', file: K, from: "  if ('volume' in patch) n.volume = clamp(num(patch.volume, t.volume), 0, 2);", to: "  if ('volume' in patch) n.volume = num(patch.volume, t.volume);", test: T },
  { name: 'tracks: move to other kind allowed', file: K, from: 'ITEMS_OF[dest.kind] !== items || ', to: '', test: T },
  { name: 'tracks: overlay edit ignores lock', file: K, from: "  if (!o || isLocked(p, 'overlay', id)) return p;\n  const n = { ...o };", to: '  if (!o) return p;\n  const n = { ...o };', test: T },
  { name: 'tracks: overlay x not clamped', file: K, from: "  if ('x' in patch) n.x = clamp(num(patch.x, o.x), 0, 1);", to: "  if ('x' in patch) n.x = num(patch.x, o.x);", test: T },
  { name: 'tracks: overlay scale not clamped', file: K, from: "n.scale = clamp(num(patch.scale, o.scale), SCALE[0], SCALE[1]);", to: 'n.scale = num(patch.scale, o.scale);', test: T },
  { name: 'tracks: hidden overlay drawn', file: K, from: ".filter((x) => !x.hidden).map((x) => x.id);\n  return p.overlay", to: '.map((x) => x.id);\n  return p.overlay', test: T },
  { name: 'tracks: overlays not ordered', file: K, from: '    .sort((a, b) => order.indexOf(a.track) - order.indexOf(b.track))\n', to: '', test: T },
  { name: 'tracks: overlay rect from corner', file: K, from: '  return { x: o.x * W - w / 2, y: o.y * H - h / 2, w, h };', to: '  return { x: o.x * W, y: o.y * H, w, h };', test: T },
  { name: 'tracks: detach keeps clip sound', file: K, from: "  const off = (x) => (x.id === id ? { ...x, audioOff: true } : x);", to: '  const off = (x) => x;', test: T },
  { name: 'tracks: detached sound at zero', file: K, from: "  const start = items === 'video' ? layout(q).find((x) => x.id === id).start : c.start;", to: '  const start = 0;', test: T },
  { name: 'tracks: detached sound without speed', file: K, from: 'in: c.in, out: c.out, speed: c.speed, start,', to: 'in: c.in, out: c.out, speed: 1, start,', test: T },
  // 12.12: прежний мутант (первая дорожка вместо незапертой) ловила проверка ниже - равносильный; теперь бьём саму проверку
  { name: 'tracks: detach onto locked track', file: K, from: "  if (!t || t.kind !== 'audio' || t.locked) { q = addTrack(q, 'audio');", to: "  if (!t || t.kind !== 'audio') { q = addTrack(q, 'audio');", test: T },
  { name: 'tracks: muted track still heard', file: K, from: '  return !t || t.muted ? 0 : t.volume;', to: '  return !t ? 0 : t.volume;', test: T },
  { name: 'timeline: main lock ignored by trim', file: L, from: "  if (!p.video.some((c) => c.id === id) || mainLocked(p)) return p;\n  return { ...p, video: p.video.map", to: '  if (!p.video.some((c) => c.id === id)) return p;\n  return { ...p, video: p.video.map', test: T },
  { name: 'timeline: split on locked main', file: L, from: 'export function splitAt(p, t) {\n  if (mainLocked(p)) return p;', to: 'export function splitAt(p, t) {', test: T },
  { name: 'timeline: audio lock ignored', file: L, from: "  if (!p.audio.some((a) => a.id === id) || audioLocked(p, id)) return p;", to: '  if (!p.audio.some((a) => a.id === id)) return p;', test: T },
  { name: 'timeline: hidden text shown', file: L, from: " && !(p.tracks && p.tracks.find((k) => k.id === x.track)?.hidden));", to: ');', test: T },
  { name: 'timeline: duration without overlays', file: L, from: '  for (const o of p.overlay || []) d = Math.max(d, o.start + (o.out - o.in) / o.speed);\n', to: '', test: T },
  { name: 'timeline: audio speed ignored in duration', file: L, from: 'd = Math.max(d, a.start + (a.out - a.in) / (a.speed || 1));', to: 'd = Math.max(d, a.start + (a.out - a.in));', test: T },
  { name: 'timeline: v2 load drops overlays', file: L, from: "  for (const o of d.v === 2 ? d.overlay : []) p = loadOverlay(p, o, tr(o, 'overlay'));\n", to: '', test: T },
  { name: 'timeline: v2 load drops track props', file: L, from: 'muted: Boolean(t.muted), hidden: Boolean(t.hidden)', to: 'muted: false, hidden: Boolean(t.hidden)', test: T },
  { name: 'timeline: v1 not accepted', file: L, from: "(d.v !== 1 && d.v !== 2)", to: '(d.v !== 2)', test: T },
  { name: 'timeline: detached flag lost on load', file: L, from: '    if (c.audioOff) p = { ...p, video: p.video.map((v) => (v.id === id ? { ...v, audioOff: true } : v)) };\n', to: '', test: T },
  { name: 'snap: overlay edges not points', file: S, from: '  for (const o of p.overlay || []) if (!skip.has(o.id)) pts.push(o.start, o.start + (o.out - o.in) / o.speed);\n', to: '', test: T },
  { name: 'snap: locked tracks ripple', file: S, from: '  const move = (x, fn) => (locked.has(x.track) ? x : fn(x));', to: '  const move = (x, fn) => fn(x);', test: T },
  { name: 'plan: muted audio track exported', file: P, from: '    if (tp.muted || !(tp.volume > 0)) return;            // заглушённая дорожка - файл не нужен\n', to: '', test: T },
  { name: 'plan: hidden overlay drawn', file: P, from: '    if (!tp.hidden) {\n      const bw', to: '    if (true) {\n      const bw', test: T },
  { name: 'plan: detached clip sound kept', file: P, from: " && !c.audioOff && mainGain > 0) {", to: ' && mainGain > 0) {', test: T },
  { name: 'plan: hidden text drawn', file: P, from: '    if (trackProps(p, x.track).hidden) return;\n', to: '', test: T },
  { name: 'plan: main hidden still shows', file: P, from: "    if (main.hidden) { graph.push(`[${v}]drawbox=c=black:t=fill[vhid]`); v = 'vhid'; }\n", to: '', test: T },
  { name: 'plan: overlays in input order', file: P, from: '.sort((x, y) => order.indexOf(x.o.track) - order.indexOf(y.o.track));', to: ';', test: T },
  { name: 'plan: audio speed lost', file: P, from: "'asetpts=PTS-STARTPTS', ...atempoChain(sp), ...(sf ? [sf] : []), volFilter(", to: "'asetpts=PTS-STARTPTS', ...(sf ? [sf] : []), volFilter(", test: T },
];

const E = 'web/app/editor.js';
const app = 'tests/web/tracks.spec.js';
export const windowMutants = [
  { name: 'tracks win: overlay not drawn', file: E, from: "    for (const { o, srcT } of K.overlaysAt(p, time)) drawOverlay(KF.atTime('overlay', o, time - o.start), srcT);\n", to: '', app, grep: 'поверх: в кадре' },
  { name: 'tracks win: overlay ignores opacity', file: E, from: '    const a0 = alpha * (over ? c.opacity : f.opacity);', to: '    const a0 = alpha * (over ? 1 : f.opacity);', app, grep: 'поверх: в кадре' },
  { name: 'tracks win: overlay at the playhead ignored', file: E, from: "{ track: overlayTarget(p), start: time });", to: "{ track: overlayTarget(p), start: 0 });", app, grep: 'поверх: в кадре' },
  { name: 'tracks win: head heights off', file: 'web/app.css', from: '.ed-th.overlay { height: 52px; }', to: '.ed-th.overlay { height: 44px; }', app, grep: 'шапки дорожек' },
  { name: 'tracks win: no placeholder slot', file: E, from: "      if (!tg) { const ph = document.createElement('span'); ph.className = 'ed-tbtn ph'; hd.append(ph); continue; }", to: '      if (!tg) continue;', app, grep: 'шапки дорожек на одной высоте со своими полосами, сколько дорожек ни добавь \\(1600\\)' },
  // 12.12: «запертый тянется» равносилен - ядро само не даёт править; бьём вид запертой дорожки
  { name: 'tracks win: locked lane not marked', file: E, from: "${tr.locked ? ' locked' : ''}", to: '', app, grep: 'замок' },
  { name: 'tracks win: locked inspector editable', file: E, from: "    if (locked) for (const el of box.querySelectorAll('input, select, textarea, button')) el.disabled = true;\n", to: '', app, grep: 'замок' },
  { name: 'tracks win: mute button does nothing', file: E, from: '      b.addEventListener(\'click\', () => apply(K.setTrack(P(), tr.id, { [key]: !tr[key] })));', to: "      b.addEventListener('click', () => {});", app, grep: 'заглушить' },
  { name: 'tracks win: detach button missing', file: E, from: "      if (it.hasAudio && !it.audioOff && it.kind === 'video' && !it.reverse && !it.curve) box.append(actBtn('ed.detach', () => apply(K.detachAudio(p, 'video', id))));\n", to: '', app, grep: 'заглушить' },
  { name: 'tracks win: drop on other lane ignored', file: E, from: '        if (lane && lane.dataset.tid && K.ITEMS_OF[lane.dataset.kind] === track) next = K.moveToTrack(next, track, id, lane.dataset.tid);', to: '', app, grep: 'перенос' },
  { name: 'tracks win: overlay file not exported', file: E, from: '        files.push({ name, bytes });\n        names.overlay.push(name);', to: '        names.overlay.push(name);', app, grep: 'экспорт с «поверх»' },
];
