const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm','.wav':'audio/wav','.woff2':'font/woff2','.bin':'application/octet-stream'};
const server = http.createServer((req,res)=>{
  let url;
  try { url = decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch { res.writeHead(400).end(); return; }
  if (url === '/rooms') { res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end('{"online":true}'); return; } // tells the page that friends can join here
  if (url === '/') url = '/index.html';
  if (!(url === '/index.html' || url.startsWith('/src/') || url.startsWith('/vendor/'))) { res.writeHead(404).end(); return; }
  const file = path.resolve(root,'.'+url);
  if (!file.startsWith(root+path.sep) || url.split('/').includes('..')) { res.writeHead(403).end(); return; }
  fs.stat(file,(err,stat)=>{
    if(err || !stat.isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':types[path.extname(file)] || 'application/octet-stream','Content-Length':stat.size});
    if(req.method==='HEAD'){res.end();return;}
    fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  });
});

import('./multiplayer.js').then(({ attach }) => {
  attach(server);
  server.listen(Number(process.env.PORT || 10000), '0.0.0.0', () => console.log('Arena ready'));
});
