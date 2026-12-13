// Сервер сборки к проверке (_Проверка/<проект>/serve.mjs): отдаёт папку web рядом с собой с COOP/COEP.
// У каждого проекта свой порт (таблица в ТОЧКЕ sites); перед запуском сервер спрашивает порт «кто ты?»
// (/__id): если там уже этот же проект - просто открывает страницу; если ЧУЖОЙ (18.11: забытый сервер на
// 4180 отдавал VoxelBreak вместо TokenCalc) - берёт свободный порт. Закон: tests/tools/check-serve.test.js.
//   node serve.mjs <Проект> <порт> [--open]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.json': 'application/json', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

export function startServer(port, name, root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'web')) {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel === '/__id') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ app: name })); return; }
    let file = path.normalize(path.join(root, rel));
    if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

// Кто отвечает на порту: имя проекта, '' - отвечает что-то чужое, null - никого
export function whoIs(port, ms = 800) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/__id', timeout: ms }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => { try { resolve(String(JSON.parse(body).app || '')); } catch { resolve(''); } });
    });
    req.on('timeout', () => { req.destroy(); resolve(''); });
    req.on('error', (e) => resolve(e.code === 'ECONNREFUSED' ? null : ''));
  });
}

export async function launch(name, preferred, root) {
  const who = await whoIs(preferred);
  if (who === name) return { port: preferred, reused: true, server: null };
  let server;
  if (who === null) {
    try { server = await startServer(preferred, name, root); } catch { server = null; }
  }
  if (!server) server = await startServer(0, name, root);          // порт занят чужим - свободный
  return { port: server.address().port, reused: false, server };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [name = 'app', portArg = '0', flag] = process.argv.slice(2);
  const res = await launch(name, +portArg || 0);
  const url = `http://127.0.0.1:${res.port}/`;
  console.log(`${name}: ${url}${res.reused ? ' (уже запущен - открываю)' : ''}`);
  if (flag === '--open') spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  if (res.reused) process.exit(0);
}
