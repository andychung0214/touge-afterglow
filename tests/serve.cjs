const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve('dist/afterglow/browser');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
};
http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const f = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!f.startsWith(root + path.sep) || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  })
  .listen(4312, '127.0.0.1');
