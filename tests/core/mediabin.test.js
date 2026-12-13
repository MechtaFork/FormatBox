// Законы «Медиа» видеоредактора (П-705): плитка на каждый файл один раз в порядке импорта, отбор по виду и поиску -
// подмножество, счётчики сходятся, «сколько раз на дорожках» = сколько клипов ссылаются на файл, куда ляжет брошенный.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import * as MB from '../../web/core/mediabin.js';

const N = 400;
const KINDS = ['video', 'image', 'audio'];
function world(r) {
  const n = r.int(0, 12);
  const meta = Array.from({ length: n }, (_, i) => ({ key: `m${i + 1}`, name: `${r.pick(['Клип', 'photo', 'Music', 'ЗВУК'])}-${i}.${r.pick(['mp4', 'png', 'wav'])}`, kind: r.pick(KINDS), dur: r() * 120 }));
  if (n && r() < 0.3) meta.push({ ...meta[r.int(0, n - 1)], name: 'повтор' });   // повтор ключа
  const src = () => (n && r() < 0.85 ? `m${r.int(1, n)}` : r() < 0.5 ? null : 'чужой');
  const p = {
    video: Array.from({ length: r.int(0, 6) }, () => ({ src: src() })),
    overlay: Array.from({ length: r.int(0, 4) }, () => ({ src: src() })),
    audio: Array.from({ length: r.int(0, 4) }, () => ({ src: src() })),
  };
  return { meta, p };
}

test('плитки: каждый ключ один раз, в порядке импорта, uses = число ссылок в проекте', () => {
  const r = rng(51);
  for (let i = 0; i < N; i++) {
    const { meta, p } = world(r), items = MB.binItems(p, meta);
    const keys = items.map((x) => x.key);
    assert.equal(new Set(keys).size, keys.length);
    const order = [...new Set(meta.map((m) => m.key))];
    assert.deepEqual(keys, order);
    for (const it of items) {
      const n = [...p.video, ...p.overlay, ...p.audio].filter((x) => x.src === it.key).length;
      assert.equal(it.uses, n, it.key);
      assert.equal(it.name, meta.find((m) => m.key === it.key).name, 'первая запись ключа');
    }
  }
});

test('отбор по виду и поиску - подмножество всех плиток, у каждой нужный вид и имя содержит строку (без регистра)', () => {
  const r = rng(52);
  for (let i = 0; i < N; i++) {
    const { meta, p } = world(r), all = MB.binItems(p, meta);
    const kind = r.pick([...MB.KINDS, 'чужой']), query = r.pick(['', 'клип', 'PHOTO', 'music', 'звук', '  ', 'xyz']);
    const got = MB.binItems(p, meta, { kind, query });
    const allKeys = all.map((x) => x.key);
    assert.ok(got.every((x) => allKeys.includes(x.key)));
    const want = all.filter((x) => (kind === 'all' || !MB.KINDS.includes(kind) || x.kind === kind) && x.name.toLowerCase().includes(query.trim().toLowerCase()));
    assert.deepEqual(got.map((x) => x.key), want.map((x) => x.key), JSON.stringify({ kind, query }));
  }
});

test('счётчики: all = сумма видов = число плиток; у вида - число плиток этого вида', () => {
  const r = rng(53);
  for (let i = 0; i < N; i++) {
    const { meta, p } = world(r), c = MB.kindCounts(meta);
    assert.equal(c.all, c.video + c.image + c.audio);
    assert.equal(c.all, MB.binItems(p, meta).length);
    for (const k of KINDS) assert.equal(c[k], MB.binItems(p, meta, { kind: k }).length);
  }
  assert.deepEqual(MB.kindCounts(null), { all: 0, video: 0, image: 0, audio: 0 });
  assert.deepEqual(MB.binItems(null, null), []);
});

test('куда ляжет брошенный: звук - на звук в точку; видео и фото на «поверх» - в точку, иначе - в конец главной', () => {
  const r = rng(54);
  for (let i = 0; i < N; i++) {
    const lane = r.pick(['main', 'overlay', 'audio', 'text', null]), kind = r.pick(KINDS);
    const x = (r() - 0.2) * 3000, pps = r() < 0.05 ? r.pick([0, -1, NaN]) : 5 + r() * 400;
    const d = MB.dropTarget(lane, x, pps, kind);
    const at = Math.max(0, x / (pps > 0 ? pps : 1));
    if (kind === 'audio') assert.deepEqual(d, { action: 'audio', start: at });
    else if (lane === 'overlay') assert.deepEqual(d, { action: 'overlay', start: at });
    else assert.deepEqual(d, { action: 'clip', start: null });
    if (d.start !== null) assert.ok(d.start >= 0 && Number.isFinite(d.start));
  }
});

test('длительность на плитке: м:сс или ч:мм:сс, без минусов и NaN', () => {
  assert.equal(MB.fmtDur(7), '0:07');
  assert.equal(MB.fmtDur(65), '1:05');
  assert.equal(MB.fmtDur(3723), '1:02:03');
  assert.equal(MB.fmtDur(59.6), '1:00');
  for (const bad of [NaN, -3, undefined, Infinity]) assert.equal(MB.fmtDur(bad), '0:00');
  const r = rng(55);
  for (let i = 0; i < N; i++) {
    const s = r() * 20000, f = MB.fmtDur(s);
    assert.match(f, /^(\d+:\d{2}:\d{2}|\d+:\d{2})$/);
    const parts = f.split(':').map(Number), back = parts.reduce((a, b) => a * 60 + b, 0);
    assert.equal(back, Math.round(s));
  }
});
