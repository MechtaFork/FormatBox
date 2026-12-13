// Видеоредактор, этап 12 (ИИ офлайн): субтитры из речи, вырезать паузы и «эээ», монтаж по тексту. Ядро без окна.
// Речь распознаёт whisper.cpp в ПК-версии (electron/backend/whisper.js) по звуку всего монтажа - время сразу в
// секундах шкалы. Здесь: разбор ответа whisper-cli (-ojf), строки субтитров, SRT, тихие куски по громкости,
// что вырезать и само вырезание со сдвигом (ripple), перенос речи на новое время.
import { layout, videoDuration, splitAt, addText, applyTemplate, MIN_LEN } from './timeline.js';
import { removeClips } from './snap.js';
import { addTrack } from './tracks.js';
import { cleanSpeech } from './speechdata.js';

export { cleanSpeech };
export const LINE_CHARS = 42;          // строка субтитров не длиннее (как у Netflix)
export const LINE_DUR = 6;             // и не дольше, с
export const PAUSE_MIN = 0.6;          // пауза короче не режется
export const PAUSE_KEEP = 0.15;        // по краям паузы остаётся воздух, с
export const CUT_MIN = 0.2;            // кусок короче не вырезается
export const FILLER_MAX = 1.2;         // «эээ» дольше - скорее ошибка времени, не режем
export const SIL_REL = -30;            // тишина - на столько дБ тише самого громкого места
export const SIL_FLOOR = -60;          // тише этого - тишина всегда (запись тихая), дБ
export const SIL_WIN = 0.02;           // окно громкости, с
export const LANGS = ['auto', 'ru', 'en', 'tr', 'uk', 'de', 'fr', 'es', 'it', 'pt', 'pl', 'ja', 'zh', 'ko', 'ar'];

const r3 = (v) => Math.round(v * 1000) / 1000;
const EPS = 1e-6;

// ---------- модель ----------
// Имя файла модели -> набор DTW whisper.cpp (точное время слов); неизвестная модель - без DTW
const DTW = { tiny: 'tiny', 'tiny.en': 'tiny.en', base: 'base', 'base.en': 'base.en', small: 'small', 'small.en': 'small.en', medium: 'medium', 'medium.en': 'medium.en', 'large-v1': 'large.v1', 'large-v2': 'large.v2', 'large-v3': 'large.v3', 'large-v3-turbo': 'large.v3.turbo' };
export function dtwPreset(file) {
  const m = /^ggml-(.+?)(?:-q\d.*)?\.bin$/i.exec(String(file || '').split(/[\\/]/).pop());
  return (m && DTW[m[1].toLowerCase()]) || null;
}

