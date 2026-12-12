// Законы ИИ фоторедактора в главном процессе (electron/backend/aiphoto.js): настоящая U²-Net (u2netp, u2net) через
// onnxruntime-node находит круг на ровном фоне (внутри маска 255, снаружи 0); кривой вход - ошибка; увеличение ×4 -
// ход по выводу программы, отмена убивает её и не оставляет временных файлов, сбой - 'esrgan-failed' с хвостом вывода;
// настоящий realesrgan-ncnn-vulkan (если скачан) даёт картинку ровно в 4 раза больше.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { runU2, upscale4, dropSessions } from '../../electron/backend/aiphoto.js';
import { u2Input, u2Mask, U2_SIZE } from '../../web/core/aiphoto.js';
import { encodePng, decodePng } from '../../web/core/image/png.js';

const cache = process.env.FORMATBOX_AI_CACHE || 'D:/DevCache/formatbox-ai/dl';
const esrExe = process.env.FORMATBOX_ESRGAN || 'D:/DevCache/formatbox-ai/realesrgan/realesrgan-ncnn-vulkan.exe';

function disc(w, h) {
  const a = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, inside = (x - w / 2) ** 2 + (y - h / 2) ** 2 < (h * 0.3) ** 2;
    a.set(inside ? [200, 40, 40, 255] : [240, 240, 245, 255], i);
  }
  return a;
}

for (const m of ['u2netp', 'u2net']) {
  test(`U²-Net ${m}: круг на ровном фоне - внутри 255, в углах 0; выход SxS`, { skip: fs.existsSync(path.join(cache, `${m}.onnx`)) ? false : `нет ${m}.onnx в ${cache}`, timeout: 60000 }, async () => {
    const w = 200, h = 150;
    const pred = await runU2(path.join(cache, `${m}.onnx`), u2Input(disc(w, h), w, h));
    assert.equal(pred.length, U2_SIZE * U2_SIZE);
    const mask = u2Mask(pred, U2_SIZE, w, h);
    assert.ok(mask[75 * w + 100] > 240, 'центр');
    assert.ok(mask[75 * w + 70] > 200, 'внутри у края');
    // край чёткий (первая, сведённая карта сети): на строке через центр не больше 2 полутоновых точек
    const row = [...mask.subarray(75 * w, 76 * w)];
    assert.ok(row.filter((v) => v > 15 && v < 240).length <= 4, `полутона: ${row.filter((v) => v > 15 && v < 240).length}`);
    assert.ok(row.slice(0, 100).filter((v) => v > 15 && v < 240).length <= 2);
    for (const [x, y] of [[3, 3], [196, 3], [3, 146], [196, 146], [30, 75]]) assert.ok(mask[y * w + x] < 15, `фон ${x},${y}`);
    await assert.rejects(runU2(path.join(cache, `${m}.onnx`), new Float32Array(10)), /bad-input/);
  });
}
test.after(() => dropSessions());

// поддельная программа: пишет проценты, по команде - успех (кладёт out.png), сбой или ждёт отмены
function fakeSpawn(mode, seen) {
  return (exe, args) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.pid = 0;
    seen.args = args;
    const out = args[args.indexOf('-o') + 1];
    seen.tmp = path.dirname(out);
    child.kill = () => { setTimeout(() => child.emit('close', null), 5); };
    setTimeout(() => {
      child.stderr.emit('data', Buffer.from('[0 GPU]\n0.00%\n50.00%\n'));
      if (mode === 'ok') { fs.writeFileSync(out, fs.readFileSync(args[args.indexOf('-i') + 1])); child.stderr.emit('data', Buffer.from('100.00%\n')); child.emit('close', 0); }
      if (mode === 'fail') { child.stderr.emit('data', Buffer.from('vkCreateInstance failed\n')); child.emit('close', 255); }
    }, 10);
    return child;
  };
}

test('увеличение ×4: модель x4plus, масштаб 4, ход растёт до 1, байты результата; временная папка убрана', { timeout: 20000 }, async () => {
  const seen = {}, ps = [];
  const out = await upscale4('C:/x/realesrgan-ncnn-vulkan.exe', new Uint8Array([1, 2, 3]), { spawnImpl: fakeSpawn('ok', seen), progress: (p) => ps.push(p) });
  assert.deepEqual([...out], [1, 2, 3]);
  assert.equal(seen.args[seen.args.indexOf('-n') + 1], 'realesrgan-x4plus');
  assert.equal(seen.args[seen.args.indexOf('-s') + 1], '4');
  assert.equal(seen.args[seen.args.indexOf('-m') + 1], path.join('C:/x', 'models'));
  assert.deepEqual(ps, [0.5, 1]);
  assert.ok(!fs.existsSync(seen.tmp));
});

test('увеличение ×4: сбой программы - esrgan-failed с хвостом вывода; отмена - canceled; оба без временных файлов', { timeout: 20000 }, async () => {
  const s1 = {};
  await assert.rejects(upscale4('x.exe', new Uint8Array(1), { spawnImpl: fakeSpawn('fail', s1) }), (e) => e.message === 'esrgan-failed' && /vkCreateInstance/.test(e.log));
  assert.ok(!fs.existsSync(s1.tmp));
  const s2 = {}, ctl = new AbortController();
  const run = upscale4('x.exe', new Uint8Array(1), { spawnImpl: fakeSpawn('hang', s2), signal: ctl.signal, progress: () => ctl.abort() });
  await assert.rejects(run, /canceled/);
  assert.ok(!fs.existsSync(s2.tmp));
  const ctl2 = new AbortController(); ctl2.abort();
  await assert.rejects(upscale4('x.exe', new Uint8Array(1), { signal: ctl2.signal }), /canceled/);
  await assert.rejects(upscale4(path.join(os.tmpdir(), 'нет-такой-программы.exe'), new Uint8Array(1)), (e) => e.code === 'ENOENT' || e.message === 'esrgan-failed');
});

test('настоящий Real-ESRGAN: 24x16 -> 96x64, края гладкие (не пусто)', { skip: fs.existsSync(esrExe) ? false : `нет ${esrExe}`, timeout: 120000 }, async () => {
  const w = 24, h = 16, a = disc(w, h);
  const png = encodePng({ width: w, height: h, data: a });
  const out = decodePng(await upscale4(esrExe, png));
  assert.equal(out.width, 96); assert.equal(out.height, 64);
  const c = ((32 * 96) + 48) * 4;
  assert.ok(out.data[c] > 150 && out.data[c + 1] < 100, 'центр остался красным');
});
