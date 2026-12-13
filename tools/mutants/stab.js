// Мутанты «Стабилизация» - законы tests/core/clipfx.test.js, editexport.test.js (настоящий ffmpeg, vidstab), tests/web/scenes.spec.js
const C = 'web/core/clipfx.js', tc = 'tests/core/clipfx.test.js', B = 'electron/backend/editexport.js', te = 'tests/core/editexport.test.js';
export default [
  { name: 'stab: flag any', file: C, from: "  if ('stab' in patch) n.stab = Boolean(patch.stab);", to: "  if ('stab' in patch) n.stab = true;", test: tc },
  { name: 'stab: image too', file: C, from: "  if (f.stab && c.kind === 'video') out.push(stabFilter(usesVidstab(c) ? trf : null));", to: '  if (f.stab) out.push(stabFilter(usesVidstab(c) ? trf : null));', test: tc },
  { name: 'stab: vidstab on reverse', file: C, from: "export const usesVidstab = (c) => c.kind === 'video' && fx(c).stab && !fx(c).reverse;", to: "export const usesVidstab = (c) => c.kind === 'video' && fx(c).stab;", test: tc },
  { name: 'stab: trf ignored', file: C, from: "  return trf ? `vidstabtransform=input=${trf}:smoothing=30:optzoom=1` : 'deshake=rx=32:ry=32:edge=3';", to: "  return 'deshake=rx=32:ry=32:edge=3';", test: tc },
  { name: 'stab pc: no detect pass', file: B, from: '    stab[c.id] = trf;\n', to: '', test: te },
  // «ход пятится» (экспорт без доли первого прохода) ловится, только если первый проход успел дать ход - зависит от
  // скорости машины; мутант убран, чтобы не было «то пойман, то нет»; закон «ход не пятится» остался
];
export const windowMutants = [
  { name: 'stab win: button dead', file: 'web/app/editor.js', from: "const st = b('ed.stab', () => set({ stab: !f.stab }), f.stab);", to: "const st = b('ed.stab', () => {}, f.stab);", app: 'tests/web/scenes.spec.js', grep: 'Стабилизация' },
  { name: 'stab win: no note', file: 'web/app/editor.js', from: "    if (it.kind === 'video' && f.stab) { const n = document.createElement('p');", to: "    if (false) { const n = document.createElement('p');", app: 'tests/web/scenes.spec.js', grep: 'Стабилизация' },
];
