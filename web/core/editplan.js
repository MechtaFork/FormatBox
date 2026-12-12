// Видеоредактор: проект -> аргументы ffmpeg (одна команда с filter_complex). Без окна и без ffmpeg:
// законы проверяют сам план, окно (браузер - ffmpeg.wasm, ПК - ffmpeg) только запускает его.
import { layout, clipLen, duration } from './timeline.js';
import { frameSize, bgOf, bgSigma } from './canvas.js';
import { fx, isPlainFx, speedSegments, geomFilters, keyColor, curveFactor } from './clipfx.js';
import { isMoving, isKeyed, propCurve, propAt, pwlExpr, opacityCmds } from './keys.js';
import { colorFilters, lutName } from './color.js';
import { isAnimated, animSpans, needsScale, needsSlide, animExpr, textCenter } from './text.js';
import { effectSegs } from './effects.js';
import { soundFilters, normFilter } from './audiofx.js';
import { cleanOpts, outSize, outputArgs, isAudioOnly, GIF_FPS } from './exportopts.js';

// Этап 4 (ключевые кадры): кадр предмета с движением - слой во весь кадр. Исходник вписывается в кадр, кладётся на
// прозрачное поле на 2 px шире с каждой стороны (край не тянется), perspective с eval=frame переносит углы поля туда,
// где они в этот кадр: центр (x, y), размер scale, наклон angle - те же числа, что в просмотре. Номер кадра in / fps -
// время от начала предмета. Непрозрачность с ключами - командами sendcmd по кадрам.
function movingLayer(items, c, len, w, h, fps, name, key = '') {
  const tv = `(in/${fps})`;
  const ex = (prop) => pwlExpr(propCurve(items, c, prop, len), tv);
  const head = `st(0,${ex('x')});st(1,${ex('y')});st(2,${ex('scale')});st(3,(${ex('angle')})*PI/180)`;
  const hw = w / 2 + 2, hh = h / 2 + 2;
  const per = [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]].map(([dx, dy], i) =>
    `x${i}='${head};ld(0)*${w}+2+ld(2)*(cos(ld(3))*(${dx})-sin(ld(3))*(${dy}))':y${i}='${head};ld(1)*${h}+2+ld(2)*(sin(ld(3))*(${dx})+cos(ld(3))*(${dy}))'`).join(':');
  let op = '';
  if (isKeyed(c, 'opacity')) {
    const curve = propCurve(items, c, 'opacity', len);
    op = `,sendcmd=c='${opacityCmds(curve, len, fps, `colorchannelmixer@${name}`)}',colorchannelmixer@${name}=aa=${r3(propAt(items, c, 'opacity', 0))}`;
  } else {
    const o = propAt(items, c, 'opacity', 0);
    if (o < 1) op = `,colorchannelmixer=aa=${r3(o)}`;
  }
  return `scale=${w}:${h}:force_original_aspect_ratio=decrease,setsar=1,format=yuva420p${key},pad=${w + 4}:${h + 4}:(ow-iw)/2:(oh-ih)/2:color=black@0,perspective=${per}:sense=destination:eval=frame${op}`;
}
// Громкость с ключами - выражение от времени t (кусок звука начинается с 0)
const volExpr = (items, c, len) => (isKeyed(c, 'volume') ? pwlExpr(propCurve(items, c, 'volume', len), 't') : null);
const volFilter = (gain, expr) => (expr ? `volume=volume='${r3(gain)}*(${expr})':eval=frame` : `volume=${r3(gain)}`);

