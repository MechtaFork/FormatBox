// Видеоредактор, этап 8: звук клипа - эквалайзер (низы, середина, верха), голос, шумоподавление, выравнивание
// громкости; метки ритма. Поле предмета sound = { bass, mid, treble, voice, denoise, norm } (только то, что не по
// умолчанию). Эквалайзер в просмотре - фильтры WebAudio, в экспорте - фильтры ffmpeg тех же формул (RBJ: полки с
// наклоном 1 и пик с добротностью 0,9), законы сверяют отклик с настоящим ffmpeg и с WebAudio.

export const EQ = {
  bass: { type: 'lowshelf', f: 120 },
  mid: { type: 'peaking', f: 1000, q: 0.9 },
  treble: { type: 'highshelf', f: 6000 },
};
export const EQ_MAX = 12;                                       // дБ в обе стороны
export const VOICES = ['chipmunk', 'giant', 'robot', 'echo', 'telephone'];
// Голоса, которые просмотр играет так же (остальные слышно только в готовом видео - честно пишется в свойствах)
export const LIVE_VOICES = ['echo', 'telephone'];
export const ECHO = { delay: 0.06, inGain: 0.8, outGain: 0.88, decay: 0.4 };
export const PHONE = { low: 300, high: 3400 };
export const PITCH = { chipmunk: 1.5, giant: 0.7 };
export const BEATS_MAX = 2000;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r3 = (v) => String(Math.round(v * 1000) / 1000);

export function cleanSound(s) {
  const out = {};
  if (!s || typeof s !== 'object') return out;
  for (const k of Object.keys(EQ)) { const v = Math.round(+s[k]); if (Number.isFinite(v) && v !== 0) out[k] = clamp(v, -EQ_MAX, EQ_MAX); }
  if (VOICES.includes(s.voice)) out.voice = s.voice;
  const d = Math.round(+s.denoise);
  if (Number.isFinite(d) && d > 0) out.denoise = clamp(d, 1, 100);
  if (s.norm === true) out.norm = true;
  return out;
}
export const soundOf = (c) => cleanSound(c && c.sound);
export const isPlainSound = (c) => Object.keys(soundOf(c)).length === 0;
// afftdn: на сколько глушить (nr 6..30 дБ) и что считать шумом (nf: всё тише -60..-25 дБ - сильнее, выше порог)
export const denoiseDb = (k) => Math.round(6 + k * 0.24);
export const denoiseFloor = (k) => Math.round(-60 + k * 0.35);

// Фильтры ffmpeg звука предмета (до громкости); '' - ничего
export function soundFilters(c) {
  const s = soundOf(c);
  const f = [];
  if (s.denoise) f.push(`afftdn=nr=${denoiseDb(s.denoise)}:nf=${denoiseFloor(s.denoise)}`);
  if (s.bass) f.push(`lowshelf=f=${EQ.bass.f}:t=s:w=1:g=${s.bass}`);
  if (s.mid) f.push(`equalizer=f=${EQ.mid.f}:t=q:w=${EQ.mid.q}:g=${s.mid}`);
  if (s.treble) f.push(`highshelf=f=${EQ.treble.f}:t=s:w=1:g=${s.treble}`);
  if (s.voice === 'chipmunk' || s.voice === 'giant') {
    const k = PITCH[s.voice];
    f.push(`aresample=44100,asetrate=${Math.round(44100 * k)},aresample=44100,atempo=${r3(1 / k)}`);
  } else if (s.voice === 'robot') f.push("afftfilt=real='hypot(re,im)':imag='0':win_size=512:overlap=0.75");
  else if (s.voice === 'echo') f.push(`aecho=${ECHO.inGain}:${ECHO.outGain}:${Math.round(ECHO.delay * 1000)}:${ECHO.decay}`);
  else if (s.voice === 'telephone') f.push(`highpass=f=${PHONE.low},lowpass=f=${PHONE.high}`);
  return f.join(',');
}
// Выравнивание громкости - после громкости предмета
export const normFilter = (c) => (soundOf(c).norm ? 'loudnorm=I=-14:TP=-1.5:LRA=11' : '');

