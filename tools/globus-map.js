'use strict';
// «Глобус» картасын (public/party/globus.json) және кітапхананы (public/party/globe-lib.js) жасайды.
// Бөлек бумада: npm i world-atlas@2 d3-geo@3 topojson-client@3 topojson-server@3 topojson-simplify@3 i18n-iso-countries esbuild
// Сосын сол бумадан: NODE_PATH=$PWD/node_modules node <репозиторий>/tools/globus-map.js
const fs = require('fs'), path = require('path'), { createRequire } = require('module');
const req = createRequire(path.join(process.cwd(), 'x.js'));
const T = req('topojson-client'), G = req('d3-geo'), { topology } = req('topojson-server'), S = req('topojson-simplify');
const I = req('i18n-iso-countries'); I.registerLocale(req('i18n-iso-countries/langs/kk.json'));
const { COUNTRIES } = require('../party/countries');
const out = (f) => path.join(__dirname, '../public/party', f);
const w = req('world-atlas/countries-50m.json');

// Шекара БҰҰ таныған күйде: Қырым Украинаға, Сомалиленд Сомалиге, Солтүстік Кипр Кипрге қосылады.
const EXTRA = { Somaliland: 'SO', 'N. Cyprus': 'CY', Kosovo: 'XK', 'Ashmore and Cartier Is.': 'AU', 'Siachen Glacier': 'x1', 'Indian Ocean Ter.': 'x2' };
const groups = new Map(), add = (id, g) => groups.set(id, [...(groups.get(id) || []), g]);
for (const g of w.objects.countries.geometries) {
  const id = EXTRA[g.properties.name] || I.numericToAlpha2(g.id);
  if (id !== 'RU') { add(id, g); continue; }
  const crimea = g.arcs.filter((a) => { const [x, y] = G.geoCentroid(T.feature(w, { type: 'Polygon', arcs: a })); return x > 32 && x < 37 && y > 44 && y < 46.5; });
  if (crimea.length !== 1) throw new Error('Қырым контуры табылмады');
  add('RU', { type: 'MultiPolygon', arcs: g.arcs.filter((a) => a !== crimea[0]) }); add('UA', { type: 'Polygon', arcs: crimea[0] });
}
const shapes = {};
for (const [id, list] of groups) shapes[id] = T.merge(w, list);
const names = { XK: 'Косово', x1: 'Бұл аумақ', x2: 'Бұл аумақ', TW: 'Тайвань' };

function build(min, drop) {
  const t = S.presimplify(topology(shapes, 1e5), S.sphericalTriangleArea);
  let s = S.simplify(t, min); if (drop) s = S.filter(s, S.filterWeight(s, drop, S.sphericalRingArea));
  return T.quantize(s, 2e4);
}
const fine = build(1e-7), coarse = build(3e-6, 3e-5);
// Көрші елдердің түсі бірдей болмауы үшін
const ids = Object.keys(fine.objects), nb = T.neighbors(ids.map((i) => fine.objects[i])), col = [];
ids.map((_, i) => i).sort((a, b) => nb[b].length - nb[a].length).forEach((i) => { const free = [0, 1, 2, 3, 4, 5].filter((c) => !nb[i].some((n) => col[n] === c)); col[i] = free[i % Math.min(free.length, 3)]; });
const info = {};
ids.forEach((id, i) => {
  const c = shapes[id].coordinates, big = c.map((p) => ({ type: 'Polygon', coordinates: p })).sort((a, b) => G.geoArea(b) - G.geoArea(a))[0], at = G.geoCentroid(big);
  const r = Math.max(...big.coordinates[0].map((p) => G.geoDistance(p, at))) * 180 / Math.PI;
  info[id] = { c: col[i], at: at.map((v) => +v.toFixed(1)), r: +r.toFixed(1) };
  if (!COUNTRIES.has(id)) info[id].n = names[id] || I.getName(id, 'kk') || id;
});
for (const id of COUNTRIES.keys()) if (!info[id]) throw new Error('Картада жоқ: ' + id);
fs.writeFileSync(out('globus.json'), JSON.stringify({ info, fine, coarse }));
req('esbuild').buildSync({ stdin: { contents: "export{geoOrthographic,geoPath,geoGraticule10}from'd3-geo';export{feature,mesh}from'topojson-client';", resolveDir: process.cwd() }, bundle: true, minify: true, format: 'iife', globalName: 'GEO', outfile: out('globe-lib.js'), legalComments: 'none', banner: { js: '/* d3-geo 3, d3-array 3, topojson-client 3. Copyright Mike Bostock. ISC License */' } });
const pts = (t) => t.arcs.reduce((n, a) => n + a.length, 0);
console.log('нүкте:', pts(fine), pts(coarse), 'көлемі:', fs.statSync(out('globus.json')).size);
