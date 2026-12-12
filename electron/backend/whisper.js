// Видеоредактор, этап 12 (ИИ офлайн, только ПК): распознавание речи whisper.cpp (whisper-cli, MIT). Программа и
// модели не входят в FormatBox: путь к whisper-cli - настройка (окно «Указать...»), модели ggml-*.bin ищутся в
// обычных папках. Звук всего монтажа собирается тем же планом, что экспорт (renderEdit), - время речи сразу в
// секундах шкалы. Файлы не покидают компьютер; расчёт - с приоритетом ниже обычного, с ходом и отменой.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execText, runFfmpeg } from './ffmpeg.js';
import { renderEdit } from './editexport.js';
import { loadProject } from '../../web/core/timeline.js';
import { parseWhisper, dtwPreset, silences, LANGS } from '../../web/core/speech.js';

export const SAMPLE_RATE = 16000;
const MODEL = /^ggml-[\w.-]+\.bin$/i;

// Работает ли программа: «--version» отвечает «whisper.cpp version: X»
export async function checkWhisper(bin, env = process.env) {
  if (!bin) return null;
  const r = await execText(bin, ['--version'], { env, timeout: 15000 });
  const m = /whisper\.cpp version:\s*(\S+)/.exec(r.stdout + r.stderr);
  return r.ok && m ? { bin, version: m[1] } : null;
}

// Порядок: переменная FORMATBOX_WHISPER (тесты), сохранённый путь из настройки, whisper-cli в PATH
export async function findWhisper({ env = process.env, saved = null } = {}) {
  for (const bin of [env.FORMATBOX_WHISPER, saved, 'whisper-cli'].filter(Boolean)) {
    const w = await checkWhisper(bin, env);
    if (w) return w;
  }
  return null;
}

// Где искать модели: FORMATBOX_WHISPER_MODELS, ~/.cache/whisper, папка настроек/models, рядом с программой и ../models
export function modelDirs({ env = process.env, userData = '', bin = '' } = {}) {
  const dirs = [env.FORMATBOX_WHISPER_MODELS, path.join(os.homedir(), '.cache', 'whisper'), userData && path.join(userData, 'models')];
  if (bin && path.isAbsolute(bin)) dirs.push(path.dirname(bin), path.join(path.dirname(bin), 'models'), path.join(path.dirname(bin), '..', 'models'));
  return dirs.filter(Boolean);
}

// Модели ggml-*.bin (больше 1 МБ), одно имя - один раз (первая папка важнее), от лёгкой к тяжёлой
export function listModels(dirs) {
  const seen = new Map();
  for (const d of dirs) {
    let names = [];
    try { names = fs.readdirSync(d); } catch { continue; }
    for (const n of names) {
      if (!MODEL.test(n) || seen.has(n.toLowerCase())) continue;
      try {
        const st = fs.statSync(path.join(d, n));
        if (st.isFile() && st.size > 1024 * 1024) seen.set(n.toLowerCase(), { name: n, path: path.join(d, n), size: st.size });
      } catch { /* нет доступа */ }
    }
  }
  return [...seen.values()].sort((a, b) => a.size - b.size);
}

// Сохранённый путь к whisper-cli (папка настроек/whisper.json); битый файл - как нет
export function loadSaved(file) {
  try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); return typeof d.bin === 'string' ? d.bin : null; } catch { return null; }
}
export function saveSaved(file, bin) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ bin }));
}

