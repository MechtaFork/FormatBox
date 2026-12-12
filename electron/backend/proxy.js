// Видеоредактор, этап 11б: прокси-копии тяжёлого видео (больше 1080p) для плавного просмотра в ПК-версии.
// Копия 540p (быстрый H.264, ключевой кадр каждые 15 кадров - перемотка без задержки) лежит в своей папке кэша;
// имя - по пути, размеру и времени файла: тот же файл - та же копия, изменённый - новая. Экспорт всегда из исходника.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { runFfmpeg } from './ffmpeg.js';

export const PROXY_HEIGHT = 540;
export const proxyName = (file, st) => `${crypto.createHash('sha1').update(`${path.resolve(file)}|${st.size}|${Math.round(st.mtimeMs)}`).digest('hex').slice(0, 20)}.mp4`;

export async function makeProxy(bin, file, dir, { signal, progress, duration } = {}) {
  const st = fs.statSync(file);
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, proxyName(file, st));
  if (fs.existsSync(out) && fs.statSync(out).size > 0) return { path: out, cached: true };
  const tmp = `${out}.part`;
  await runFfmpeg(bin, ['-hide_banner', '-y', '-i', file, '-vf', `scale=-2:${PROXY_HEIGHT}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-g', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-f', 'mp4', tmp], { signal, duration, onProgress: progress });
  fs.renameSync(tmp, out);
  return { path: out, cached: false };
}
