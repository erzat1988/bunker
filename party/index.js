'use strict';
const crypto = require('crypto');
const qrcode = require('qrcode-generator');
const fs = require('fs');
const nodePath = require('path');
const META = require('../public/party/meta');
const daily = require('./daily');
const GAMES = Object.fromEntries(Object.keys(META).filter((s) => !META[s].solo).map((s) => [s, require('./games/' + s)]));
const { err } = require('./util');
const { Globus, dataDir } = require('./globus');
const globus = new Globus(nodePath.join(dataDir(), 'globus.json'));
// Render мен systemd серверді SIGTERM арқылы тоқтатады: соңғы ұпайлар жазылып үлгеруі керек
for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => { globus.flush(); process.exit(0); });

const rooms = new Map();
const streams = new Map(); // token -> Set<res>
const send = (token, text) => { for (const res of streams.get(token) || []) res.write(text); };
const canvasEvent = (room) => `event: canvas\ndata: ${JSON.stringify(room.canvas.strokes)}\n\n`;
const io = {
  state(room) {
    for (const p of room.players) if (streams.has(p.token)) send(p.token, `data: ${JSON.stringify(room.view(p))}\n\n`);
    for (const [token, set] of streams) {
      if (set.room === room && !room.byToken(token)) {
        for (const res of set) { res.write('event: gone\ndata: {}\n\n'); res.end(); }
        streams.delete(token);
      }
    }
  },
  ops(room, ops, from) { const d = `event: ops\ndata: ${JSON.stringify(ops)}\n\n`; for (const p of room.players) if (p !== from) send(p.token, d); },
  canvas(room) { for (const p of room.players) send(p.token, canvasEvent(room)); },
};
setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    r.sweep(now);
    if ((!r.players.some((p) => p.online) && now - r.touched > 15 * 60e3) || now - r.touched > 6 * 3600e3) { r.destroy(); rooms.delete(code); }
  }
}, 5000).unref();
setInterval(() => { for (const set of streams.values()) for (const res of set) res.write(': hb\n\n'); }, 15000).unref();

const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
function readBody(req) {
  return new Promise((ok, no) => {
    let n = 0; const parts = [];
    req.on('data', (d) => { n += d.length; if (n > 400e3) { no(err('Сурет тым үлкен')); req.destroy(); } else parts.push(d); });
    req.on('end', () => { try { const o = JSON.parse(Buffer.concat(parts).toString() || '{}'); ok(o && typeof o === 'object' ? o : {}); } catch (e) { no(e); } });
    req.on('error', no);
  });
}

async function handler(req, res, url) {
  const q = url.searchParams, path = url.pathname.slice('/party/api/'.length);
  if (req.method === 'GET' && path === 'events') {
    const room = rooms.get(q.get('room')), p = room?.byToken(q.get('token'));
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    if (!p) return res.end('event: gone\ndata: {}\n\n');
    let set = streams.get(p.token);
    if (!set) { set = new Set(); set.room = room; streams.set(p.token, set); }
    set.add(res);
    if (p.online) res.write(`data: ${JSON.stringify(room.view(p))}\n\n`); else room.setOnline(p, true);
    if (room.canvas) res.write(canvasEvent(room));
    req.on('close', () => {
      set.delete(res);
      if (!set.size) { if (streams.get(p.token) === set) streams.delete(p.token); if (room.byToken(p.token)) room.setOnline(p, false); }
    });
    return;
  }
  if (req.method === 'GET' && path === 'qr') {
    const room = rooms.get(q.get('room'));
    if (!room) return json(res, 404, { error: 'Мұндай бөлме жоқ' });
    const qr = qrcode(0, 'M');
    qr.addData(`${String(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers.host}/${room.slug}?room=${room.code}`);
    qr.make();
    res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
    return res.end(qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true }));
  }
  if (req.method === 'GET' && path === 'pic') {
    const room = rooms.get(q.get('room')), pic = room?.byToken(q.get('token')) && room.pics?.get(q.get('id'));
    if (!pic) return json(res, 404, { error: 'Сурет жоқ' });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=3600' });
    return res.end(pic);
  }
  if (req.method !== 'POST') return json(res, 404, { error: 'Табылмады' });
  const m = await readBody(req);
  if (path === 'globus/start') return json(res, 200, globus.start(m));
  if (path === 'globus/answer') return json(res, 200, globus.answer(m));
  if (path === 'globus/top') return json(res, 200, globus.top(typeof m.token === 'string' ? m.token : ''));
  if (path === 'daily') return json(res, 200, daily.play(m));
  if (path === 'create') {
    if (!Object.hasOwn(GAMES, m.game)) throw err('Мұндай ойын жоқ');
    if (rooms.size >= 500) throw err('Сервер бос емес, кейінірек көріңіз');
    let code; do code = String(crypto.randomInt(1000, 10000)); while (rooms.has(code));
    const room = new GAMES[m.game](m.game, code, io), p = room.join(m.name);
    rooms.set(code, room);
    return json(res, 200, { game: room.slug, room: code, token: p.token });
  }
  const room = rooms.get(String(m.room || ''));
  if (!room) return json(res, 404, { error: 'Мұндай бөлме жоқ. Кодты тексер' });
  if (path === 'join') { const p = room.join(m.name); return json(res, 200, { game: room.slug, room: room.code, token: p.token }); }
  if (path === 'act') {
    const p = room.byToken(m.token);
    if (!p) return json(res, 403, { error: 'Сен бұл бөлмеде емессің' });
    room.act(p, m);
    return json(res, 200, { ok: true });
  }
  json(res, 404, { error: 'Табылмады' });
}
const playing = () => [...rooms.values()].filter((r) => r.running() && r.players.some((p) => p.online)).length + globus.playing();
const count = (g) => (g.solo ? 'Бір адам' : g.min === g.max ? `${g.min} адам` : `${g.min}–${g.max} адам`);
const style = (g) => `--a:${g.color.a};--on:${g.color.on};--b:${g.color.b}`;
// Әр ойын беті бір үлгіден жасалады. Ойынның өз файлы (ui/<slug>.js) болса, сол ғана қосылады.
const pages = (tpl) => new Map(Object.entries(META).map(([slug, g]) => {
  const own = fs.existsSync(nodePath.join(__dirname, '../public/party/ui', slug + '.js')) ? `ui/${slug}` : 'games';
  return ['/' + slug, tpl.replaceAll('{{slug}}', slug).replaceAll('{{name}}', g.name).replaceAll('{{lead}}', `${g.lead} ${count(g)}.`).replace('{{style}}', style(g)).replace('{{ui}}', [...(g.uses || []), own].map((f) => `<script src="/party/${f}.js"></script>\n`).join(''))];
}));
// Басты беттегі ойын карталары
const tiles = (html) => html.replace(/<!--(top|duo)-->/g, (_, group) => Object.entries(META).filter(([, g]) => g.group === group).map(([slug, g]) => `<a class="g s" style="${style(g)}" href="/${slug}">
  <img src="/party/art/${slug}.svg" alt="" width="120" height="120"><h2>${g.name}</h2><p>${g.lead}</p><p class="meta">${count(g)}</p></a>`).join('\n'));
module.exports = { handler, pages, tiles, playing, GAMES };
