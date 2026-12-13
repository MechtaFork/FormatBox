// Законы скачивания ИИ-моделей (electron/backend/aimodels.js) на локальном сервере: готовая модель - путь без сети;
// ход растёт до 1; битый файл (не та SHA-256), недокачанный (обрыв), лишние байты - ошибка, ни готового файла, ни
// .part, ни метки; без сети - 'offline'; отмена посреди - 'canceled' и ничего не остаётся; файл не того размера или
// без метки проверки - «broken» и качается заново; архив распаковывается только нужными файлами, без нужного -
// 'bad-archive'. Записанные в коде модели - официальные адреса https, SHA-256 и размер; скачанные в кэш - совпадают.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { zipSync } from '../../web/vendor/fflate.js';
import { MODELS, ensureModel, modelState, modelPath, modelsInfo, sha256File } from '../../electron/backend/aimodels.js';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fb-aim-'));

// сервер: /<имя> -> байты; режимы: cut (обрыв после половины), slow (по кусочку раз в 30 мс)
function serve(files) {
  const hits = { n: 0 };
  const srv = http.createServer((req, res) => {
    hits.n++;
    const name = decodeURIComponent(req.url.slice(1));
    const f = files[name];
    if (!f) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Length': f.len ?? f.data.length });
    if (f.mode === 'cut') { res.write(f.data.subarray(0, f.data.length >> 1)); setTimeout(() => res.destroy(), 20); return; }
    if (f.mode === 'slow') {
      let i = 0;
      const tick = () => { if (res.destroyed) return; if (i >= f.data.length) { res.end(); return; } res.write(f.data.subarray(i, i + 1024)); i += 1024; setTimeout(tick, 30); };
      tick(); return;
    }
    res.end(f.data);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, hits, url: (n) => `http://127.0.0.1:${srv.address().port}/${n}` })));
}
const bytes = (n, seed = 1) => { const b = Buffer.alloc(n); let s = seed; for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) >>> 0; b[i] = s >>> 24; } return b; };
const leftovers = (dir) => fs.readdirSync(dir);

