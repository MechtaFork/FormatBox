// Видеоредактор, этап 11б: прокси-копии тяжёлого видео (больше 1080p) для плавного просмотра в ПК-версии.
// Копия 540p (быстрый H.264, ключевой кадр каждые 15 кадров - перемотка без задержки) лежит в своей папке кэша;
// имя - по пути, размеру и времени файла: тот же файл - та же копия, изменённый - новая. Экспорт всегда из исходника.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { runFfmpeg } from './ffmpeg.js';

export const PROXY_HEIGHT = 540;
export const proxyName = (file, st) => `${crypto.createHash('sha1').update(`${path.resolve(file)}|${st.size}|${Math.round(st.mtimeMs)}`).digest('hex').slice(0, 20)}.mp4`;

// Копия, которая сейчас делается: второй запрос того же файла ждёт её, а не пишет ту же копию вторым ffmpeg
const inflight = new Map();

export async function makeProxy(bin, file, dir, { signal, progress, duration } = {}) {
  const st = fs.statSync(file);
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, proxyName(file, st));
  if (fs.existsSync(out) && fs.statSync(out).size > 0) return { path: out, cached: true };
  if (inflight.has(out)) { await inflight.get(out); return { path: out, cached: true }; }
  const job = encode(bin, file, out, { signal, progress, duration });
  inflight.set(out, job);
  try { await job; } finally { inflight.delete(out); }
  return { path: out, cached: false };
}

async function encode(bin, file, out, { signal, progress, duration }) {
  const tmp = `${out}.part`;
  try {
    await runFfmpeg(bin, ['-hide_banner', '-y', '-i', file, '-vf', `scale=-2:${PROXY_HEIGHT}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-g', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-f', 'mp4', tmp], { signal, duration, onProgress: progress });
  } catch (e) {
    // остановленная или упавшая копия не остаётся мусором в кэше
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  fs.renameSync(tmp, out);
}