// ---------- разбор ответа whisper-cli -ojf ----------
const special = (t) => /^\s*\[_?[A-Z]+_?[^\]]*\]\s*$/.test(t) || /^\s*\[_/.test(t);
const punctOnly = (t) => /^[\s\p{P}]*$/u.test(t);
const ms = (v) => (Number.isFinite(+v) ? +v / 1000 : NaN);

// { lang, segs: [{ s, e, text, words: [{ w, s, e }] }] }; время слов - по DTW (t_dtw, сотые), без него - по токенам
export function parseWhisper(json) {
  const d = typeof json === 'string' ? JSON.parse(json) : json;
  if (!d || !Array.isArray(d.transcription)) throw new Error('bad-whisper');
  const segs = [];
  let last = 0;
  for (const g of d.transcription) {
    const s0 = ms(g?.offsets?.from), e0 = ms(g?.offsets?.to);
    if (!Number.isFinite(s0) || !Number.isFinite(e0)) continue;
    const s = Math.max(last, r3(s0));
    const e = Math.max(s, r3(e0));
    // токены -> слова: пробел в начале - новое слово, иначе продолжение (часть слова, знак)
    const words = [];
    for (const t of Array.isArray(g.tokens) ? g.tokens : []) {
      const text = String(t?.text ?? '');
      if (!text || special(text)) continue;
      const dtw = Number.isFinite(+t.t_dtw) && +t.t_dtw >= 0 ? +t.t_dtw / 100 : null;
      const tf = ms(t?.offsets?.from), tt = ms(t?.offsets?.to);
      const timed = !punctOnly(text);
      if (!words.length || /^\s/.test(text)) words.push({ w: text.trim(), dtw: timed ? dtw : null, tf: timed ? tf : NaN, tt: timed ? tt : NaN });
      else {
        const w = words[words.length - 1];
        w.w += text;
        if (timed) { if (dtw != null) w.dtw = Math.max(w.dtw ?? 0, dtw); if (!Number.isFinite(w.tf)) w.tf = tf; if (Number.isFinite(tt)) w.tt = tt; }
      }
    }
    const useDtw = words.length > 0 && words.every((w) => w.dtw != null || punctOnly(w.w));
    let wl = s;
    const out = [];
    for (const w of words) {
      if (!w.w) continue;
      let ws, we;
      // DTW отмечает конец слова: слово - от конца прошлого до своей отметки
      if (useDtw && w.dtw != null) { ws = wl; we = w.dtw; } else { ws = Number.isFinite(w.tf) ? w.tf : wl; we = Number.isFinite(w.tt) ? w.tt : ws; }
      ws = Math.min(e, Math.max(wl, r3(ws)));
      we = Math.min(e, Math.max(ws, r3(we)));
      out.push({ w: w.w, s: ws, e: we });
      wl = we;
    }
    const text = String(g.text ?? '').trim() || out.map((w) => w.w).join(' ');
    if (!text) continue;
    segs.push({ s, e, text, words: out });
    last = e;
  }
  const lang = typeof d.result?.language === 'string' ? d.result.language : 'auto';
  return { lang, segs };
}

// ---------- строки субтитров ----------
// Фраза короткая - одна строка; длинная - режется по словам (лучше после знака), время - по словам
export function linesOf(segs, { maxChars = LINE_CHARS, maxDur = LINE_DUR } = {}) {
  const lines = [];
  for (const g of segs) {
    if (g.text.length <= maxChars && g.e - g.s <= maxDur) { lines.push({ s: g.s, e: g.e, text: g.text }); continue; }
    const words = g.words.length ? g.words : [{ w: g.text, s: g.s, e: g.e }];
    let cur = [];
    const flush = () => { if (cur.length) lines.push({ s: cur[0].s, e: cur[cur.length - 1].e, text: cur.map((w) => w.w).join(' ') }); cur = []; };
    for (const w of words) {
      const len = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
      if (cur.length && (len > maxChars || w.e - cur[0].s > maxDur)) flush();
      cur.push(w);
      if (/[.!?…]$/.test(w.w) && cur.reduce((n, x) => n + x.w.length + 1, 0) > maxChars / 2) flush();
    }
    flush();
    // края строк фразы - края фразы
    const first = lines.length - lines.filter((l) => l.s >= g.s - EPS && l.e <= g.e + EPS).length;
    if (first < lines.length) { lines[first].s = g.s; lines[lines.length - 1].e = g.e; }
  }
  // по порядку, не внахлёст, не короче MIN_LEN
  const out = [];
  for (const l of lines) {
    const s = r3(Math.max(l.s, out.length ? out[out.length - 1].e : 0));
    out.push({ s, e: r3(Math.max(l.e, s + MIN_LEN)), text: l.text });
  }
  return out;
}

// ---------- SRT ----------
const pad = (n, k = 2) => String(n).padStart(k, '0');
export function srtTime(t) {
  const v = Math.max(0, Math.round(t * 1000));
  return `${pad(Math.floor(v / 3600000))}:${pad(Math.floor(v / 60000) % 60)}:${pad(Math.floor(v / 1000) % 60)},${pad(v % 1000, 3)}`;
}
export const toSrt = (lines) => lines.map((l, i) => `${i + 1}\n${srtTime(l.s)} --> ${srtTime(l.e)}\n${l.text}\n`).join('\n');

const TIME = /(\d+):(\d{1,2}):(\d{1,2})[,.](\d{1,3})/;
const secs = (m) => +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0') / 1000;
export function parseSrt(text) {
  const out = [];
  for (const block of String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const rows = block.split('\n').filter((x) => x.trim() !== '');
    const k = rows.findIndex((x) => x.includes('-->'));
    if (k < 0) continue;
    const [a, b] = rows[k].split('-->');
    const ma = TIME.exec(a), mb = TIME.exec(b || '');
    const body = rows.slice(k + 1).join('\n').replace(/<[^>]+>/g, '').trim();
    if (!ma || !mb || !body) continue;
    const s = r3(secs(ma)), e = r3(secs(mb));
    if (e <= s) continue;
    out.push({ s, e, text: body });
  }
  return out.sort((x, y) => x.s - y.s);
}

// ---------- тишина по громкости ----------
// samples - Float32Array моно; тихо - окно тише самого громкого на SIL_REL дБ (и не громче SIL_FLOOR); куски от min с
export function silences(samples, sr, { rel = SIL_REL, floor = SIL_FLOOR, min = PAUSE_MIN, win = SIL_WIN } = {}) {
  const n = Math.max(1, Math.round(sr * win));
  const db = [];
  for (let i = 0; i < samples.length; i += n) {
    let s = 0;
    const end = Math.min(samples.length, i + n);
    for (let j = i; j < end; j++) s += samples[j] * samples[j];
    db.push(10 * Math.log10(s / (end - i) + 1e-12));
  }
  if (!db.length) return [];
  const loud = Math.max(...db);
  if (loud < floor) return [];                  // всё тихое - речи нет, резать нечего
  const thr = Math.max(floor, loud + rel);
  const out = [];
  let a = -1;
  const total = samples.length / sr;
  for (let k = 0; k <= db.length; k++) {
    const quiet = k < db.length && db[k] < thr;
    if (quiet && a < 0) a = k;
    if (!quiet && a >= 0) {
      const from = (a * n) / sr, to = Math.min(total, (k * n) / sr);
      if (to - from >= min - EPS) out.push([r3(from), r3(to)]);
      a = -1;
    }
  }
  return out;
}

// ---------- «эээ» ----------
// Слово без знаков, повторы букв в одну: «Эээ...» -> «э», «Ummm» -> «um»
export const FILLERS = new Set(['э', 'эм', 'м', 'хм', 'мэ', 'uh', 'um', 'er', 'erm', 'ah', 'hm', 'eh', 'mm']);
export function fillerKey(w) {
  return String(w).toLowerCase().replace(/[^\p{L}]/gu, '').replace(/(\p{L})\1+/gu, '$1');
}
export const isFiller = (w) => FILLERS.has(fillerKey(w));

// ---------- что вырезать ----------
// Куски шкалы [a, b] по порядку, не внахлёст, внутри [0, dur]: паузы (тишина длиннее min, по краям - keep воздуха;
// в начале и в конце - до края) и/или «эээ» (слово целиком)
export function cutRanges(speech, { pauses = true, fillers = false, min = PAUSE_MIN, keep = PAUSE_KEEP } = {}, dur = Infinity) {
  const raw = [];
  if (pauses) {
    for (const [a, b] of speech?.sil || []) {
      if (b - a < min - EPS) continue;
      const from = a <= EPS ? 0 : a + keep;
      const to = b >= dur - 0.01 ? dur : b - keep;
      raw.push([from, to]);
    }
  }
  if (fillers) {
    for (const g of speech?.segs || []) for (const w of g.words) if (isFiller(w.w) && w.e - w.s <= FILLER_MAX) raw.push([w.s, w.e]);
  }
  return mergeRanges(raw, dur);
}

export function mergeRanges(raw, dur = Infinity) {
  const list = raw.map(([a, b]) => [Math.max(0, a), Math.min(dur, b)]).filter(([a, b]) => b - a > EPS).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const [a, b] of list) {
    const l = out[out.length - 1];
    if (l && a <= l[1] + 0.05) l[1] = Math.max(l[1], b);
    else out.push([a, b]);
  }
  return out.filter(([a, b]) => b - a >= CUT_MIN - EPS).map(([a, b]) => [r3(a), Math.min(dur, r3(b))]);
}