// Видео клипа до места в кадре: обрезка, скорость или кривая (куски склеиваются), реверс, стоп-кадр, кадрирование
// и поворот. Пишет сегменты в graph, возвращает метку потока.
function videoChain(graph, c, i, len, fps, tag, trf = null) {
  const geo = geomFilters(c, trf);
  const tail = geo.length ? `,${geo.join(',')}` : '';
  if (c.kind === 'image') { graph.push(`[${i}:v]trim=duration=${r3(len)},setpts=PTS-STARTPTS${tail}[${tag}]`); return tag; }
  if (c.kind === 'freeze') {
    const at = c.at ?? 0;
    graph.push(`[${i}:v]trim=start=${r3(at)}:end=${r3(at + 0.25)},setpts=PTS-STARTPTS,fps=${fps},loop=loop=${Math.ceil(len * fps) + 2}:size=1:start=0,trim=duration=${r3(len)},setpts=PTS-STARTPTS${tail}[${tag}]`);
    return tag;
  }
  const segs = speedSegments(c);
  const rev = fx(c).reverse ? ',reverse' : '';
  if (segs.length === 1) {
    graph.push(`[${i}:v]trim=start=${r3(c.in)}:end=${r3(c.out)},setpts=(PTS-STARTPTS)/${r3(c.speed)}${rev}${tail}[${tag}]`);
    return tag;
  }
  graph.push(`[${i}:v]split=${segs.length}${segs.map((_, j) => `[${tag}s${j}]`).join('')}`);
  segs.forEach((g, j) => graph.push(`[${tag}s${j}]trim=start=${r3(g.from)}:end=${r3(g.to)},setpts=(PTS-STARTPTS)/${r3(g.speed)}[${tag}c${j}]`));
  graph.push(`${segs.map((_, j) => `[${tag}c${j}]`).join('')}concat=n=${segs.length}:v=1:a=0${rev}${tail}[${tag}]`);
  return tag;
}

// Звук клипа: те же куски, что у видео (atempo на каждый), реверс; громкость gain
function audioChain(graph, c, i, gain, tag, vol = null) {
  const segs = speedSegments(c);
  const rev = fx(c).reverse ? ',areverse' : '';
  const piece = (g) => [`atrim=start=${r3(g.from)}:end=${r3(g.to)}`, 'asetpts=PTS-STARTPTS', ...atempoChain(g.speed)].join(',');
  // этап 8: звук предмета (шумоподавление, эквалайзер, голос) - до громкости, выравнивание - после
  const sf = soundFilters(c), nf = normFilter(c);
  const tail = `${sf ? `,${sf}` : ''},${volFilter(gain, vol)}${nf ? `,${nf}` : ''},${AFMT}`;
  if (segs.length === 1) { graph.push(`[${i}:a]${piece(segs[0])}${rev}${tail}[${tag}]`); return; }
  graph.push(`[${i}:a]asplit=${segs.length}${segs.map((_, j) => `[${tag}s${j}]`).join('')}`);
  segs.forEach((g, j) => graph.push(`[${tag}s${j}]${piece(g)}[${tag}c${j}]`));
  graph.push(`${segs.map((_, j) => `[${tag}c${j}]`).join('')}concat=n=${segs.length}:v=0:a=1${rev}${tail}[${tag}]`);
}
const BLEND_FF = { multiply: ['multiply', 'white'], darken: ['darken', 'white'], screen: ['screen', 'black'], lighten: ['lighten', 'black'], add: ['addition', 'black'], overlay: ['overlay', 'gray'] };

// v2: свойства дорожки предмета (у проекта v1 дорожек нет - всё слышно и видно)
const trackProps = (p, tid) => (p.tracks && p.tracks.find((t) => t.id === tid)) || { muted: false, hidden: false, volume: 1 };

