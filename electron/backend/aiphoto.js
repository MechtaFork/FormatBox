// ИИ фоторедактора в главном процессе (ПК): вырез фона - сеть U²-Net через onnxruntime-node (вход и маску считает
// окно, web/core/aiphoto.js - по IPC идут 1,2 МБ, а не всё фото); увеличение ×4 - realesrgan-ncnn-vulkan (видеокарта),
// ход по его выводу, отмена убивает процесс; временная папка убирается всегда.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { U2_SIZE, esrganProgress } from '../../web/core/aiphoto.js';

let ortMod = null;
const sessions = new Map();
async function ort() { ortMod ||= await import('onnxruntime-node'); return ortMod; }

// Выход сети для входа 1x3xSxS: первая карта (d0), Float32Array S*S
export async function runU2(modelFile, input, S = U2_SIZE) {
  if (!(input instanceof Float32Array) || input.length !== 3 * S * S) throw new Error('bad-input');
  const o = await ort();
  let s = sessions.get(modelFile);
  if (!s) { s = await o.InferenceSession.create(modelFile, { executionProviders: ['cpu'], graphOptimizationLevel: 'all' }); sessions.set(modelFile, s); }
  const feeds = { [s.inputNames[0]]: new o.Tensor('float32', input, [1, 3, S, S]) };
  const out = await s.run(feeds);
  const d0 = out[s.outputNames[0]];
  return new Float32Array(d0.data.buffer.slice(d0.data.byteOffset, d0.data.byteOffset + S * S * 4));
}

export function dropSessions() { for (const s of sessions.values()) s.release?.(); sessions.clear(); }

// Увеличить PNG в 4 раза. exe - realesrgan-ncnn-vulkan.exe (рядом папка models). Вернёт байты PNG.
export async function upscale4(exe, png, { signal, progress = () => {}, spawnImpl = spawn } = {}) {
  if (signal?.aborted) throw new Error('canceled');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-esr-'));
  try {
    const inp = path.join(tmp, 'in.png'), out = path.join(tmp, 'out.png');
    fs.writeFileSync(inp, png);
    await new Promise((resolve, reject) => {
      const child = spawnImpl(exe, ['-i', inp, '-o', out, '-n', 'realesrgan-x4plus', '-s', '4', '-m', path.join(path.dirname(exe), 'models'), '-f', 'png'], { cwd: path.dirname(exe), windowsHide: true });
      try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* уже вышел */ }
      let tail = '';
      const kill = () => child.kill('SIGKILL');
      signal?.addEventListener('abort', kill, { once: true });
      const eat = (b) => { const t = b.toString(); tail = (tail + t).slice(-4000); const p = esrganProgress(t); if (p != null) progress(p); };
      child.stderr?.on('data', eat); child.stdout?.on('data', eat);
      child.on('error', (e) => { signal?.removeEventListener('abort', kill); reject(e); });
      child.on('close', (code) => {
        signal?.removeEventListener('abort', kill);
        if (signal?.aborted) reject(new Error('canceled'));
        else if (code === 0 && fs.existsSync(out)) resolve();
        else reject(Object.assign(new Error('esrgan-failed'), { log: tail }));
      });
    });
    return new Uint8Array(fs.readFileSync(out));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