// Где окажется момент t шкалы после вырезания кусков (момент внутри куска - на месте разреза)
export function mapTime(t, ranges) {
  let d = 0;
  for (const [a, b] of ranges) {
    if (t >= b) d += b - a;
    else if (t > a) { d += t - a; break; } else break;
  }
  return r3(t - d);
}

// ---------- вырезать со сдвигом ----------
// Каждый кусок: разрез по краям, клипы внутри уходят, всё после едет влево (ripple). Справа налево - левые края
// не сдвигаются. Возвращает проект и куски, что реально ушли (у краёв перехода разрез не делается - кусок
// остаётся). Подписи сдвигаются по обоим краям (подпись поперёк куска укорачивается), подпись внутри - уходит.
export function removeRanges(p, ranges) {
  const vd = videoDuration(p);
  const list = mergeRanges(ranges, vd).reverse();
  let q = p;
  const done = [];
  for (const [a, b] of list) {
    let r = splitAt(q, b);
    r = splitAt(r, a);
    const ids = layout(r).filter((x) => x.start >= a - 1e-3 && x.end <= b + 1e-3).map((x) => x.id);
    if (!ids.length) continue;
    const l = layout(r).filter((x) => ids.includes(x.id));
    const next = removeClips(r, ids, { ripple: true });
    if (next === r) continue;
    done.unshift([r3(l[0].start), r3(l[l.length - 1].end)]);
    q = next;
  }
  if (!done.length) return { project: p, removed: [] };
  const locked = new Set((q.tracks || []).filter((t) => t.locked).map((t) => t.id));
  const text = [];
  for (const x of p.text) {
    if (locked.has(x.track)) { text.push(x); continue; }
    const s = mapTime(x.start, done), e = mapTime(x.end, done);
    if (e - s < MIN_LEN - EPS) continue;
    text.push({ ...x, start: s, end: e });
  }
  q = { ...q, text };
  // речь едет вместе с монтажом, только если она про эту раскладку; устаревшая остаётся как была (и устаревшей)
  if (p.speech && speechFresh(p)) q = { ...q, speech: { ...shiftSpeech(p.speech, done), stamp: layoutStamp(q) } };
  return { project: q, removed: done };
}

