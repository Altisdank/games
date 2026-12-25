// Tiny zero-dependency static server: `npm start` -> http://localhost:8080
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.webp': 'image/webp' };
// port 0: any free one (server.address().port).
export function serve(port = 8080) {
  const server = http.createServer((req, res) => {
    let p; try { p = path.normalize(decodeURIComponent(req.url.split('?')[0])); } catch { res.writeHead(400).end(); return; }   // a broken address
    if (p.endsWith(path.sep) || p === '/') p = path.join(p, 'index.html');
    const file = path.join(root, p);
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data);
    });
  });
  return new Promise((r) => server.listen(port, () => r(server)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const port = +process.env.PORT || 8080; await serve(port); console.log(`AETHERIS running at http://localhost:${port}`); }