// Отклик биквада RBJ (как в WebAudio BiquadFilterNode и в фильтрах ffmpeg), дБ на частоте hz
export function biquad(type, f0, g, sr, q = Math.SQRT1_2) {
  const A = 10 ** (g / 40), w0 = (2 * Math.PI * f0) / sr, cw = Math.cos(w0), sw = Math.sin(w0);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'peaking') {
    const al = sw / (2 * q);
    [b0, b1, b2, a0, a1, a2] = [1 + al * A, -2 * cw, 1 - al * A, 1 + al / A, -2 * cw, 1 - al / A];
  } else if (type === 'lowshelf' || type === 'highshelf') {
    const al = (sw / 2) * Math.SQRT2, s = 2 * Math.sqrt(A) * al;    // наклон S = 1
    if (type === 'lowshelf') [b0, b1, b2, a0, a1, a2] = [A * ((A + 1) - (A - 1) * cw + s), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - s), (A + 1) + (A - 1) * cw + s, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - s];
    else [b0, b1, b2, a0, a1, a2] = [A * ((A + 1) + (A - 1) * cw + s), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - s), (A + 1) - (A - 1) * cw + s, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - s];
  } else {
    const al = sw / (2 * q);
    if (type === 'lowpass') [b0, b1, b2] = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2];
    else [b0, b1, b2] = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2];
    [a0, a1, a2] = [1 + al, -2 * cw, 1 - al];
  }
  return { b: [b0 / a0, b1 / a0, b2 / a0], a: [1, a1 / a0, a2 / a0] };
}
export function responseDb({ b, a }, hz, sr) {
  const w = (2 * Math.PI * hz) / sr;
  const re = (k) => k[0] + k[1] * Math.cos(-w) + k[2] * Math.cos(-2 * w), im = (k) => k[1] * Math.sin(-w) + k[2] * Math.sin(-2 * w);
  return 10 * Math.log10((re(b) ** 2 + im(b) ** 2) / (re(a) ** 2 + im(a) ** 2));
}
// Отклик всей цепочки эквалайзера и голоса «Телефон» на частоте hz (дБ)
export function chainDb(c, hz, sr = 44100) {
  const s = soundOf(c);
  let db = 0;
  for (const k of Object.keys(EQ)) if (s[k]) db += responseDb(biquad(EQ[k].type, EQ[k].f, s[k], sr, EQ[k].q), hz, sr);
  if (s.voice === 'telephone') db += responseDb(biquad('highpass', PHONE.low, 0, sr), hz, sr) + responseDb(biquad('lowpass', PHONE.high, 0, sr), hz, sr);
  return db;
}

// Правка звука предмета (новый проект); items - 'video' | 'overlay' | 'audio'; замок дорожки - ничего
export function setSound(p, items, id, patch) {
  const list = p[items];
  const c = list && list.find((x) => x.id === id);
  if (!c) return p;
  const tid = items === 'video' ? 'main' : c.track;
  if (p.tracks && p.tracks.find((t) => t.id === tid)?.locked) return p;
  const s = cleanSound({ ...soundOf(c), ...patch });
  const n = { ...c, sound: s };
  if (!Object.keys(s).length) delete n.sound;
  return { ...p, [items]: list.map((x) => (x.id === id ? n : x)) };
}