const r3 = (v) => String(Math.round(v * 1000) / 1000);
const AFMT = 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo';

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
export function exportPlan(p, files, { fps: fps0 = 30, crf, output = 'out.mp4', format, res, quality, stab = null } = {}) {
  // этап 10: формат, разрешение, качество; у GIF частота с потолком (core/exportopts.js)
  const opts = cleanOpts({ format, res, quality, fps: fps0 });
  const fps = opts.format === 'gif' ? Math.min(fps0, GIF_FPS) : fps0;
  const [w, h] = frameSize(p);
  const bg = bgOf(p);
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
    let src = videoChain(graph, c, i, len, fps, `vs${k}`, stab?.[c.id] || null);
    // этап 9: фон под клипом (где клип не закрывает кадр) - кадр w x h длиной клипа; чёрный - как раньше.
    // Размытый фон - из клипа до цвета (так же рисует просмотр)
    let back = null;
    if (bg) {
      back = `bg${k}`;
      const cover = `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,fps=${fps}`;
      if (bg.kind === 'color') graph.push(`color=c=0x${bg.color.slice(1)}:s=${w}x${h}:r=${fps}:d=${r3(len)},format=yuv420p[${back}]`);
      else if (bg.kind === 'blur') {
        graph.push(`[${src}]split[bs${k}][bf${k}]`);
        graph.push(`[bs${k}]${cover},gblur=sigma=${r3(bgSigma(bg.blur, h))},format=yuv420p[${back}]`);
        src = `bf${k}`;
      } else {
        args.push('-loop', '1', '-t', r3(len), '-i', files.bg);
        graph.push(`[${n++}:v]${cover},format=yuv420p[${back}]`);
      }
    }
    // этап 5: цвет (насыщенность, тон, LUT) - после кадрирования и поворота, до места в кадре
    const col = colorFilters(p, c, lutName('video', k));
    if (col) { graph.push(`[${src}]${col}[vc${k}]`); src = `vc${k}`; }
    const f = fx(c);
    if (isMoving('video', c)) {
      graph.push(`[${src}]fps=${fps},${movingLayer('video', c, len, w, h, fps, `opv${k}`)}[vf${k}]`);
      if (!back) graph.push(`color=c=black:s=${w}x${h}:r=${fps}:d=${r3(len)}[vb${k}]`);
      graph.push(`[${back || `vb${k}`}][vf${k}]overlay=x=-2:y=-2:eof_action=pass,format=yuv420p,setsar=1[v${k}]`);
    } else if (isPlainFx(c) && f.opacity === 1 && !isKeyed(c, 'opacity')) {
      if (!back) graph.push(`[${src}]${fit}[v${k}]`);
      else {
        graph.push(`[${src}]scale=${w}:${h}:force_original_aspect_ratio=decrease,setsar=1,fps=${fps}[vf${k}]`);
        graph.push(`[${back}][vf${k}]overlay=x=(W-w)/2:y=(H-h)/2:eof_action=pass,format=yuv420p,setsar=1[v${k}]`);
      }
    }
    else {
      // место, размер и прозрачность в кадре: на чёрный холст той же длины
      graph.push(`[${src}]fps=${fps},scale=${Math.max(2, Math.round(w * f.scale))}:${Math.max(2, Math.round(h * f.scale))}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,format=yuva420p,colorchannelmixer=aa=${r3(f.opacity)}[vf${k}]`);
      if (!back) graph.push(`color=c=black:s=${w}x${h}:r=${fps}:d=${r3(len)}[vb${k}]`);
      graph.push(`[${back || `vb${k}`}][vf${k}]overlay=x=${r3(f.x * w)}-w/2:y=${r3(f.y * h)}-h/2:eof_action=pass,format=yuv420p,setsar=1[v${k}]`);
    }
    // этап 7б: эффекты клипа - на его кадре w x h (выход того же размера, дальше склейка)
    const fxs = effectSegs(c, `vp${k}`, `v${k}`, `x${k}`, w, h);
    if (fxs) { graph[graph.length - 1] = graph[graph.length - 1].replace(new RegExp(`\\[v${k}\\]$`), `[vp${k}]`); graph.push(...fxs); }
    if (c.hasAudio && c.kind === 'video' && !c.audioOff && mainGain > 0) {
      const ve = volExpr('video', c, len);
      audioChain(graph, c, i, ve ? mainGain : (c.volume ?? 1) * mainGain, `a${k}`, ve);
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
        graph.push(`[${v}][v${k}]xfade=transition=${p.video[k].trans.type}:duration=${r3(ov)}:offset=${r3(lay[k].start)}[vx${k}]`);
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
    const len = ((o.out - o.in) / o.speed) * curveFactor(o.curve);
    if (o.kind === 'image') args.push('-loop', '1', '-t', r3(len), '-i', files.overlay[k]);
    else if (o.alpha) args.push('-c:v', 'libvpx-vp9', '-i', files.overlay[k]);   // копия без фона: родной vp9 теряет прозрачность
    else args.push('-i', files.overlay[k]);
    const i = n++;
    if (!tp.hidden) {
      const bw = Math.max(2, Math.round(w * o.scale)), bh = Math.max(2, Math.round(h * o.scale));
      const src = videoChain(graph, o, i, len, fps, `os${k}`);
      const f = fx(o);
      // хромакей по исходным цветам, цвет - после него (прозрачность сохраняется)
      const col = colorFilters(p, o, lutName('overlay', k));
      const key = (f.key ? `,chromakey=${keyColor(f.key)}:${r3(f.key.sim)}:${r3(f.key.soft)}` : '') + (col ? `,${col},format=yuva420p` : '');
      const mode = BLEND_FF[f.blend];
      const moving = isMoving('overlay', o);
      // режим наложения: слой во весь кадр нейтрального цвета (на нём режим ничего не меняет), сверху - предмет;
      // у слоя с движением непрозрачность уже в нём (альфа), у обычного - в blend
      const body = moving ? movingLayer('overlay', o, len, w, h, fps, `opo${k}`, key)
        : `scale=${bw}:${bh}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,format=yuva420p${key},colorchannelmixer=aa=${r3(mode ? 1 : o.opacity)}`;
      graph.push(`[${src}]fps=${fps},${body},setpts=PTS+${r3(o.start)}/TB[o${k}]`);
      const place = moving ? 'x=-2:y=-2' : `x=${r3(o.x * w)}-w/2:y=${r3(o.y * h)}-h/2`;
      const at = `${place}:eof_action=pass:enable='between(t,${r3(o.start)},${r3(o.start + len)})'`;
      if (!mode) graph.push(`[${v}][o${k}]overlay=${at}[vo${k}]`);
      else {
        graph.push(`color=c=${mode[1]}:s=${w}x${h}:r=${fps}:d=${r3(total)},format=yuva420p[on${k}]`);
        graph.push(`[on${k}][o${k}]overlay=${at},format=gbrp[ol${k}]`);
        graph.push(`[${v}]format=gbrp[ob${k}]`);
        graph.push(`[ob${k}][ol${k}]blend=all_mode=${mode[0]}:all_opacity=${moving ? 1 : r3(o.opacity)},format=yuv420p[vo${k}]`);
      }
      v = `vo${k}`;
    }
    const ve = volExpr('overlay', o, len);
    const g = tp.muted ? 0 : tp.volume * (ve ? 1 : o.volume);
    if (o.hasAudio && o.kind === 'video' && !o.audioOff && g > 0) {
      const ms = Math.round(o.start * 1000);
      audioChain(graph, o, i, g, `oq${k}`, ve);
      graph.push(`[oq${k}]${ms > 0 ? `adelay=${ms}|${ms}` : 'anull'}[oa${k}]`);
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
    const ve = volExpr('audio', m, len);
    const sf = soundFilters(m), nf = normFilter(m);
    const chain = [`atrim=start=${r3(m.in)}:end=${r3(m.out)}`, 'asetpts=PTS-STARTPTS', ...atempoChain(sp), ...(sf ? [sf] : []), volFilter(ve ? tp.volume : m.volume * tp.volume, ve), ...(nf ? [nf] : [])];
    if (m.fadeIn > 0) chain.push(`afade=t=in:st=0:d=${r3(m.fadeIn)}`);
    if (m.fadeOut > 0) chain.push(`afade=t=out:st=${r3(len - m.fadeOut)}:d=${r3(m.fadeOut)}`);
    if (ms > 0) chain.push(`adelay=${ms}|${ms}`);
    graph.push(`[${i}:a]${chain.join(',')},${AFMT}[m${k}]`);
    mix.push(`m${k}`);
  });
  graph.push(`${mix.map((x) => `[${x}]`).join('')}amix=inputs=${mix.length}:duration=first:normalize=0[aout]`);

  // подписи: PNG во весь кадр (рисует окно той же функцией, что и просмотр). Этап 6: с анимацией - PNG повтором на
  // всю длину; прозрачность - fade по альфе, размер вокруг центра подписи - perspective (номер кадра / fps - время),
  // сдвиг - выражения x, y у overlay (t - время шкалы); числа - из animAt, как в просмотре
  p.text.forEach((x, k) => {
    if (trackProps(p, x.track).hidden) return;
    const anim = isAnimated(x);
    if (anim) args.push('-loop', '1', '-framerate', String(fps), '-t', r3(total), '-i', files.text[k]);
    else args.push('-i', files.text[k]);
    const i = n++;
    let src = `${i}:v`;
    const big = anim && needsScale(x);
    if (anim) {
      const { din, dout } = animSpans(x);
      const chain = ['format=rgba'];
      if (big) {
        const { cx, cy } = textCenter(x, w, h);
        const head = `st(0,${animExpr(x, 'scale', `(in/${fps})`)})`;
        const per = [[0, 0], [w + 4, 0], [0, h + 4], [w + 4, h + 4]].map(([qx, qy], j) =>
          `x${j}='${head};${r3(cx + 2)}+ld(0)*(${r3(qx - cx - 2)})':y${j}='${head};${r3(cy + 2)}+ld(0)*(${r3(qy - cy - 2)})'`).join(':');
        chain.push(`pad=${w + 4}:${h + 4}:2:2:color=black@0`, `perspective=${per}:sense=destination:eval=frame`);
      }
      if (din > 0) chain.push(`fade=t=in:st=${r3(x.start)}:d=${r3(din)}:alpha=1`);
      if (dout > 0) chain.push(`fade=t=out:st=${r3(x.end - dout)}:d=${r3(dout)}:alpha=1`);
      graph.push(`[${i}:v]${chain.join(',')}[tx${k}]`);
      src = `tx${k}`;
    }
    const place = anim && needsSlide(x) ? `x='(${animExpr(x, 'dx')})*${w}${big ? '-2' : ''}':y='(${animExpr(x, 'dy')})*${h}${big ? '-2' : ''}'` : big ? '-2:-2' : '0:0';
    graph.push(`[${v}][${src}]overlay=${place}:enable='between(t,${r3(x.start)},${r3(x.end)})'[vt${k}]`);
    v = `vt${k}`;
  });

  // размер готового видео; GIF - своя палитра, без звука; только звук - картинка в никуда
  const [ow, oh] = outSize([w, h], opts);
  let vo = v, ao = 'aout';
  if (ow !== w || oh !== h) { graph.push(`[${v}]scale=${ow}:${oh}:flags=lanczos,setsar=1[vo]`); vo = 'vo'; }
  if (opts.format === 'gif') {
    graph.push(`[${vo}]split[gp1][gp2]`, '[gp1]palettegen=stats_mode=diff[gpal]', '[gp2][gpal]paletteuse=dither=bayer:bayer_scale=4[vg]', '[aout]anullsink');
    vo = 'vg'; ao = null;
  }
  if (isAudioOnly(opts)) { graph.push(`[${vo}]nullsink`); vo = null; }
  const out = outputArgs(opts, vo, ao);
  // crf числом (законы и старые вызовы) - вместо качества
  if (crf != null && out.includes('-crf')) out[out.indexOf('-crf') + 1] = String(crf);
  args.push('-filter_complex', graph.join(';'), ...out, '-t', r3(total), output);
  return { args, duration: total, width: ow, height: oh, frame: [w, h], format: opts.format, inputs: n };
}
