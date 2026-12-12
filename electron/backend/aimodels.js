// ИИ-модели фоторедактора (ПК): скачиваются при первом использовании с официальных выпусков, не лежат в git и в
// установщике. Скачивание - во временный .part с ходом и отменой; размер и SHA-256 сверяются с записанными здесь
// (u2net/u2netp - выпуск rembg v0.0.0, md5 совпадает с указанным в коде rembg; Real-ESRGAN - выпуск xinntao v0.2.5.0).
// Готовность - файл нужного размера и метка .ok с его SHA-256: битый или недокачанный файл не выдаётся за готовый,
// а скачивается заново. Без сети - ошибка с кодом 'offline' (окно показывает понятное сообщение и простой режим).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { unzipSync } from '../../web/vendor/fflate.js';

const REMBG = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/';
export const MODELS = {
  u2netp: { file: 'u2netp.onnx', url: `${REMBG}u2netp.onnx`, size: 4574861, sha256: '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8', license: 'Apache-2.0' },
  u2net: { file: 'u2net.onnx', url: `${REMBG}u2net.onnx`, size: 175997641, sha256: '8d10d2f3bb75ae3b6d527c77944fc5e7dcd94b29809d47a739a7a728a912b491', license: 'Apache-2.0' },
  esrgan: {
    file: 'realesrgan-ncnn-vulkan-20220424-windows.zip', url: 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-windows.zip',
    size: 45474481, sha256: 'abc02804e17982a3be33675e4d471e91ea374e65b70167abc09e31acb412802d', license: 'BSD-3-Clause',
    unzip: { dir: 'realesrgan', files: ['realesrgan-ncnn-vulkan.exe', 'vcomp140.dll', 'models/realesrgan-x4plus.bin', 'models/realesrgan-x4plus.param'], main: 'realesrgan-ncnn-vulkan.exe' },
  },
};

const fail = (code, message = code) => Object.assign(new Error(message), { code });

// Путь к готовому (для архива - к главной программе внутри распакованной папки)
export function modelPath(dir, id, catalog = MODELS) {
  const m = catalog[id];
  if (!m) throw fail('unknown-model');
  return m.unzip ? path.join(dir, m.unzip.dir, m.unzip.main) : path.join(dir, m.file);
}

const okFile = (dir, m) => path.join(dir, `${m.file}.ok`);

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (b) => h.update(b)).on('error', reject).on('end', () => resolve(h.digest('hex')));
  });
}

// 'ready' | 'missing' | 'broken' (есть файл, но не тот размер, нет метки проверки или не распакован)
export function modelState(dir, id, catalog = MODELS) {
  const m = catalog[id];
  if (!m) throw fail('unknown-model');
  const f = path.join(dir, m.file);
  let st = null;
  try { st = fs.statSync(f); } catch { /* нет */ }
  if (!st) return fs.existsSync(`${f}.part`) ? 'broken' : 'missing';
  if (st.size !== m.size) return 'broken';
  let ok = '';
  try { ok = fs.readFileSync(okFile(dir, m), 'utf8').trim(); } catch { /* нет метки */ }
  if (ok !== m.sha256) return 'broken';
  if (m.unzip && !m.unzip.files.every((x) => fs.existsSync(path.join(dir, m.unzip.dir, x)))) return 'broken';
  return 'ready';
}

export const modelsInfo = (dir, catalog = MODELS) => Object.fromEntries(Object.entries(catalog).map(([id, m]) => [id, { state: modelState(dir, id, catalog), size: m.size, license: m.license }]));

function rmQuiet(f) { try { fs.rmSync(f, { force: true, recursive: true }); } catch { /* занят - перезапишется */ } }

function unpack(dir, m, file) {
  const want = new Set(m.unzip.files);
  const found = unzipSync(new Uint8Array(fs.readFileSync(file)), { filter: (e) => want.has(e.name) });
  const out = path.join(dir, m.unzip.dir);
  rmQuiet(out);
  for (const name of m.unzip.files) {
    const data = found[name];
    if (!data) throw fail('bad-archive', `bad-archive: ${name}`);
    fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
    fs.writeFileSync(path.join(out, name), data);
  }
}

// Скачать (если ещё не готово) и вернуть путь. progress(доля 0..1, получено, всего). Отмена - signal.
export async function ensureModel(dir, id, { fetchImpl = globalThis.fetch, signal, progress = () => {}, catalog = MODELS } = {}) {
  const m = catalog[id];
  if (!m) throw fail('unknown-model');
  if (modelState(dir, id, catalog) === 'ready') return modelPath(dir, id, catalog);
  fs.mkdirSync(dir, { recursive: true });
  const final = path.join(dir, m.file), part = `${final}.part`;
  rmQuiet(okFile(dir, m)); rmQuiet(final); rmQuiet(part);
  let res;
  try { res = await fetchImpl(m.url, { signal, redirect: 'follow' }); } catch (err) {
    if (signal?.aborted) throw fail('canceled');
    throw fail('offline', `offline: ${err.message}`);
  }
  if (!res.ok || !res.body) throw fail('http', `http ${res.status}`);
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(part, 'w');
  let got = 0;
  const reader = res.body.getReader();
  try {
    for (;;) {
      if (signal?.aborted) throw fail('canceled');
      let chunk;
      try { chunk = await reader.read(); } catch (err) { throw signal?.aborted ? fail('canceled') : fail('offline', `offline: ${err.message}`); }
      if (chunk.done) break;
      const b = chunk.value;
      got += b.length;
      if (got > m.size) throw fail('bad-size', `bad-size: > ${m.size}`);
      h.update(b);
      fs.writeSync(fd, b);
      progress(got / m.size, got, m.size);
    }
  } catch (err) {
    fs.closeSync(fd); rmQuiet(part);
    reader.cancel().catch(() => {});        // соединение закрыть: сервер не шлёт дальше
    throw err;
  }
  fs.closeSync(fd);
  const sum = h.digest('hex');
  if (got !== m.size) { rmQuiet(part); throw fail('bad-size', `bad-size: ${got} != ${m.size}`); }
  if (sum !== m.sha256) { rmQuiet(part); throw fail('bad-hash', `bad-hash: ${sum}`); }
  fs.renameSync(part, final);
  if (m.unzip) unpack(dir, m, final);
  fs.writeFileSync(okFile(dir, m), m.sha256);
  progress(1, m.size, m.size);
  return modelPath(dir, id, catalog);
}