// Речь после вырезания: слова внутри кусков уходят, остальные - на новое время; фраза без слов уходит
export function shiftSpeech(speech, ranges) {
  const inside = (s, e) => ranges.some(([a, b]) => (s + e) / 2 > a && (s + e) / 2 < b);
  const segs = [];
  for (const g of speech.segs) {
    const words = g.words.filter((w) => !inside(w.s, w.e)).map((w) => ({ ...w, s: mapTime(w.s, ranges), e: mapTime(w.e, ranges) }));
    if (g.words.length && !words.length) continue;
    if (!g.words.length && inside(g.s, g.e)) continue;
    const s = mapTime(g.s, ranges), e = mapTime(g.e, ranges);
    segs.push({ s, e: Math.max(s, e), text: g.words.length === words.length ? g.text : words.map((w) => w.w).join(' '), words });
  }
  const sil = (speech.sil || []).map(([a, b]) => [mapTime(a, ranges), mapTime(b, ranges)]).filter(([a, b]) => b - a > 0.05);
  return { ...speech, segs, sil };
}

// ---------- речь в проекте ----------
// Отпечаток главной дорожки: другой - клипы двигали, время речи уже не то
export function layoutStamp(p) {
  // без id: при открытии проекта клипы получают новые id, а раскладка та же
  return layout(p).map((x, i) => `${r3(x.start)}:${r3(x.end)}:${r3(p.video[i].in)}`).join('|');
}
export const speechFresh = (p) => Boolean(p.speech && p.speech.stamp === layoutStamp(p));
export function setSpeech(p, speech) {
  const s = cleanSpeech({ ...speech, stamp: layoutStamp(p) });
  return s ? { ...p, speech: { ...s, stamp: layoutStamp(p) } } : p;
}

// Субтитры: новая дорожка подписей, строка - подпись со стилем «Субтитры»
export function addSubtitles(p, lines, { template = 'subtitle' } = {}) {
  if (!lines.length) return p;
  let q = addTrack(p, 'text');
  if (q === p) return p;
  const tid = q.tracks[q.tracks.length - 1].id;
  for (const l of lines) {
    const before = q.text.length;
    q = addText(q, { text: l.text, start: l.s, end: l.e, track: tid });
    if (q.text.length === before) continue;
    q = applyTemplate(q, q.text[q.text.length - 1].id, template);
  }
  return q;
}

// Подписи дорожки -> строки SRT (по времени)
export function linesOfTrack(p, tid) {
  return p.text.filter((x) => tid == null || x.track === tid).map((x) => ({ s: x.start, e: x.end, text: x.text })).sort((a, b) => a.s - b.s);
}

// Монтаж по тексту: вырезать фразу целиком (по краям фразы - время у фраз точнее, чем у слов)
export const phraseRange = (g) => [g.s, g.e];
