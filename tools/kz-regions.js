'use strict';
// «Картадан тап»: Қазақстан картасына (public/party/map.json) облыстар мен республикалық қалалардың шекарасын қосады, атаулары жазылмайды.
// Дерек: geokz, Alexander Rodionov, CC BY 4.0, https://github.com/arodionoff/geokz (data/kaz_adm1_sf.rda, 2022 жылдан кейінгі 17 облыс пен 3 қала).
// Алдымен .rda файлын GeoJSON-ға айналдырыңыз (R: sf::st_write(geokz::kaz_adm1_sf, 'adm1.geojson')). Бөлек бумада:
// npm i topojson-client@3 topojson-server@3 topojson-simplify@3, сосын: node <репозиторий>/tools/kz-regions.js adm1.geojson
const fs = require('fs'), path = require('path'), { createRequire } = require('module');
const req = createRequire(path.join(process.cwd(), 'x.js'));
const T = req('topojson-client'), { topology } = req('topojson-server'), S = req('topojson-simplify');
const file = path.join(__dirname, '../public/party/map.json'), maps = JSON.parse(fs.readFileSync(file)), d = maps.kz;
const geo = JSON.parse(fs.readFileSync(process.argv[2]));
if (geo.features.length !== 20) throw new Error('20 өңір күтілді, келгені: ' + geo.features.length);
const xy = ([lon, lat]) => [(lon - d.box[0]) * d.sx, (d.box[3] - lat) * d.sy];
for (const f of geo.features) f.geometry.coordinates = f.geometry.coordinates.map((p) => p.map((r) => r.map(xy)));
// Қос сызық шықпауы үшін көрші нүктелер торға түсіп, бірігеді
const t = S.simplify(S.presimplify(topology({ r: geo }, 4e3)), 12), all = t.objects.r.geometries;

const home = []; let at = [0, 0]; // «home» контурының нүктелері
for (const [, op, body] of d.home.matchAll(/([Ml])([^Mlz]*)/g)) for (const s of body.trim().split(/\s+/)) { const [x, y] = s.split(',').map(Number); at = op === 'M' ? [x, y] : [at[0] + x, at[1] + y]; if (op === 'M') home.push([]); home.at(-1).push(at); }
const nearHome = ([x, y]) => home.some((ring) => ring.some(([a, b], i) => { const [p, q] = ring[i + 1] || ring[0], vx = p - a, vy = q - b, k = Math.max(0, Math.min(1, ((x - a) * vx + (y - b) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(a + k * vx - x, b + k * vy - y) < 45; }));
const line = (pts) => { let p = pts[0].map(Math.round), s = `M${p}l`; const r = []; for (const q of pts.slice(1)) { const n = q.map(Math.round); if (n[0] === p[0] && n[1] === p[1]) continue; r.push([n[0] - p[0], n[1] - p[1]].join()); p = n; } return r.length ? s + r.join(' ') : ''; };

// Ішкі шекаралар: ортақ доғалар және өңір контурының ел шекарасынан алыс бөліктері (сызық үзілмеуі үшін)
const inner = T.mesh(t, t.objects.r, (a, b) => a !== b).coordinates;
for (const l of all.flatMap((g) => T.feature(t, g).geometry.coordinates.flat())) { let run = []; for (const p of [...l, null]) { if (p && !nearHome(p)) run.push(p); else { if (run.length > 1) inner.push(run); run = []; } } }
d.regions = inner.map(line).join('');

const nb = T.neighbors(all), col = [], order = all.map((_, i) => i).sort((a, b) => nb[b].length - nb[a].length);
const paint = (k) => { // көршілердің түсі бірдей болмайтын бояуды іздейді
  if (k === order.length) return true; const i = order[k];
  for (let n = 0; n < 5; n++) { const c = (k + n) % 5; if (nb[i].some((x) => col[x] === c)) continue; col[i] = c; if (paint(k + 1)) return true; col[i] = undefined; }
  return false;
};
if (!paint(0)) throw new Error('Бояу табылмады');
d.parts = all.map((g, i) => [col[i], T.feature(t, g).geometry.coordinates.flat().map((r) => { const s = line(r); return s && s + 'z'; }).join('')]);
d.credit = 'Өңір шекаралары: geokz, A. Rodionov, CC BY 4.0';
fs.writeFileSync(file, JSON.stringify(maps));
console.log('сызық:', d.regions.length, 'бояу:', JSON.stringify(d.parts).length, 'файл:', fs.statSync(file).size);