test('записанные модели: официальные https-адреса выпусков, SHA-256 64 знака, размер; архив Real-ESRGAN - с программой и x4plus', () => {
  assert.deepEqual(Object.keys(MODELS).sort(), ['esrgan', 'u2net', 'u2netp']);
  for (const m of Object.values(MODELS)) {
    assert.match(m.url, /^https:\/\/github\.com\/(danielgatis\/rembg|xinntao\/Real-ESRGAN)\/releases\/download\//);
    assert.match(m.sha256, /^[0-9a-f]{64}$/);
    assert.ok(m.size > 1e6);
    assert.ok(m.url.endsWith(m.file));
  }
  assert.ok(MODELS.esrgan.unzip.files.includes(MODELS.esrgan.unzip.main));
  assert.ok(MODELS.esrgan.unzip.files.some((f) => /realesrgan-x4plus\.bin$/.test(f)));
  assert.equal(modelPath('X', 'u2netp'), path.join('X', 'u2netp.onnx'));
  assert.equal(modelPath('X', 'esrgan'), path.join('X', 'realesrgan', 'realesrgan-ncnn-vulkan.exe'));
  assert.throws(() => modelPath('X', 'nope'), /unknown-model/);
  assert.throws(() => modelState('X', 'nope'), /unknown-model/);
});

const cache = process.env.FORMATBOX_AI_CACHE || 'D:/DevCache/formatbox-ai/dl';
test('скачанные в кэш официальные файлы совпадают с записанными SHA-256 и размером', { skip: fs.existsSync(path.join(cache, 'u2netp.onnx')) ? false : `нет кэша ${cache}` }, async () => {
  for (const m of Object.values(MODELS)) {
    const f = path.join(cache, m.file);
    if (!fs.existsSync(f)) continue;
    assert.equal(fs.statSync(f).size, m.size, m.file);
    assert.equal(await sha256File(f), m.sha256, m.file);
  }
});

test('скачивание: ход растёт до 1, готово - метка и путь; второй раз - без сети', async () => {
  const data = bytes(300000);
  const s = await serve({ 'm.onnx': { data } });
  const dir = tmp();
  try {
    const cat = { m: { file: 'm.onnx', url: s.url('m.onnx'), size: data.length, sha256: sha(data) } };
    assert.equal(modelState(dir, 'm', cat), 'missing');
    const ps = [];
    const p = await ensureModel(dir, 'm', { catalog: cat, progress: (v) => ps.push(v) });
    assert.equal(p, path.join(dir, 'm.onnx'));
    assert.ok(ps.length >= 2);
    for (let i = 1; i < ps.length; i++) assert.ok(ps[i] >= ps[i - 1]);
    assert.equal(ps.at(-1), 1);
    assert.ok(ps.every((v) => v >= 0 && v <= 1));
    assert.equal(modelState(dir, 'm', cat), 'ready');
    assert.deepEqual(leftovers(dir).sort(), ['m.onnx', 'm.onnx.ok']);
    assert.deepEqual(fs.readFileSync(p), data);
    const before = s.hits.n;
    assert.equal(await ensureModel(dir, 'm', { catalog: cat, fetchImpl: () => { throw new Error('сеть не нужна'); } }), p);
    assert.equal(s.hits.n, before);
    assert.deepEqual(modelsInfo(dir, cat), { m: { state: 'ready', size: data.length, license: undefined } });
  } finally { s.srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('битый файл (не та SHA-256): ошибка bad-hash, ни файла, ни .part, ни метки; потом настоящий - качается', async () => {
  const data = bytes(50000, 3), bad = Buffer.from(data); bad[1234] ^= 0xff;
  const s = await serve({ 'bad.onnx': { data: bad }, 'good.onnx': { data } });
  const dir = tmp();
  try {
    const cat = { m: { file: 'm.onnx', url: s.url('bad.onnx'), size: data.length, sha256: sha(data) } };
    await assert.rejects(ensureModel(dir, 'm', { catalog: cat }), (e) => e.code === 'bad-hash');
    assert.deepEqual(leftovers(dir), []);
    assert.equal(modelState(dir, 'm', cat), 'missing');
    cat.m.url = s.url('good.onnx');
    await ensureModel(dir, 'm', { catalog: cat });
    assert.equal(modelState(dir, 'm', cat), 'ready');
  } finally { s.srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('недокачанный (обрыв связи) и лишние байты: ошибка, ничего не остаётся', async () => {
  const data = bytes(80000, 5);
  const s = await serve({ 'cut.onnx': { data, mode: 'cut' }, 'big.onnx': { data: Buffer.concat([data, Buffer.alloc(10)]) }, 'short.onnx': { data: data.subarray(0, 1000) } });
  const dir = tmp();
  try {
    const cat = (n) => ({ m: { file: 'm.onnx', url: s.url(n), size: data.length, sha256: sha(data) } });
    await assert.rejects(ensureModel(dir, 'm', { catalog: cat('cut.onnx') }), (e) => ['offline', 'bad-size'].includes(e.code));
    assert.deepEqual(leftovers(dir), []);
    await assert.rejects(ensureModel(dir, 'm', { catalog: cat('big.onnx') }), (e) => e.code === 'bad-size');
    assert.deepEqual(leftovers(dir), []);
    await assert.rejects(ensureModel(dir, 'm', { catalog: cat('short.onnx') }), (e) => e.code === 'bad-size');
    assert.deepEqual(leftovers(dir), []);
    await assert.rejects(ensureModel(dir, 'm', { catalog: cat('none.onnx') }), (e) => e.code === 'http');
  } finally { s.srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('бесконечный поток (сервер шлёт больше, чем весит модель): обрывается сразу на лишнем байте, а не качает всё', { timeout: 30000 }, async () => {
  const chunk = bytes(65536, 8);
  let closed = false;
  const srv = http.createServer((req, res) => {
    res.on('close', () => { closed = true; });
    res.writeHead(200);
    const t0 = Date.now();
    const tick = () => { if (res.destroyed) return; if (Date.now() - t0 > 8000) { res.end(); return; } res.write(chunk); setTimeout(tick, 2); };
    tick();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const dir = tmp();
  try {
    const cat = { m: { file: 'm.onnx', url: `http://127.0.0.1:${srv.address().port}/m`, size: 200000, sha256: 'a'.repeat(64) } };
    const t0 = Date.now();
    await assert.rejects(ensureModel(dir, 'm', { catalog: cat }), (e) => e.code === 'bad-size');
    assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0} мс`);
    assert.deepEqual(leftovers(dir), []);
    for (let i = 0; i < 40 && !closed; i++) await new Promise((r) => setTimeout(r, 50));
    assert.ok(closed, 'соединение не закрыто - сервер шлёт дальше');
  } finally { srv.closeAllConnections?.(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('без сети: код offline, папка пуста', async () => {
  const s = await serve({});
  const port = s.srv.address().port; s.srv.close();
  const dir = tmp();
  try {
    const cat = { m: { file: 'm.onnx', url: `http://127.0.0.1:${port}/m.onnx`, size: 10, sha256: 'x'.repeat(64) } };
    await assert.rejects(ensureModel(dir, 'm', { catalog: cat }), (e) => e.code === 'offline');
    assert.deepEqual(leftovers(dir), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('отмена посреди скачивания: код canceled, ни файла, ни .part', async () => {
  const data = bytes(60000, 9);
  const s = await serve({ 'slow.onnx': { data, mode: 'slow' } });
  const dir = tmp();
  try {
    const cat = { m: { file: 'm.onnx', url: s.url('slow.onnx'), size: data.length, sha256: sha(data) } };
    const ctl = new AbortController();
    let seen = 0;
    await assert.rejects(ensureModel(dir, 'm', { catalog: cat, signal: ctl.signal, progress: (v) => { seen = v; if (v > 0.2) ctl.abort(); } }), (e) => e.code === 'canceled');
    assert.ok(seen > 0.2 && seen < 1);
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(leftovers(dir), []);
    const ctl2 = new AbortController(); ctl2.abort();
    await assert.rejects(ensureModel(dir, 'm', { catalog: cat, signal: ctl2.signal }), (e) => e.code === 'canceled');
  } finally { s.srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('файл не того размера, без метки проверки, остаток .part - «broken», ensureModel качает заново', async () => {
  const data = bytes(20000, 4);
  const s = await serve({ 'm.onnx': { data } });
  const dir = tmp();
  try {
    const cat = { m: { file: 'm.onnx', url: s.url('m.onnx'), size: data.length, sha256: sha(data) } };
    fs.writeFileSync(path.join(dir, 'm.onnx.part'), 'x');
    assert.equal(modelState(dir, 'm', cat), 'broken');
    fs.writeFileSync(path.join(dir, 'm.onnx'), data.subarray(0, 100));
    assert.equal(modelState(dir, 'm', cat), 'broken');
    fs.writeFileSync(path.join(dir, 'm.onnx'), data);                   // нужный размер, но не проверен
    assert.equal(modelState(dir, 'm', cat), 'broken');
    fs.writeFileSync(path.join(dir, 'm.onnx.ok'), 'f'.repeat(64));      // метка чужой суммы
    assert.equal(modelState(dir, 'm', cat), 'broken');
    const n = s.hits.n;
    await ensureModel(dir, 'm', { catalog: cat });
    assert.equal(s.hits.n, n + 1);
    assert.equal(modelState(dir, 'm', cat), 'ready');
    assert.deepEqual(leftovers(dir).sort(), ['m.onnx', 'm.onnx.ok']);
    fs.truncateSync(path.join(dir, 'm.onnx'), 100);                    // проверенный файл потом обрезан - метка его не спасает
    assert.equal(modelState(dir, 'm', cat), 'broken');
  } finally { s.srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('архив: распаковываются только нужные файлы, главный путь - программа; нет нужного - bad-archive; пропал распакованный - broken', async () => {
  const good = Buffer.from(zipSync({ 'tool.exe': new Uint8Array([1, 2, 3]), 'models/a.bin': new Uint8Array([4]), 'demo.mp4': new Uint8Array(5000) }));
  const bad = Buffer.from(zipSync({ 'tool.exe': new Uint8Array([1]) }));
  const s = await serve({ 'g.zip': { data: good }, 'b.zip': { data: bad } });
  const dir = tmp();
  try {
    const unzip = { dir: 'tool', files: ['tool.exe', 'models/a.bin'], main: 'tool.exe' };
    const cat = { z: { file: 'z.zip', url: s.url('g.zip'), size: good.length, sha256: sha(good), unzip } };
    const p = await ensureModel(dir, 'z', { catalog: cat });
    assert.equal(p, path.join(dir, 'tool', 'tool.exe'));
    assert.deepEqual([...fs.readFileSync(p)], [1, 2, 3]);
    assert.ok(fs.existsSync(path.join(dir, 'tool', 'models', 'a.bin')));
    assert.ok(!fs.existsSync(path.join(dir, 'tool', 'demo.mp4')));
    assert.equal(modelState(dir, 'z', cat), 'ready');
    fs.rmSync(path.join(dir, 'tool', 'models', 'a.bin'));
    assert.equal(modelState(dir, 'z', cat), 'broken');
    const dir2 = tmp();
    try {
      const cat2 = { z: { file: 'z.zip', url: s.url('b.zip'), size: bad.length, sha256: sha(bad), unzip } };
      await assert.rejects(ensureModel(dir2, 'z', { catalog: cat2 }), (e) => e.code === 'bad-archive');
      assert.equal(modelState(dir2, 'z', cat2), 'broken');
    } finally { fs.rmSync(dir2, { recursive: true, force: true }); }
  } finally { s.srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
