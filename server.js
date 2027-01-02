'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const qrcode = require('qrcode-generator');
const { Room } = require('./game');
const { mountPana } = require('./pana/server.cjs');
const party = require('./party');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg', '.json': 'application/json; charset=utf-8' };
const files = new Map();
(function load(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) load(full);
    else files.set('/' + path.relative(PUB, full).split(path.sep).join('/'), { body: fs.readFileSync(full), type: MIME[path.extname(f.name)] || 'application/octet-stream' });
  }
})(PUB);
// Шағын ойындардың беттері мен басты беттегі карталары public/party/meta.js тізімінен жасалады
for (const [p, html] of party.pages(files.get('/party/page.html').body.toString())) files.set(p, { body: html, type: MIME['.html'] });
files.delete('/party/page.html');
files.get('/games.html').body = party.tiles(files.get('/games.html').body.toString());

const rooms = new Map();
const streams = new Map(); // token -> Set<res>

function broadcast(room) {
  for (const p of room.players) {
    const set = streams.get(p.token);
    if (!set) continue;
    const data = `data: ${JSON.stringify(room.view(p))}\n\n`;
    for (const res of set) res.write(data);
  }
  // Бөлмеден шығарылғандар
  for (const [token, set] of streams) {
    if (set.room === room && !room.byToken(token)) {
      for (const res of set) { res.write('event: gone\ndata: {}\n\n'); res.end(); }
      streams.delete(token);
    }
  }
}
function newRoom() {
  if (rooms.size >= 1000) throw Object.assign(new Error('Сервер бос емес, кейінірек көріңіз'), { user: true });
  let code;
  do code = String(crypto.randomInt(1000, 10000)); while (rooms.has(code));
  const room = new Room(code, broadcast);
  rooms.set(code, room);
  return room;
}
setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    r.sweep(now);
    const online = r.players.some((p) => p.online);
    if ((!online && now - r.touched > 15 * 60e3) || now - r.touched > 6 * 3600e3) { r.destroy(); rooms.delete(code); }
  }
}, 5000).unref();
setInterval(() => { for (const set of streams.values()) for (const res of set) res.write(': hb\n\n'); }, 15000).unref();

const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
function readBody(req) {
  return new Promise((ok, no) => {
    let s = '';
    req.on('data', (d) => { s += d; if (s.length > 4096) { no(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { const o = JSON.parse(s || '{}'); ok(o && typeof o === 'object' ? o : {}); } catch (e) { no(e); } });
    req.on('error', no);
  });
}

const server = http.createServer(async (req, res) => {
  if (/^\/pana(?:[/?]|$)/.test(req.url)) return pana.handler(req, res);
  const url = new URL(req.url, 'http://x');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:");
  try {
    if (url.pathname === '/healthz') return json(res, 200, { ok: true, playing: [...rooms.values()].filter((r) => !['lobby', 'final'].includes(r.phase) && r.players.some((p) => p.online)).length + party.playing() });
    if (url.pathname.startsWith('/party/api/')) return await party.handler(req, res, url);

    if (url.pathname === '/api/events') {
      const room = rooms.get(url.searchParams.get('room'));
      const p = room && room.byToken(url.searchParams.get('token'));
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
      if (!p) return res.end('event: gone\ndata: {}\n\n');
      let set = streams.get(p.token);
      if (!set) { set = new Set(); set.room = room; streams.set(p.token, set); }
      set.add(res);
      if (p.online) res.write(`data: ${JSON.stringify(room.view(p))}\n\n`); else room.setOnline(p, true);
      req.on('close', () => {
        set.delete(res);
        if (!set.size) { if (streams.get(p.token) === set) streams.delete(p.token); if (room.byToken(p.token)) room.setOnline(p, false); }
      });
      return;
    }

    if (url.pathname === '/api/qr') {
      const room = url.searchParams.get('room') || '';
      if (!/^\d{4}$/.test(room)) return json(res, 400, { error: 'Код қате' });
      const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0];
      const qr = qrcode(0, 'M');
      qr.addData(`${proto}://${req.headers.host}/?room=${room}`);
      qr.make();
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      return res.end(qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true }));
    }

    if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
      const m = await readBody(req);
      if (url.pathname === '/api/create') {
        const room = newRoom();
        try { const p = room.join(m.name); return json(res, 200, { room: room.code, token: p.token }); } catch (e) { rooms.delete(room.code); throw e; }
      }
      const room = rooms.get(String(m.room || ''));
      if (!room) return json(res, 404, { error: 'Мұндай бөлме жоқ. Кодты тексер' });
      if (url.pathname === '/api/join') { const p = room.join(m.name); return json(res, 200, { room: room.code, token: p.token }); }
      if (url.pathname === '/api/act') {
        const p = room.byToken(m.token);
        if (!p) return json(res, 403, { error: 'Сен бұл бөлмеде емессің' });
        room.act(p, m);
        return json(res, 200, { ok: true });
      }
    }

    // Сайттан алынған ойындардың ескі сілтемелері басты бетке апарады
    if (url.pathname === '/keme-izdeu' || url.pathname === '/torttik') { res.writeHead(302, { Location: '/' }); return res.end(); }
    // Басты бетте ойын таңдалады. Бұрын жіберілген /?room=1234 сілтемелері мен QR-кодтар бірден «Бункерді» ашады.
    const page = url.pathname === '/bunker' || (url.pathname === '/' && url.searchParams.has('room')) ? '/index.html' : url.pathname === '/' ? '/games.html' : url.pathname;
    const f = files.get(page);
    if (f && (req.method === 'GET' || req.method === 'HEAD')) {
      res.writeHead(200, { 'Content-Type': f.type, 'Cache-Control': f.type === 'font/woff2' || f.type === 'image/jpeg' ? 'public, max-age=31536000' : 'no-cache' });
      return res.end(req.method === 'HEAD' ? undefined : f.body);
    }
    json(res, 404, { error: 'Табылмады' });
  } catch (e) {
    if (!e.user) console.error(e.message);
    if (!res.headersSent) json(res, 400, { error: e.user ? e.message : 'Қате сұрау' }); else res.end();
  }
});
const pana = mountPana(server, { base: '/pana', clientDir: path.join(__dirname, 'pana', 'client') });
server.listen(PORT, process.env.HOST || '0.0.0.0', () => console.log(`Бункер: http://localhost:${PORT}`));
