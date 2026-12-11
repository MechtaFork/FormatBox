// Видеоредактор: проект -> аргументы ffmpeg (одна команда с filter_complex). Без окна и без ffmpeg:
// законы проверяют сам план, окно (браузер - ffmpeg.wasm, ПК - ffmpeg) только запускает его.
import { layout, clipLen, duration, ASPECTS } from './timeline.js';

// v2: свойства дорожки предмета (у проекта v1 дорожек нет - всё слышно и видно)
const trackProps = (p, tid) => (p.tracks && p.tracks.find((t) => t.id === tid)) || { muted: false, hidden: false, volume: 1 };

const r3 = (v) => String(Math.round(v * 1000) / 1000);
const AFMT = 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo';
const XFADE = { fade: 'fade', slide: 'slideleft' };

// atempo берёт 0,5..2: скорость вне этого - цепочкой
export function atempoChain(speed) {
  const parts = [];
  let s = speed;
  while (s > 2 + 1e-9) { parts.push(2); s /= 2; }
  while (s < 0.5 - 1e-9) { parts.push(0.5); s /= 0.5; }
  if (Math.abs(s - 1) > 1e-9) parts.push(Math.round(s * 1e6) / 1e6);
  return parts.map((x) => `atempo=${x}`);
}

// files: { video: [имя на клип], overlay: [имя на предмет поверх], audio: [имя на кусок звука], text: [PNG во весь кадр
// на подпись] }. Дорожки: заглушённая - без звука, скрытая - без картинки (главная - чёрный кадр той же длины),
// громкость дорожки множится на громкость предмета; у клипа с отделённым звуком (audioOff) свой звук - тишина.
export function exportPlan(p, files, { fps = 30, crf = 23, output = 'out.mp4' } = {}) {
  const [w, h] = ASPECTS[p.aspect];
  const total = duration(p);
  if (!(total > 0)) throw new Error('empty-project');
  const args = ['-hide_banner', '-y'];
  const graph = [];
  let n = 0;
  const fit = `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${fps},format=yuv420p`;
  const lay = layout(p);
  const main = trackProps(p, 'main');
  const mainGain = main.muted ? 0 : main.volume;

  // видео и его звук
  p.video.forEach((c, k) => {
    const len = clipLen(c);
    if (c.kind === 'image') args.push('-loop', '1', '-t', r3(len), '-i', files.video[k]);
    else args.push('-i', files.video[k]);
    const i = n++;
    if (c.kind === 'image') graph.push(`[${i}:v]${fit},trim=duration=${r3(len)},setpts=PTS-STARTPTS[v${k}]`);
    else graph.push(`[${i}:v]trim=start=${r3(c.in)}:end=${r3(c.out)},setpts=(PTS-STARTPTS)/${r3(c.speed)},${fit}[v${k}]`);
    if (c.hasAudio && c.kind !== 'image' && !c.audioOff && mainGain > 0) {
      graph.push(`[${i}:a]atrim=start=${r3(c.in)}:end=${r3(c.out)},asetpts=PTS-STARTPTS,${[...atempoChain(c.speed), `volume=${r3((c.volume ?? 1) * mainGain)}`].join(',')},${AFMT}[a${k}]`);
    } else {
      graph.push(`anullsrc=r=44100:cl=stereo,atrim=duration=${r3(len)},${AFMT}[a${k}]`);
    }
  });

  let v = null; let a = null;
  if (p.video.length) {
    v = 'v0'; a = 'a0';
    // скрытая главная: та же склейка (длина и переходы те же), потом кадр заливается чёрным
    for (let k = 1; k < p.video.length; k++) {
      const ov = lay[k].overlap;
      if (ov > 0) {
        graph.push(`[${v}][v${k}]xfade=transition=${XFADE[p.video[k].trans.type]}:duration=${r3(ov)}:offset=${r3(lay[k].start)}[vx${k}]`);
        graph.push(`[${a}][a${k}]acrossfade=d=${r3(ov)}[ax${k}]`);
      } else {
        graph.push(`[${v}][v${k}]concat=n=2:v=1:a=0[vx${k}]`);
        graph.push(`[${a}][a${k}]concat=n=2:v=0:a=1[ax${k}]`);
      }
      v = `vx${k}`; a = `ax${k}`;
    }
    // музыка и подписи могут идти дольше видео: последний кадр держится
    if (total > lay[lay.length - 1].end + 1e-6) {
      graph.push(`[${v}]tpad=stop_mode=clone:stop_duration=${r3(total - lay[lay.length - 1].end)}[vpad]`);
      v = 'vpad';
    }
    if (main.hidden) { graph.push(`[${v}]drawbox=c=black:t=fill[vhid]`); v = 'vhid'; }
  } else {
    graph.push(`color=c=black:s=${w}x${h}:r=${fps}:d=${r3(total)},format=yuv420p[vbase]`);
    v = 'vbase';
  }
  // основа звука на всю длину: тишина, поверх - звук клипов
  graph.push(`anullsrc=r=44100:cl=stereo,atrim=duration=${r3(total)},${AFMT}[abase]`);
  const mix = ['abase'];
  if (a) mix.push(a);

  // поверх (картинка в картинке): снизу вверх по порядку дорожек; вписать в кадр x scale, центр в (x, y),
  // прозрачность, на своём месте шкалы; свой звук - в общую смесь
  const order = (p.tracks || []).filter((t) => t.kind === 'overlay').map((t) => t.id);
  const ovs = (p.overlay || []).map((o, k) => ({ o, k })).sort((x, y) => order.indexOf(x.o.track) - order.indexOf(y.o.track));
  for (const { o, k } of ovs) {
    const tp = trackProps(p, o.track);
    const len = (o.out - o.in) / o.speed;
    if (o.kind === 'image') args.push('-loop', '1', '-t', r3(len), '-i', files.overlay[k]);
    else args.push('-i', files.overlay[k]);
    const i = n++;
    if (!tp.hidden) {
      const bw = Math.max(2, Math.round(w * o.scale)), bh = Math.max(2, Math.round(h * o.scale));
      const src = o.kind === 'image' ? `trim=duration=${r3(len)},setpts=PTS-STARTPTS` : `trim=start=${r3(o.in)}:end=${r3(o.out)},setpts=(PTS-STARTPTS)/${r3(o.speed)}`;
      graph.push(`[${i}:v]${src},fps=${fps},scale=${bw}:${bh}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,format=yuva420p,colorchannelmixer=aa=${r3(o.opacity)},setpts=PTS+${r3(o.start)}/TB[o${k}]`);
      graph.push(`[${v}][o${k}]overlay=x=${r3(o.x * w)}-w/2:y=${r3(o.y * h)}-h/2:eof_action=pass:enable='between(t,${r3(o.start)},${r3(o.start + len)})'[vo${k}]`);
      v = `vo${k}`;
    }
    const g = tp.muted ? 0 : tp.volume * o.volume;
    if (o.hasAudio && o.kind !== 'image' && !o.audioOff && g > 0) {
      const ms = Math.round(o.start * 1000);
      const chain = [`atrim=start=${r3(o.in)}:end=${r3(o.out)}`, 'asetpts=PTS-STARTPTS', ...atempoChain(o.speed), `volume=${r3(g)}`];
      if (ms > 0) chain.push(`adelay=${ms}|${ms}`);
      graph.push(`[${i}:a]${chain.join(',')},${AFMT}[oa${k}]`);
      mix.push(`oa${k}`);
    }
  }

  p.audio.forEach((m, k) => {
    const tp = trackProps(p, m.track);
    if (tp.muted || !(tp.volume > 0)) return;            // заглушённая дорожка - файл не нужен
    args.push('-i', files.audio[k]);
    const i = n++;
    const sp = m.speed || 1;
    const len = (m.out - m.in) / sp;
    const ms = Math.round(m.start * 1000);
    const chain = [`atrim=start=${r3(m.in)}:end=${r3(m.out)}`, 'asetpts=PTS-STARTPTS', ...atempoChain(sp), `volume=${r3(m.volume * tp.volume)}`];
    if (m.fadeIn > 0) chain.push(`afade=t=in:st=0:d=${r3(m.fadeIn)}`);
    if (m.fadeOut > 0) chain.push(`afade=t=out:st=${r3(len - m.fadeOut)}:d=${r3(m.fadeOut)}`);
    if (ms > 0) chain.push(`adelay=${ms}|${ms}`);
    graph.push(`[${i}:a]${chain.join(',')},${AFMT}[m${k}]`);
    mix.push(`m${k}`);
  });
  graph.push(`${mix.map((x) => `[${x}]`).join('')}amix=inputs=${mix.length}:duration=first:normalize=0[aout]`);

  p.text.forEach((x, k) => {
    if (trackProps(p, x.track).hidden) return;
    args.push('-i', files.text[k]);
    const i = n++;
    graph.push(`[${v}][${i}:v]overlay=0:0:enable='between(t,${r3(x.start)},${r3(x.end)})'[vt${k}]`);
    v = `vt${k}`;
  });

  args.push('-filter_complex', graph.join(';'), '-map', `[${v}]`, '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', r3(total), output);
  return { args, duration: total, width: w, height: h, inputs: n };
}
