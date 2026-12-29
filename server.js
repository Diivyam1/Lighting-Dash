/* Lighting Dash — static files and driver accounts for local play. */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '127.0.0.1';
const origin = process.env.LD_ORIGIN || 'http://localhost:' + PORT;
if (!['http://localhost:'+PORT,'http://127.0.0.1:'+PORT].includes(origin) && !origin.startsWith('https://')) throw Error('Use HTTPS outside localhost');
const players = require('./accounts')(origin);

const TYPES = {
  '.mjs': 'text/javascript; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8'
};

const server = http.createServer(function (req, res) {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (e) {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  if (req.headers.host !== new URL(origin).host) {res.writeHead(403);return res.end('Open '+origin);}
  if(urlPath.startsWith('/api/')) return players.handle(req,res,urlPath);
  if (urlPath === '/') urlPath = '/index.html';

  if(!/^\/(index\.html|tests\/(?:acceptance|phases-2-6-7-8)\.(?:html|js)|(?:js|css|assets|vendor|data)\/[a-zA-Z0-9_.\/-]+\.(?:css|m?js|glb|json|png|jpg|svg))$/.test(urlPath) || urlPath.includes('..')){
    res.writeHead(404);return res.end();
  }
  const filePath = path.normalize(path.join(ROOT, urlPath));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, function (err, stat) {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    fs.readFile(filePath, function (readErr, data) {
      if (readErr) {
        res.writeHead(500);
        res.end('Server error');
        return;
      }
      if(urlPath==='/index.html'){
        try{
          const snapshot=JSON.stringify(players.snapshot(req)).replaceAll('<','\\u003c');
          const page=Buffer.from(data.toString().replace('<!--driver-snapshot-->',()=>snapshot));
          res.writeHead(200,{'Content-Type':TYPES['.html'],'Cache-Control':'private, no-store'});
          return res.end(page);
        }catch{res.writeHead(503);return res.end('Profile temporarily unavailable. Retry shortly.');}
      }
      const type = TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': type,
        'Content-Length': data.length,
        'Cache-Control': 'no-cache'
      });
      res.end(data);
    });
  });
});

server.on('close',players.close);
module.exports=server;
if(require.main===module) server.listen(PORT, HOST, function () {
  console.log('Lighting Dash is running at ' + origin);
});
