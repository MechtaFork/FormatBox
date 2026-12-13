// Мутанты этапа 11б (прокси) - закон tests/core/proxy.test.js
const T = 'tests/core/proxy.test.js';
const X = 'electron/backend/proxy.js';
export default [
  { name: 'px: full size copy', file: X, from: "'-vf', `scale=-2:${PROXY_HEIGHT}`,", to: '', test: T },
  { name: 'px: never cached', file: X, from: '  if (fs.existsSync(out) && fs.statSync(out).size > 0) return { path: out, cached: true };', to: '', test: T },
  { name: 'px: name ignores mtime', file: X, from: '|${st.size}|${Math.round(st.mtimeMs)}`', to: '|${st.size}`', test: T },
  { name: 'px: second request writes again', file: X, from: '  if (inflight.has(out)) { await inflight.get(out); return { path: out, cached: true }; }', to: '', test: T },
  { name: 'px: cancelled copy left', file: X, from: '    fs.rmSync(tmp, { force: true });\n    throw e;', to: '    throw e;', test: T },
  { name: 'px: partial under final name', file: X, from: '  const tmp = `${out}.part`;', to: '  const tmp = out;', test: T },
];
