// Видеоредактор, этап 12 (ИИ офлайн): данные распознанной речи в проекте - без импортов, чтобы timeline.js
// (loadProject) мог чистить их без круговой зависимости с core/speech.js.
//
// p.speech = { lang, model, stamp, segs: [{ s, e, text, words: [{ w, s, e }] }], sil: [[a, b], ...] }
//   время - секунды шкалы (не исходника): речь распознаётся по звуку всего монтажа;
//   stamp - отпечаток раскладки главной дорожки в момент распознавания: другой - речь устарела (клипы двигали);
//   sil - тихие куски (по громкости звука, не по словам: время слов у Whisper примерное).

export const SPEECH_MAX_SEGS = 4000;
export const SPEECH_MAX_WORDS = 60;              // слов в одной фразе
export const SPEECH_MAX_SIL = 4000;
const LANG = /^(auto|[a-z]{2,3})$/;
const r3 = (v) => Math.round(v * 1000) / 1000;
const fin = (v) => Number.isFinite(+v) && +v >= 0;

// Речь из файла проекта: всё в границах, время по порядку; битое - null (поля нет)
export function cleanSpeech(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.segs)) return null;
  const segs = [];
  let last = 0;
  for (const g of x.segs.slice(0, SPEECH_MAX_SEGS)) {
    if (!g || !fin(g.s) || !fin(g.e)) continue;
    const s = Math.max(last, r3(+g.s));
    const e = Math.max(s, r3(+g.e));
    const words = [];
    let wl = s;
    for (const w of Array.isArray(g.words) ? g.words.slice(0, SPEECH_MAX_WORDS) : []) {
      if (!w || typeof w.w !== 'string' || !w.w.trim() || !fin(w.s) || !fin(w.e)) continue;
      const ws = Math.min(e, Math.max(wl, r3(+w.s)));
      const we = Math.min(e, Math.max(ws, r3(+w.e)));
      words.push({ w: w.w.trim().slice(0, 64), s: ws, e: we });
      wl = we;
    }
    const text = typeof g.text === 'string' && g.text.trim() ? g.text.trim().slice(0, 500) : words.map((w) => w.w).join(' ');
    if (!text) continue;
    segs.push({ s, e, text, words });
    last = e;
  }
  const sil = [];
  let sl = 0;
  for (const r of Array.isArray(x.sil) ? x.sil.slice(0, SPEECH_MAX_SIL) : []) {
    if (!Array.isArray(r) || !fin(r[0]) || !fin(r[1])) continue;
    const a = Math.max(sl, r3(+r[0])), b = r3(+r[1]);
    if (b <= a) continue;
    sil.push([a, b]);
    sl = b;
  }
  return {
    lang: typeof x.lang === 'string' && LANG.test(x.lang) ? x.lang : 'auto',
    model: typeof x.model === 'string' ? x.model.replace(/[^\w.-]/g, '').slice(0, 60) : '',
    stamp: typeof x.stamp === 'string' ? x.stamp.slice(0, 20000) : '',
    segs,
    sil,
  };
}
