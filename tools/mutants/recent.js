// Мутанты этапа 11 видеоредактора (проект) - законы tests/core/recent.test.js и окна tests/web/project.spec.js
const T = 'tests/core/recent.test.js';
const R = 'web/core/recent.js';
export default [
  { name: 'rc: duplicates kept', file: R, from: '  return [entry, ...prev.filter((e) => e.id !== entry.id)].slice(0, RECENT_MAX);', to: '  return [entry, ...prev].slice(0, RECENT_MAX);', test: T },
  { name: 'rc: no cap', file: R, from: '  return [entry, ...prev.filter((e) => e.id !== entry.id)].slice(0, RECENT_MAX);', to: '  return [entry, ...prev.filter((e) => e.id !== entry.id)];', test: T },
  { name: 'rc: big kept', file: R, from: '  if (!isItem(entry) || entry.json.length > RECENT_BYTES) return', to: '  if (!isItem(entry)) return', test: T },
  { name: 'rc: title keeps ext', file: R, from: "  return String(n).replace(/\\.[a-z0-9]{1,5}$/i, '').slice(0, 60);", to: '  return String(n).slice(0, 60);', test: T },
  { name: 'rc: empty has content', file: R, from: 'export const hasContent = (p) => p.video.length + (p.overlay || []).length + p.audio.length + p.text.length > 0;', to: 'export const hasContent = (p) => true;', test: T },
];
const E = 'web/app/editor.js';
const app = 'tests/web/project.spec.js';
export const windowMutants = [
  { name: 'rc win: no autosave', file: E, from: "    writeLS('fb.autosave', entry);\n", to: '', app, grep: 'автосохранение' },
  { name: 'rc win: recent not listed', file: E, from: "    writeLS('fb.recent', RC.addRecent(readLS('fb.recent', []), entry));", to: '', app, grep: 'автосохранение' },
  { name: 'rc win: relink missing', file: E, from: "  $('#edRelinkFile').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });", to: '', app, grep: 'автосохранение' },
];
