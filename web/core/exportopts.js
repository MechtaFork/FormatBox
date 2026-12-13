// Видеоредактор, этап 10: настройки экспорта - формат (MP4, WEBM, MOV, GIF и только звук MP3, WAV, M4A), разрешение
// (как у проекта или по короткой стороне 720 / 1080 / 1440 / 2160 - до 4K), кадров в секунду (24-60), качество.
// План ffmpeg (core/editplan.js) собирает кадр в размере проекта и в конце приводит к выбранному размеру.

export const FORMATS = ['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav', 'm4a'];
export const AUDIO_ONLY = ['mp3', 'wav', 'm4a'];
export const RES = ['project', 720, 1080, 1440, 2160];
export const FPS = [24, 25, 30, 50, 60];
export const QUALITY = ['high', 'normal', 'small'];
export const DEFAULT_OPTS = { format: 'mp4', res: 'project', fps: 30, quality: 'normal' };
export const LONG_MAX = 4096;                                   // длинная сторона - не больше (4K DCI)
export const GIF_SHORT = 480, GIF_FPS = 12.5;   // GIF тяжёлый: потолок короткой стороны и частоты (у GIF шаг кадра - сотые секунды: 100/8)
const even = (v) => Math.max(2, Math.round(v / 2) * 2);

export function cleanOpts(o = {}) {
  const res = RES.includes(o.res) ? o.res : RES.includes(Number(o.res)) ? Number(o.res) : DEFAULT_OPTS.res;
  return {
    format: FORMATS.includes(o.format) ? o.format : DEFAULT_OPTS.format,
    res,
    fps: FPS.includes(Number(o.fps)) ? Number(o.fps) : DEFAULT_OPTS.fps,
    quality: QUALITY.includes(o.quality) ? o.quality : DEFAULT_OPTS.quality,
  };
}
export const isAudioOnly = (o) => AUDIO_ONLY.includes(o.format);

// Размер готового видео: кадр проекта [w, h] -> по короткой стороне res, пропорция та же, чётные, длинная <= 4096
export function outSize([w, h], o) {
  const opts = cleanOpts(o);
  let short = opts.res === 'project' ? Math.min(w, h) : opts.res;
  if (opts.format === 'gif') short = Math.min(short, GIF_SHORT);
  let k = short / Math.min(w, h);
  if (Math.max(w, h) * k > LONG_MAX) k = LONG_MAX / Math.max(w, h);
  if (opts.res === 'project' && opts.format !== 'gif' && k >= 1) return [w, h];
  return [even(w * k), even(h * k)];
}
export const outFps = (o) => { const opts = cleanOpts(o); return opts.format === 'gif' ? Math.min(opts.fps, GIF_FPS) : opts.fps; };

// WEBM - VP8 (libvpx): VP9 в ffmpeg.wasm 0.12.10 падает (memory access out of bounds, проверено 12.12), VP8 - нет;
// у VP8 crf работает вместе с потолком потока -b:v
const CRF = { x264: { high: 18, normal: 23, small: 28 }, vp8: { high: 10, normal: 20, small: 32 } };
const VP8_MAX = { high: '8M', normal: '4M', small: '2M' };
// звук WEBM - Vorbis: libopus в ffmpeg.wasm падает на звуке после aformat (проверено 12.12)
const VORBIS_Q = { high: 6, normal: 4, small: 2 };
const AAC = { high: '256k', normal: '160k', small: '96k' };
const MP3Q = { high: 2, normal: 4, small: 6 };
export const crfOf = (o) => { const q = cleanOpts(o); return q.format === 'webm' ? CRF.vp8[q.quality] : CRF.x264[q.quality]; };

// Кодеки и контейнер (после -map): video - метка видео или null (только звук), audio - метка звука или null (GIF)
export function outputArgs(o, video, audio) {
  const q = cleanOpts(o);
  const m = [...(video ? ['-map', `[${video}]`] : []), ...(audio ? ['-map', `[${audio}]`] : [])];
  switch (q.format) {
    case 'webm': return [...m, '-c:v', 'libvpx', '-crf', String(crfOf(q)), '-b:v', VP8_MAX[q.quality], '-deadline', 'realtime', '-cpu-used', '8', '-pix_fmt', 'yuv420p', '-c:a', 'libvorbis', '-q:a', String(VORBIS_Q[q.quality])];
    case 'mov': return [...m, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crfOf(q)), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', AAC[q.quality], '-f', 'mov'];
    case 'gif': return [...m, '-loop', '0', '-f', 'gif'];
    case 'mp3': return [...m, '-c:a', 'libmp3lame', '-q:a', String(MP3Q[q.quality])];
    case 'wav': return [...m, '-c:a', 'pcm_s16le'];
    case 'm4a': return [...m, '-c:a', 'aac', '-b:a', AAC[q.quality]];
    default: return [...m, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crfOf(q)), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', AAC[q.quality], '-movflags', '+faststart'];
  }
}
export const extOf = (o) => cleanOpts(o).format;
