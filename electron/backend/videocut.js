// Видеоредактор, п. 12: убрать фон в видео (только ПК). Кусок клипа [from, to] покадрово через U²-Net (u2netp):
// ffmpeg отдаёт кадры RGBA, сеть даёт маску, маска идёт в прозрачность, второй ffmpeg пишет WebM VP9 с прозрачностью
// (звук куска - рядом, Opus). Копия лежит в кэше под именем по файлу, куску и модели: тот же запрос - та же копия.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { probe } from './ffmpeg.js';
import { runU2 } from './aiphoto.js';
import { u2Input, u2Mask, U2_SIZE } from '../../web/core/aiphoto.js';

export const CUT_LONG = 1280;          // длинная сторона копии не больше (сеть всё равно смотрит в 320x320)
export const CUT_FPS = 30;             // частота копии не выше

// Размер копии: длинная сторона <= CUT_LONG, обе стороны чётные (yuva420p)
export function cutSize(w, h, long = CUT_LONG) {
  const k = Math.min(1, long / Math.max(w, h));
  const even = (v) => Math.max(2, Math.round((v * k) / 2) * 2);
  return [even(w), even(h)];
}
export const cutName = (file, st, from, to, model) => `${crypto.createHash('sha1').update(`${path.resolve(file)}|${st.size}|${Math.round(st.mtimeMs)}|${from}|${to}|${model}`).digest('hex').slice(0, 20)}.webm`;

// Кадр RGBA -> тот же кадр с прозрачностью из маски сети (rgba меняется на месте)
export async function cutFrame(rgba, w, h, run) {
  const pred = await run(u2Input(rgba, w, h));
  const m = u2Mask(pred, U2_SIZE, w, h);
  for (let i = 0; i < w * h; i++) rgba[i * 4 + 3] = m[i];
  return rgba;
}

export async function cutoutVideo(bin, file, dir, { modelFile, from = 0, to, signal, progress = () => {}, run = (x) => runU2(modelFile, x) } = {}) {
  const st = fs.statSync(file);
  const info = await probe(bin, file);
  if (!(info.width > 0 && info.height > 0)) throw new Error('unsupported');
  const end = Math.min(to ?? info.duration, info.duration || Infinity);
  if (!(end - from > 0)) throw new Error('empty-clip');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, cutName(file, st, from, end, path.basename(modelFile || 'u2netp')));
  if (fs.existsSync(out) && fs.statSync(out).size > 0) return { path: out, cached: true, width: 0, height: 0 };
  const [w, h] = cutSize(info.width, info.height);
  const fps = Math.min(CUT_FPS, info.fps > 0 ? info.fps : CUT_FPS);
  const total = Math.max(1, Math.round((end - from) * fps));
  const tmp = `${out}.part`;
  const dec = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-ss', String(from), '-to', String(end), '-i', file, '-vf', `fps=${fps},scale=${w}:${h},format=rgba`, '-f', 'rawvideo', '-'], { windowsHide: true });
  const enc = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(fps), '-i', '-',
    '-ss', String(from), '-to', String(end), '-i', file, '-map', '0:v', '-map', '1:a?', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '30',
    '-deadline', 'realtime', '-cpu-used', '8', '-auto-alt-ref', '0', '-c:a', 'libopus', '-b:a', '96k', '-shortest', '-f', 'webm', tmp], { windowsHide: true });
  const kill = () => { dec.kill('SIGKILL'); enc.kill('SIGKILL'); };
  signal?.addEventListener('abort', kill, { once: true });
  let encErr = '';
  enc.stderr.on('data', (c) => { encErr = (encErr + c).slice(-4000); });
  dec.stderr.on('data', () => {});
  const encDone = new Promise((resolve) => enc.on('close', resolve));
  enc.stdin.on('error', () => {});                 // остановленный кодер: запись в закрытую трубу - не падение
  const frame = w * h * 4;
  let buf = Buffer.alloc(0), n = 0;
  try {
    for await (const chunk of dec.stdout) {
      if (signal?.aborted) break;
      buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
      while (buf.length >= frame) {
        const px = new Uint8ClampedArray(buf.buffer.slice(buf.byteOffset, buf.byteOffset + frame));
        buf = buf.subarray(frame);
        await cutFrame(px, w, h, run);
        if (!enc.stdin.write(Buffer.from(px.buffer))) await new Promise((r) => enc.stdin.once('drain', r));
        n++;
        progress(Math.min(0.99, n / total));
      }
    }
    enc.stdin.end();
    const code = await encDone;
    if (signal?.aborted) throw new Error('canceled');
    if (code !== 0 || n === 0) throw Object.assign(new Error('ffmpeg-failed'), { log: encErr });
  } catch (e) {
    kill();
    fs.rmSync(tmp, { force: true });       // остановленная или упавшая копия не остаётся в кэше
    throw signal?.aborted ? new Error('canceled') : e;
  } finally { signal?.removeEventListener('abort', kill); }
  fs.renameSync(tmp, out);
  progress(1);
  return { path: out, cached: false, width: w, height: h, frames: n };
}
