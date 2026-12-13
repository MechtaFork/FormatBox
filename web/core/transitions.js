// Видеоредактор, этап 7: переходы между клипами. Экспорт - ffmpeg xfade (transition=имя), просмотр считает каждую
// точку по тем же формулам, что xfade (vf_xfade.c): progress идёт от 1 (только первый клип) к 0 (только второй).
// pixel() даёт для точки (x, y) кадра W x H: вес первого клипа и откуда брать точку у каждого из двух;
// остаток веса - фон (чёрный или белый).

export const TRANSITIONS = ['fade', 'fadeblack', 'fadewhite', 'dissolve', 'wipeleft', 'wiperight', 'wipeup', 'wipedown',
  'slideleft', 'slideright', 'slideup', 'slidedown', 'smoothleft', 'smoothright', 'smoothup', 'smoothdown',
  'circleopen', 'circleclose', 'circlecrop', 'rectcrop', 'radial', 'vertopen', 'horzopen', 'diagtl'];
// старые имена проектов до 12.12
export const LEGACY = { slide: 'slideleft' };
export const normalize = (t) => (TRANSITIONS.includes(t) ? t : LEGACY[t] || null);

const clampf = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (e0, e1, x) => { const t = clampf((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const fract = (a) => a - Math.floor(a);
// как в xfade (float): шум растворения
const f32 = Math.fround;
const frand = (x, y) => fract(f32(Math.sin(f32(f32(x * f32(12.9898)) + f32(y * f32(78.233)))) * f32(43758.545)));

// { a: вес первого, b: вес второго, ax, ay, bx, by, bgw: вес фона, bg: 0 | 255 }
export function pixel(type, x, y, W, H, progress) {
  const P = progress;
  const A = (wa) => ({ a: wa, b: 1 - wa, ax: x, ay: y, bx: x, by: y, bgw: 0, bg: 0 });
  switch (type) {
    case 'fade': return A(P);
    case 'wipeleft': return A(x > W * P ? 0 : 1);
    case 'wiperight': return A(x > W * (1 - P) ? 1 : 0);
    case 'wipeup': return A(y > H * P ? 0 : 1);
    case 'wipedown': return A(y > H * (1 - P) ? 1 : 0);
    case 'slideleft': case 'slideright': {
      const z = Math.trunc((type === 'slideleft' ? -P : P) * W);
      const zx = z + x;
      const zz = ((zx % W) + W) % W;              // ровно -W (самый первый кадр) - тоже в кадре
      const inB = zx >= 0 && zx < W;
      return { a: inB ? 0 : 1, b: inB ? 1 : 0, ax: zz, ay: y, bx: zz, by: y, bgw: 0, bg: 0 };
    }
    case 'slideup': case 'slidedown': {
      const z = Math.trunc((type === 'slideup' ? -P : P) * H);
      const zy = z + y;
      const zz = ((zy % H) + H) % H;
      const inB = zy >= 0 && zy < H;
      return { a: inB ? 0 : 1, b: inB ? 1 : 0, ax: x, ay: zz, bx: x, by: zz, bgw: 0, bg: 0 };
    }
    // mix(xf1, xf0, s): у первого клипа вес 1 - s
    case 'smoothleft': return A(1 - smoothstep(0, 1, 1 + x / W - P * 2));
    case 'smoothright': return A(1 - smoothstep(0, 1, 1 + (W - 1 - x) / W - P * 2));
    case 'smoothup': return A(1 - smoothstep(0, 1, 1 + y / H - P * 2));
    case 'smoothdown': return A(1 - smoothstep(0, 1, 1 + (H - 1 - y) / H - P * 2));
    case 'circleopen': case 'circleclose': {
      const z = Math.hypot(W / 2, H / 2);
      const p = (P - 0.5) * 3;
      const d = Math.hypot(x - W / 2, y - H / 2) / z;
      return type === 'circleopen' ? A(smoothstep(0, 1, d + p)) : A(1 - smoothstep(0, 1, d - p));
    }
    case 'circlecrop': {
      const z = Math.pow(2 * Math.abs(P - 0.5), 3) * Math.hypot(W / 2, H / 2);
      const dist = Math.hypot(x - W / 2, y - H / 2);
      if (z < dist) return { a: 0, b: 0, ax: x, ay: y, bx: x, by: y, bgw: 1, bg: 0 };
      return A(P < 0.5 ? 0 : 1);
    }
    case 'rectcrop': {
      const zh = Math.abs(P - 0.5) * H, zw = Math.abs(P - 0.5) * W;
      const inside = Math.abs(x - W / 2) < zw && Math.abs(y - H / 2) < zh;
      if (!inside) return { a: 0, b: 0, ax: x, ay: y, bx: x, by: y, bgw: 1, bg: 0 };
      return A(P < 0.5 ? 0 : 1);
    }
    case 'radial': return A(1 - smoothstep(0, 1, Math.atan2(x - W / 2, y - H / 2) - (P - 0.5) * (Math.PI * 2.5)));
    case 'vertopen': return A(1 - smoothstep(0, 1, 2 - Math.abs((x - W / 2) / (W / 2)) - P * 2));
    case 'horzopen': return A(1 - smoothstep(0, 1, 2 - Math.abs((y - H / 2) / (H / 2)) - P * 2));
    case 'diagtl': return A(1 - smoothstep(0, 1, 1 + (x / W) * (y / H) - P * 2));
    case 'dissolve': return A(frand(x, y) * 2 + P * 2 - 1.5 >= 0.5 ? 1 : 0);
    case 'fadeblack': case 'fadewhite': {
      const phase = 0.2;
      const bg = type === 'fadeblack' ? 0 : 255;
      // mix(mix(a, bg, s1), mix(bg, b, s2), P): a*s1*P + bg*(1-s1)*P + bg*s2*(1-P) + b*(1-s2)*(1-P)
      const s1 = smoothstep(1 - phase, 1, P), s2 = smoothstep(phase, 1, P);
      return { a: s1 * P, b: (1 - s2) * (1 - P), ax: x, ay: y, bx: x, by: y, bgw: (1 - s1) * P + s2 * (1 - P), bg };
    }
    default: return A(P);
  }
}

// Кадр перехода по точкам (RGBA): da - первый клип, db - второй, out - итог; progress 1 -> 0
export function composite(type, da, db, out, W, H, progress) {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const q = pixel(type, x, y, W, H, progress);
      const o = (y * W + x) * 4, ia = (q.ay * W + q.ax) * 4, ib = (q.by * W + q.bx) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = q.a * da[ia + c] + q.b * db[ib + c] + q.bgw * q.bg;
      out[o + 3] = 255;
    }
  }
}
