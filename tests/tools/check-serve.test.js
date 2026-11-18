// Закон сервера сборки к проверке: на своём порту отвечает именно этот проект; чужой сервер на порту
// (18.11: ярлык TokenCalc открыл VoxelBreak) не перехватывает страницу - берётся свободный порт.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, whoIs, startServer } from '../../tools/check-serve.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-serve-'));
fs.writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>x</title>');
const freePort = () => new Promise((r) => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const get = (port, p = '/') => new Promise((r, j) => http.get({ host: '127.0.0.1', port, path: p }, (res) => { let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => r({ status: res.statusCode, body: b, headers: res.headers })); }).on('error', j));

test('закон: свободный порт - сервер встаёт на свой порт и называет себя', async () => {
  const port = await freePort();
  assert.equal(await whoIs(port), null);
  const a = await launch('FormatBox', port, root);
  try {
    assert.equal(a.port, port);
    assert.equal(a.reused, false);
    assert.equal(await whoIs(port), 'FormatBox');
    const page = await get(port);
    assert.equal(page.status, 200);
    assert.equal(page.headers['cross-origin-opener-policy'], 'same-origin');
    assert.equal((await get(port, '/../../etc')).status === 200, false);
  } finally { a.server.close(); }
});

test('закон: на порту уже этот проект - второй запуск не поднимает сервер, а открывает тот же', async () => {
  const port = await freePort();
  const a = await launch('TokenCalc', port, root);
  try {
    const b = await launch('TokenCalc', port, root);
    assert.equal(b.reused, true);
    assert.equal(b.port, port);
    assert.equal(b.server, null);
  } finally { a.server.close(); }
});

test('закон: на порту ЧУЖОЙ проект или чужая программа - берётся другой свободный порт, и там этот проект', async () => {
  for (const other of ['VoxelBreak', null]) {
    const port = await freePort();
    // чужой: другой проект со своим /__id или посторонний сервер без него
    const foreign = other ? await startServer(port, other, root) : await new Promise((r) => { const s = http.createServer((q, s2) => { s2.writeHead(404); s2.end(); }); s.listen(port, '127.0.0.1', () => r(s)); });
    try {
      const b = await launch('TokenCalc', port, root);
      try {
        assert.notEqual(b.port, port);
        assert.equal(b.reused, false);
        assert.equal(await whoIs(b.port), 'TokenCalc');
        assert.equal(await whoIs(port), other ?? '', 'чужой сервер не тронут');
      } finally { b.server.close(); }
    } finally { foreign.close(); }
  }
});
