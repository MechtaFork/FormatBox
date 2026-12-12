// Видеоредактор, этап 10б: экспорт в ПК-версии родным ffmpeg (быстро, до 4K60). План строит сам главный процесс из
// файла проекта (core/editplan.js - тот же, что в браузере), окно присылает только проект, пути разрешённых файлов
// и готовые картинки подписей / файлы LUT - произвольных аргументов ffmpeg из окна нет.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runFfmpeg, probe } from './ffmpeg.js';
import { saveResult } from './files.js';
import { loadProject } from '../../web/core/timeline.js';
import { exportPlan } from '../../web/core/editplan.js';
import { usesVidstab } from '../../web/core/clipfx.js';
import { lutFiles } from '../../web/core/color.js';
import { cleanOpts, extOf } from '../../web/core/exportopts.js';

const SAFE = /^[a-z0-9][a-z0-9._-]{0,80}$/i;

// project - текст файла проекта; sources - { video, overlay, audio, bg } пути (уже проверенные guard.file);
// texts - картинки подписей [{ name, bytes }] по порядку подписей; out - { dir, source }
export async function editExport(bin, { project, sources, texts = [], opts = {}, out }, { signal, progress } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-edit-'));
  try {
    const r = await renderEdit(bin, { project: loadProject(project), sources, texts, opts }, tmp, { signal, progress });
    // имя по общему закону: «имя-edit.mp4» рядом с первым клипом или в выбранной папке, чужое не перетирается
    const placed = saveResult(r.file, out.source, r.ext, out.dir, 'edit');
    return { ...placed, width: r.width, height: r.height, format: r.ext };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// Собрать монтаж во временной папке tmp (её убирает вызвавший): p0 - уже открытый проект (loadProject).
// Этап 12 берёт отсюда звук всего монтажа для распознавания речи.
export async function renderEdit(bin, { project: p0, sources: given, texts = [], opts = {} }, tmp, { signal, progress } = {}) {
  let sources = given;
  const o = cleanOpts(opts);
  const ext = extOf(o);
  if (sources.video.length !== p0.video.length || sources.overlay.length !== p0.overlay.length || sources.audio.length !== p0.audio.length || texts.length !== p0.text.length) throw new Error('bad-project');
  // файл без пути на диске (стикер, нарисованный окном) приходит байтами - во временную папку под своим именем
  const local = (kind) => (f, k) => {
    if (typeof f === 'string') return f;
    const ext = String(f?.ext || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin';
    const name = path.join(tmp, `in-${kind}${k}.${ext}`);
    fs.writeFileSync(name, Buffer.from(f.bytes));
    return name;
  };
  sources = { video: sources.video.map(local('v')), overlay: sources.overlay.map(local('o')), audio: sources.audio.map(local('a')), bg: sources.bg ? local('b')(sources.bg, 0) : null };
  // есть ли звук у видео - спросить сам файл (как ffmpegHasAudio в браузере)
  const hasA = async (file) => { try { return Boolean((await probe(bin, file)).hasAudio); } catch { return false; } };
  const p = { ...p0 };
  p.video = await Promise.all(p0.video.map(async (c, k) => (c.kind === 'video' ? { ...c, hasAudio: await hasA(sources.video[k]) } : c)));
  p.overlay = await Promise.all(p0.overlay.map(async (c, k) => (c.kind === 'video' ? { ...c, hasAudio: await hasA(sources.overlay[k]) } : c)));
  const textNames = texts.map((x, k) => {
    const name = `tx${k}.png`;
    fs.writeFileSync(path.join(tmp, name), Buffer.from(x.bytes));
    return name;
  });
  for (const f of lutFiles(p)) { if (!SAFE.test(f.name)) throw new Error('bad-project'); fs.writeFileSync(path.join(tmp, f.name), f.text); }
  // стабилизация: первый проход vidstabdetect по куску исходника каждого такого клипа (файл движения - в tmp)
  const stab = {};
  const need = p.video.map((c, k) => [c, k]).filter(([c]) => usesVidstab(c));
  const share = need.length ? 0.3 : 0;
  for (const [j, [c, k]] of need.entries()) {
    const trf = `stab-${c.id}.trf`;
    await runFfmpeg(bin, ['-hide_banner', '-y', '-stats_period', '0.2', '-ss', String(c.in), '-to', String(c.out), '-i', sources.video[k], '-vf', `vidstabdetect=result=${trf}:shakiness=8`, '-an', '-f', 'null', '-'], { signal, duration: c.out - c.in, onProgress: (v) => progress?.(((j + v) / need.length) * share), cwd: tmp });
    stab[c.id] = trf;
  }
  const output = `out.${ext}`;
  const plan = exportPlan(p, { video: sources.video, overlay: sources.overlay, audio: sources.audio, text: textNames, bg: sources.bg || null }, { output, ...o, stab });
  await runFfmpeg(bin, plan.args, { signal, duration: plan.duration, onProgress: share ? (v) => progress?.(share + v * (1 - share)) : progress, cwd: tmp });
  return { file: path.join(tmp, output), ext, width: plan.width, height: plan.height, duration: plan.duration };
}
