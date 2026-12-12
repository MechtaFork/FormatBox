// Мутанты этапа 8 видеоредактора (звук) - законы tests/core/audiofx.test.js и окна tests/web/sound.spec.js
const T = 'tests/core/audiofx.test.js';
const A = 'web/core/audiofx.js';
const P = 'web/core/editplan.js';
const L = 'web/core/timeline.js';
const S = 'web/core/snap.js';
export default [
  { name: 'snd: eq unbounded', file: A, from: '  for (const k of Object.keys(EQ)) { const v = Math.round(+s[k]); if (Number.isFinite(v) && v !== 0) out[k] = clamp(v, -EQ_MAX, EQ_MAX); }', to: '  for (const k of Object.keys(EQ)) { const v = Math.round(+s[k]); if (Number.isFinite(v) && v !== 0) out[k] = v; }', test: T },
  { name: 'snd: any voice', file: A, from: '  if (VOICES.includes(s.voice)) out.voice = s.voice;', to: '  if (s.voice) out.voice = s.voice;', test: T },
  { name: 'snd: norm truthy', file: A, from: '  if (s.norm === true) out.norm = true;', to: '  if (s.norm) out.norm = true;', test: T },
  { name: 'snd: lock ignored', file: A, from: "  if (p.tracks && p.tracks.find((t) => t.id === tid)?.locked) return p;\n  const s = cleanSound", to: '  const s = cleanSound', test: T },
  { name: 'snd: bass shelf slope', file: A, from: '`lowshelf=f=${EQ.bass.f}:t=s:w=1:g=${s.bass}`', to: '`lowshelf=f=${EQ.bass.f}:t=q:w=1:g=${s.bass}`', test: T },
  { name: 'snd: mid q differs', file: A, from: "  mid: { type: 'peaking', f: 1000, q: 0.9 },", to: "  mid: { type: 'peaking', f: 1000, q: 1.4 },", test: T },
  { name: 'snd: treble at bass freq', file: A, from: "  treble: { type: 'highshelf', f: 6000 },", to: "  treble: { type: 'highshelf', f: 3000 },", test: T },
  { name: 'snd: shelf formula sign', file: A, from: '2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - s)', to: '2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - s)', test: T },
  { name: 'snd: telephone band wider', file: A, from: 'export const PHONE = { low: 300, high: 3400 };', to: 'export const PHONE = { low: 200, high: 3400 };', test: T },
  { name: 'snd: echo decay', file: A, from: 'export const ECHO = { delay: 0.06, inGain: 0.8, outGain: 0.88, decay: 0.4 };', to: 'export const ECHO = { delay: 0.06, inGain: 0.8, outGain: 0.88, decay: 0.3 };', test: T },
  { name: 'snd: pitch changes length', file: A, from: 'aresample=44100,atempo=${r3(1 / k)}`', to: 'aresample=44100`', test: T },
  { name: 'snd: denoise floor fixed', file: A, from: 'export const denoiseFloor = (k) => Math.round(-60 + k * 0.35);', to: 'export const denoiseFloor = () => -50;', test: T },
  { name: 'snd: norm target', file: A, from: "'loudnorm=I=-14:TP=-1.5:LRA=11'", to: "'loudnorm=I=-20:TP=-1.5:LRA=11'", test: T },
  { name: 'snd: plan sound after volume', file: P, from: "  const tail = `${sf ? `,${sf}` : ''},${volFilter(gain, vol)}${nf ? `,${nf}` : ''},${AFMT}`;", to: "  const tail = `,${volFilter(gain, vol)}${sf ? `,${sf}` : ''}${nf ? `,${nf}` : ''},${AFMT}`;", test: T },
  { name: 'snd: music sound lost', file: P, from: "...atempoChain(sp), ...(sf ? [sf] : []), volFilter(", to: '...atempoChain(sp), volFilter(', test: T },
  { name: 'snd: load drops video sound', file: L, from: '    if (Object.keys(snd).length) p =', to: '    if (false) p =', test: T },
  { name: 'snd: beats tempo octave', file: A, from: '    if (hv < 0.6 * acs[best]) break;', to: '    break;', test: T },
  { name: 'snd: beats grid not locked', file: A, from: '  for (let pass = 0; pass < 2; pass++) {', to: '  for (let pass = 0; pass < 0; pass++) {', test: T },
  { name: 'snd: beat marks ignore speed', file: A, from: '.map((b) => Math.round((a.start + (b - a.in) / sp) * 1000) / 1000);', to: '.map((b) => Math.round((a.start + (b - a.in)) * 1000) / 1000);', test: T },
  { name: 'snd: detach drops sound', file: 'web/core/tracks.js', from: ', ...(c.sound ? { sound: c.sound } : {}) };', to: ' };', test: T },
  { name: 'snd: magnet ignores beats', file: S, from: ', ...beatMarks(a)); }', to: '); }', test: T },
];

const E = 'web/app/editor.js';
const app = 'tests/web/sound.spec.js';
export const windowMutants = [
  { name: 'snd win: preview Q linear', file: E, from: "hp: mk('highpass', SND.PHONE.low, 20 * Math.log10(Math.SQRT1_2))", to: "hp: mk('highpass', SND.PHONE.low, Math.SQRT1_2)", app, grep: 'отклик' },
  { name: 'snd win: eq gain not set', file: E, from: '    for (const k of Object.keys(SND.EQ)) if (s[k]) { gr.eq[k].gain.value = s[k]; chain.push(gr.eq[k]); }', to: '    for (const k of Object.keys(SND.EQ)) if (s[k]) { chain.push(gr.eq[k]); }', app, grep: 'отклик' },
  { name: 'snd win: echo dry full', file: E, from: '    gr.dry.gain.value = echo ? SND.ECHO.inGain * SND.ECHO.outGain : 1;', to: '    gr.dry.gain.value = 1;', app, grep: 'отклик' },
  { name: 'snd win: no export-only note', file: E, from: '    if (s.voice && !SND.LIVE_VOICES.includes(s.voice)) off.push', to: '    if (false) off.push', app, grep: 'отклик' },
  { name: 'snd win: beats not stored', file: E, from: '      apply(SND.setBeats(P(), it.id, beats));', to: '      apply(P());', app, grep: 'метки ритма' },
  { name: 'snd win: beat lines missing', file: E, from: "for (const x of SND.beatMarks(a)) { const d = document.createElement('span'); d.className = 'beat';", to: "for (const x of []) { const d = document.createElement('span'); d.className = 'beat';", app, grep: 'метки ритма' },
];
