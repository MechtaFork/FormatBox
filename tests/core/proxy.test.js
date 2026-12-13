// Законы этапа 11б (прокси тяжёлого видео): копия 540p той же длины, пропорция та же; тот же файл - та же копия
// (второй раз не пересчитывается), изменённый файл - новая копия; недоделанная копия не остаётся под готовым именем
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeProxy, proxyName, PROXY_HEIGHT } from '../../electron/backend/proxy.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';

const ff = await findFfmpeg();
test('прокси: 2560x1440 -> 960x540 той же длины; повтор - из кэша; изменённый файл - другое имя; остановка - без готового файла', { skip: ff ? false : 'ffmpeg not installed', timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-px-'));
  try {
    const src = path.join(dir, 'big.mp4');
    assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=2560x1440:d=2:r=25', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', src]).status, 0);
    const cache = path.join(dir, 'cache');
    const r1 = await makeProxy(ff.bin, src, cache);
    assert.equal(r1.cached, false);
    const info = spawnSync(ff.bin, ['-hide_banner', '-i', r1.path], { encoding: 'utf8' }).stderr;
    assert.match(info, new RegExp(`960x${PROXY_HEIGHT}`));
    assert.match(info, /Duration: 00:00:0(1\.9|2\.0)/);
    assert.match(info, /Audio: aac/);
    const r2 = await makeProxy(ff.bin, src, cache);
    assert.equal(r2.cached, true);
    assert.equal(r2.path, r1.path);
    const st = fs.statSync(src);
    fs.utimesSync(src, st.atime, new Date(st.mtimeMs + 5000));
    assert.notEqual(proxyName(src, fs.statSync(src)), path.basename(r1.path));
    // остановка, когда ffmpeg уже пишет копию (длинное видео): под готовым именем ничего нет, недоделка убрана
    const long = path.join(dir, 'long.mp4');
    assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=2560x1440:d=20:r=25', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '40', long]).status, 0);
    const name = path.join(cache, proxyName(long, fs.statSync(long)));
    // второй запрос того же файла, пока копия пишется, ждёт готовую (а не берёт недоделку под готовым именем)
    const a1 = makeProxy(ff.bin, long, cache);
    for (let t1 = Date.now(); !fs.existsSync(name) && !fs.existsSync(`${name}.part`) && Date.now() - t1 < 20000;) await new Promise((r) => setTimeout(r, 20));
    await new Promise((r) => setTimeout(r, 150));
    const b1 = await makeProxy(ff.bin, long, cache);
    assert.ok(!fs.existsSync(`${name}.part`), 'второй получил копию, когда она готова');
    assert.match(spawnSync(ff.bin, ['-hide_banner', '-i', b1.path], { encoding: 'utf8' }).stderr, /Duration: 00:00:(19\.9|20\.0)/);
    assert.equal((await a1).cached, false);
    fs.rmSync(name);
    const ctl = new AbortController();
    const p3 = makeProxy(ff.bin, long, cache, { signal: ctl.signal });
    const t0 = Date.now();
    while (!fs.existsSync(name) && !fs.existsSync(`${name}.part`) && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 20));
    await new Promise((r) => setTimeout(r, 150));
    ctl.abort();
    await assert.rejects(p3, /canceled/);
    assert.ok(!fs.existsSync(name), 'остановленная копия не выдаёт себя за готовую');
    assert.ok(!fs.existsSync(`${name}.part`), 'недоделанная копия убрана');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