// WAV 16 бит (наш, из ffmpeg) -> Float32Array первого канала
export function readWav16(buf) {
  let i = 12;
  let ch = 1;
  while (i + 8 <= buf.length) {
    const id = buf.toString('ascii', i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    if (id === 'fmt ') ch = buf.readUInt16LE(i + 10);
    if (id === 'data') {
      const end = Math.min(buf.length, i + 8 + size);
      const n = Math.floor((end - i - 8) / (2 * ch));
      const out = new Float32Array(n);
      for (let k = 0; k < n; k++) out[k] = buf.readInt16LE(i + 8 + k * 2 * ch) / 32768;
      return out;
    }
    i += 8 + size + (size & 1);
  }
  throw new Error('bad-wav');
}

// Звук всего монтажа -> 16 кГц моно WAV в tmp (подписи звука не дают - без них, меньше работы окну)
async function speechWav(ffBin, { project, sources }, tmp, { signal, progress }) {
  const p0 = { ...loadProject(project), text: [] };
  const r = await renderEdit(ffBin, { project: p0, sources, texts: [], opts: { format: 'wav' } }, tmp, { signal, progress });
  const wav = path.join(tmp, 'speech.wav');
  await runFfmpeg(ffBin, ['-hide_banner', '-y', '-i', r.file, '-ac', '1', '-ar', String(SAMPLE_RATE), '-c:a', 'pcm_s16le', wav], { signal });
  return wav;
}

// Только тишина (для «Вырезать паузы» без распознавания): быстро, без модели
export async function analyzePauses(ffBin, payload, { signal, progress = () => {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-sil-'));
  try {
    const wav = await speechWav(ffBin, payload, tmp, { signal, progress: (v) => progress(v * 0.9) });
    const sil = silences(readWav16(fs.readFileSync(wav)), SAMPLE_RATE);
    progress(1);
    return { sil };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// Аргументы whisper-cli: модель, язык, JSON с токенами (-ojf), ход (-pp); у известной модели - DTW (точнее время слов)
export function whisperArgs({ model, wav, lang, out, threads }) {
  const args = ['-m', model, '-f', wav, '-l', LANGS.includes(lang) ? lang : 'auto', '-ojf', '-of', out, '-pp', '-t', String(threads)];
  const dtw = dtwPreset(model);
  if (dtw) args.push('-dtw', dtw, '-nfa');      // DTW не работает с flash attention
  return args;
}
export const parseWhisperProgress = (text) => { const m = /progress\s*=\s*(\d+)%/g; let v = null, x; while ((x = m.exec(text))) v = +x[1] / 100; return v; };

function runWhisper(bin, args, { signal, onProgress, cwd }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new Error('canceled')); return; }
    const child = spawn(bin, args, { cwd, windowsHide: true });
    try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* уже вышел */ }
    let tail = '';
    const kill = () => child.kill('SIGKILL');
    signal?.addEventListener('abort', kill, { once: true });
    const eat = (chunk) => { const t = chunk.toString(); tail = (tail + t).slice(-8000); const p = parseWhisperProgress(t); if (p != null) onProgress?.(p); };
    child.stderr.on('data', eat);
    child.stdout.on('data', eat);
    child.on('error', reject);
    child.on('close', (code) => {
      signal?.removeEventListener('abort', kill);
      if (signal?.aborted) reject(new Error('canceled'));
      else if (code === 0) resolve(tail);
      else reject(Object.assign(new Error('whisper-failed'), { log: tail }));
    });
  });
}

// Распознать речь монтажа: { lang, model, segs, sil }. model - ИМЯ из listModels (путь окно не присылает)
export async function transcribe({ whisper, ffBin, models }, payload, { model, lang = 'auto', threads } = {}, { signal, progress = () => {} } = {}) {
  if (!whisper) throw new Error('no-whisper');
  const m = models.find((x) => x.name === model) || null;
  if (!m) throw new Error('no-model');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-asr-'));
  try {
    const wav = await speechWav(ffBin, payload, tmp, { signal, progress: (v) => progress(v * 0.15) });
    const sil = silences(readWav16(fs.readFileSync(wav)), SAMPLE_RATE);
    const n = threads || Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)));
    const out = path.join(tmp, 'speech');
    await runWhisper(whisper.bin, whisperArgs({ model: m.path, wav, lang, out, threads: n }), { signal, cwd: tmp, onProgress: (v) => progress(0.15 + v * 0.85) });
    const d = parseWhisper(fs.readFileSync(`${out}.json`, 'utf8'));
    progress(1);
    return { lang: d.lang, model: m.name, segs: d.segs, sil };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