// ---------- метки ритма ----------
// Огибающая начала нот: рост энергии по кадрам hop (точки); samples - моно
export function onsetEnvelope(samples, sr, hop = Math.round(sr / 100)) {
  const n = Math.floor(samples.length / hop);
  const e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop; j < (i + 1) * hop; j++) s += samples[j] * samples[j]; e[i] = Math.log10(1e-9 + s / hop); }
  const o = new Float32Array(n);
  for (let i = 1; i < n; i++) o[i] = Math.max(0, e[i] - e[i - 1]);
  return { env: o, fps: sr / hop };
}
// Темп и доли: { bpm, beats: [с] } (время исходника); тишина - { bpm: 0, beats: [] }
export function detectBeats(samples, sr, { minBpm = 70, maxBpm = 180 } = {}) {
  const { env, fps } = onsetEnvelope(samples, sr);
  const n = env.length;
  let total = 0;
  for (const v of env) total += v;
  if (n < fps * 2 || total < 1e-6) return { bpm: 0, beats: [] };
  // темп: автокорреляция огибающей; лёгкий упор на 120 (чтобы не путать с половинным и двойным)
  const lo = Math.floor((60 * fps) / maxBpm), hi = Math.ceil((60 * fps) / minBpm);
  let best = lo, bestV = -1;
  // для темпа - сглаженная огибающая (шаг доли редко целый в кадрах: острые пики иначе не совпадают)
  const sm = new Float32Array(n);
  for (let i = 0; i < n; i++) sm[i] = 0.25 * (env[i - 1] || 0) + 0.5 * env[i] + 0.25 * (env[i + 1] || 0);
  const ac = (lag) => { let s = 0; for (let i = lag; i < n; i++) s += sm[i] * sm[i - lag]; return s / (n - lag); };
  const acs = [];
  for (let lag = lo; lag <= hi; lag++) acs[lag] = ac(lag);
  for (let lag = lo; lag <= hi; lag++) {
    const bpm = (60 * fps) / lag;
    const w = Math.exp(-0.5 * (Math.log2(bpm / 120) / 1.4) ** 2);
    const v = acs[lag] * w;
    if (v > bestV) { bestV = v; best = lag; }
  }
  // вдвое быстрее, если и этот пульс почти так же силён (сильные доли каждые 2 или 4 удара тянут к половинному темпу)
  for (;;) {
    const h = Math.round(best / 2);
    if (h < lo) break;
    const hv = Math.max(acs[h - 1] || 0, acs[h] || 0, acs[h + 1] || 0);
    if (hv < 0.6 * acs[best]) break;
    best = [h - 1, h, h + 1].filter((x) => x >= lo).reduce((m, x) => ((acs[x] || 0) > (acs[m] || 0) ? x : m), h);
  }
  // уточнение доли кадра: вершина параболы через соседей
  const y0 = acs[best - 1] ?? acs[best], y1 = acs[best], y2 = acs[best + 1] ?? acs[best];
  const den = y0 - 2 * y1 + y2;
  const period = best + (den < 0 ? (0.5 * (y0 - y2)) / den : 0);
  // фаза: сдвиг, при котором доли сильнее всего попадают на начала нот
  let ph = 0, phV = -1;
  for (let o = 0; o < period; o += 0.25) {
    let s = 0;
    for (let t = o; t < n; t += period) { const i = Math.round(t); s += env[i] || 0; }
    if (s > phV) { phV = s; ph = o; }
  }
  // подстройка сетки: у каждой доли - вершина огибающей рядом (±четверть доли), прямая через вершины (наименьшие
  // квадраты) - точный шаг и сдвиг; иначе малая ошибка шага копится к концу записи
  let a = ph, b = period;
  for (let pass = 0; pass < 2; pass++) {
    const ks = [], ts = [];
    const ref = Math.max(...env) * 0.2;
    for (let k = 0; a + k * b < n; k++) {
      const c = a + k * b, w = b / 4;
      let bi = -1, bv = ref;
      for (let i = Math.max(1, Math.round(c - w)); i <= Math.min(n - 1, Math.round(c + w)); i++) if (env[i] > bv) { bv = env[i]; bi = i; }
      if (bi >= 0) { ks.push(k); ts.push(bi); }
    }
    if (ks.length < 4) break;
    const m = ks.length, sk = ks.reduce((x, y) => x + y, 0), st = ts.reduce((x, y) => x + y, 0);
    const skk = ks.reduce((x, y) => x + y * y, 0), skt = ks.reduce((x, y, i) => x + y * ts[i], 0);
    const nb = (m * skt - sk * st) / (m * skk - sk * sk);
    if (!(nb > 0)) break;
    b = nb; a = (st - b * sk) / m;
    while (a - b >= 0) a -= b;
    while (a < 0) a += b;
  }
  // огибающая отмечает рост энергии в кадре hop: начало щелчка - на полкадра раньше
  const beats = [];
  for (let t = a; t < n && beats.length < BEATS_MAX; t += b) beats.push(Math.round((Math.max(0, t - 0.5) / fps) * 1000) / 1000);
  return { bpm: Math.round(((60 * fps) / b) * 10) / 10, beats };
}
// Метки ритма предмета звука на шкале (секунды проекта)
export function beatMarks(a) {
  if (!Array.isArray(a.beats)) return [];
  const sp = a.speed || 1;
  return a.beats.filter((b) => b >= a.in && b <= a.out).map((b) => Math.round((a.start + (b - a.in) / sp) * 1000) / 1000);
}
export const cleanBeats = (b) => (Array.isArray(b) ? b.map(Number).filter((v) => Number.isFinite(v) && v >= 0).slice(0, BEATS_MAX).map((v) => Math.round(v * 1000) / 1000).sort((x, y) => x - y) : null);
export function setBeats(p, id, beats) {
  const a = p.audio.find((x) => x.id === id);
  if (!a || (p.tracks && p.tracks.find((t) => t.id === a.track)?.locked)) return p;
  const b = cleanBeats(beats);
  const n = { ...a, beats: b };
  if (!b || !b.length) delete n.beats;
  return { ...p, audio: p.audio.map((x) => (x.id === id ? n : x)) };
}
