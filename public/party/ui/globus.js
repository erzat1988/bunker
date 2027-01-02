'use strict';
// Бөлмесіз ойын. Сұрақ пен ұпай серверден келеді, мұнда тек глобус салынады.
class Globe {
  constructor(el, data, onPick) {
    Object.assign(this, { el, info: data.info, onPick, ctx: el.getContext('2d'), rot: [-67, -35], zoom: 1, marks: {}, labels: [], spin: false });
    this.lod = [data.coarse, data.fine].map((t) => ({
      shapes: Object.entries(t.objects).map(([id, o]) => [id, GEO.feature(t, o)]),
      borders: GEO.mesh(t, { type: 'GeometryCollection', geometries: Object.values(t.objects) }, (a, b) => a !== b),
      coast: GEO.mesh(t, { type: 'GeometryCollection', geometries: Object.values(t.objects) }, (a, b) => a === b),
    }));
    this.proj = GEO.geoOrthographic().clipAngle(90).precision(0.6); this.grat = GEO.geoGraticule10();
    new ResizeObserver(() => this.size()).observe(el); this.size(); this.events();
  }
  size() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.r = Math.min(devicePixelRatio || 1, 2); this.w = w; this.h = h; this.el.width = w * this.r; this.el.height = h * this.r; this.R = Math.min(w, h) / 2 - 8; this.draw(true);
  }
  // Қозғалып тұрғанда жеңіл контур, тоқтағанда толық контур салынады
  move() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(false); }); clearTimeout(this.still); this.still = setTimeout(() => this.draw(true), 140); }
  draw(fine) {
    if (!this.w) return;
    const c = this.ctx, k = this.R * this.zoom, d = this.lod[fine ? 1 : 0], cx = this.w / 2, cy = this.h / 2;
    this.proj.translate([cx, cy]).scale(k).rotate([this.rot[0], this.rot[1]]).clipExtent([[-20, -20], [this.w + 20, this.h + 20]]);
    const path = (o) => { const p = new Path2D(); GEO.geoPath(this.proj, p)(o); return p; };
    c.setTransform(this.r, 0, 0, this.r, 0, 0); c.clearRect(0, 0, this.w, this.h); c.lineJoin = 'round';
    c.beginPath(); c.arc(cx, cy, k, 0, 7); c.fillStyle = '#4fa9d8'; c.fill();
    c.strokeStyle = '#ffffff38'; c.lineWidth = 0.7; c.stroke(path(this.grat));
    const HUE = ['#f6d77a', '#a9d48a', '#f2a78c', '#c9b3e6', '#f4efd9', '#8fd3c4'], hits = [];
    for (const [id, f] of d.shapes) { const p = path(f); hits.push([id, p]); c.fillStyle = this.marks[id] || (id === 'AQ' ? '#fff' : HUE[this.info[id].c]); c.fill(p); }
    c.strokeStyle = '#2b5f7d'; c.lineWidth = 0.8; c.stroke(path(d.coast));
    c.strokeStyle = '#3a2f2a'; c.lineWidth = Math.min(1.9, 1 + this.zoom * 0.12); c.stroke(path(d.borders));
    for (const [id, p] of hits) if (this.marks[id]) { c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke(p); }
    c.beginPath(); c.arc(cx, cy, k, 0, 7); c.strokeStyle = '#d9f2ff'; c.lineWidth = 2; c.stroke();
    if (fine) this.hits = hits; else this.hits = null;
    this.names();
  }
  names() {
    const c = this.ctx, k = this.R * this.zoom; c.font = '700 17px Golos,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; let last = null;
    for (const { id, text } of this.labels) {
      const at = this.info[id].at, q = this.proj(at), rad = Math.PI / 180, far = Math.sin(at[1] * rad) * Math.sin(-this.rot[1] * rad) + Math.cos(at[1] * rad) * Math.cos(-this.rot[1] * rad) * Math.cos((at[0] + this.rot[0]) * rad) < 0.05;
      if (!q || far) continue;
      const size = k * Math.sin(this.info[id].r * rad), hw = c.measureText(text).width / 2 + 4, x = Math.max(hw, Math.min(this.w - hw, q[0]));
      let y = q[1]; if (size < 45) y -= size + 16; // ұсақ елдің аты өзін жаппайды
      if (last && Math.abs(last[0] - x) < last[2] + hw && Math.abs(last[1] - y) < 24) y = last[1] + 26;
      last = [x, y, hw]; c.lineWidth = 5; c.strokeStyle = '#fff'; c.strokeText(text, x, y); c.fillStyle = '#16212a'; c.fillText(text, x, y);
    }
  }
  at(x, y) {
    if (Math.hypot(x - this.w / 2, y - this.h / 2) > this.R * this.zoom + 6) return null;
    if (!this.hits) this.draw(true);
    const find = (a, b) => this.hits.find(([, p]) => this.ctx.isPointInPath(p, a, b))?.[0];
    this.ctx.save(); this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    let id = find(x, y); // саусақ теңізге сәл тайып кетсе, ең жақын жағалау алынады
    for (let r = 5; !id && r <= 20; r += 5) for (let i = 0; !id && i < 16; i++) id = find(x + r * Math.cos(i * Math.PI / 8), y + r * Math.sin(i * Math.PI / 8));
    this.ctx.restore(); return id || null;
  }
  scaleBy(f) { this.stop(); this.zoom = Math.max(1, Math.min(14, this.zoom * f)); this.move(); }
  turn(dx, dy) { const s = 180 / Math.PI / (this.R * this.zoom); this.rot = [this.rot[0] + dx * s, Math.max(-88, Math.min(88, this.rot[1] - dy * s))]; this.move(); }
  stop() { cancelAnimationFrame(this.anim); this.spin = false; }
  go(rot, zoom) {
    this.stop(); const a = this.rot.slice(), z = this.zoom, dx = ((rot[0] - a[0]) % 360 + 540) % 360 - 180, t0 = performance.now(), ms = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 900;
    const step = (t) => { const p = Math.max(0, Math.min(1, (t - t0) / ms)), e = p * p * (3 - 2 * p); this.rot = [a[0] + dx * e, a[1] + (rot[1] - a[1]) * e]; this.zoom = z * (zoom / z) ** e; this.draw(p === 1); if (p < 1) this.anim = requestAnimationFrame(step); };
    clearTimeout(this.still); this.anim = requestAnimationFrame(step);
  }
  show(id) { const { at, r } = this.info[id]; this.go([-at[0], -at[1]], Math.max(1, Math.min(7, 22 / Math.max(r, 1)))); }
  idle() {
    this.stop(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; this.spin = true; let last = 0;
    const step = (t) => { if (!this.spin) return; if (t - last > 33) { if (last) this.rot = [this.rot[0] + Math.min(t - last, 100) * 0.006, this.rot[1]]; last = t; this.draw(false); } this.anim = requestAnimationFrame(step); }; this.anim = requestAnimationFrame(step);
  }
  events() {
    const el = this.el, P = new Map(); let moved = 0;
    const pos = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', (e) => { if (e.button) return; try { el.setPointerCapture(e.pointerId); } catch {} this.stop(); if (!P.size) moved = 0; P.set(e.pointerId, pos(e)); if (P.size > 1) moved = 99; });
    el.addEventListener('pointermove', (e) => {
      const a = P.get(e.pointerId); if (!a) return; const b = pos(e);
      if (P.size === 1) { moved += Math.hypot(b[0] - a[0], b[1] - a[1]); if (moved > 8) this.turn(b[0] - a[0], b[1] - a[1]); P.set(e.pointerId, b); return; }
      const mid = () => { const [p, q] = [...P.values()]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.hypot(p[0] - q[0], p[1] - q[1])]; };
      const m = mid(); P.set(e.pointerId, b); const n = mid(); if (m[2] > 0) this.scaleBy(n[2] / m[2]); this.turn(n[0] - m[0], n[1] - m[1]);
    });
    el.addEventListener('pointerup', (e) => { const tap = P.delete(e.pointerId) && !P.size && moved <= 8; if (tap) { const id = this.at(...pos(e)); this.onPick(id); } else if (!P.size) this.move(); });
    el.addEventListener('pointercancel', (e) => P.delete(e.pointerId));
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.scaleBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  }
}

UI.globus = (() => {
  let globe = null, g = null, busy = false, missed = [];
  const tokens = () => { try { return JSON.parse(store.get('globus')) || {}; } catch { return {}; } };
  const lastName = () => store.get('globusName') || store.get('bunkerName') || '';
  const key = (n) => n.trim().replace(/\s+/g, ' ').toLowerCase();
  const board = (r) => !r.top.length ? '<p class="dim">Әзірге ешкім ойнаған жоқ. Бірінші бол!</p>'
    : `<ol class="rank">${[...r.top, ...(r.me && r.me.place > r.top.length ? [r.me] : [])].map((p) => `<li class="${p.id === r.me?.id ? 'me' : ''}"><i>${p.place}</i><b>${esc(p.name)}${p.id === r.me?.id ? ' <small>(сен)</small>' : ''}</b><span>${p.total} ұпай</span></li>`).join('')}</ol>`;
  const panel = (html, cls) => { const el = $('#gp'); el.innerHTML = html; $('.globus').className = `globus ${cls}`; el.scrollTop = 0; };
  const top = (html) => { $('#ask').innerHTML = html; };

  async function menu() {
    g = null; globe.marks = {}; globe.labels = []; globe.idle(); top('');
    panel(`<h1>Глобус</h1><p>${META.lead}</p><button class="btn" data-do="gName">Ойынды бастау</button><section><h2>Жалпы рейтинг</h2><div id="board"><p class="dim">Жүктеліп жатыр…</p></div></section><details><summary>Қалай ойналады</summary>${rulesList()}</details>`, 'menu');
    try { const r = await post('globus/top', { token: tokens()[key(lastName())] }); if ($('#board')) $('#board').innerHTML = board(r); } catch (e) { if ($('#board')) $('#board').innerHTML = `<p>${esc(e.message)}</p>`; }
  }
  function askName() {
    panel(`<form id="gf"><h2>Атың кім?</h2><label>Атың<input id="gn" maxlength="16" autocomplete="given-name" required minlength="2" value="${esc(lastName())}"></label><p class="dim">Атың рейтингте бәріне көрінеді. Тек атыңды жаз, тегің керек емес.</p><button class="btn">Ойынға кіру</button><button class="x" type="button" data-do="gMenu">Артқа</button></form>`, 'menu');
    $('#gn').focus(); $('#gf').addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); start($('#gn').value); });
  }
  async function start(name) {
    if (busy) return; busy = true;
    try {
      const all = tokens(), r = await post('globus/start', { name, token: all[key(name)] });
      all[key(name)] = r.token; store.set('globus', JSON.stringify(all)); store.set('globusName', name.trim());
      g = { id: r.game, count: r.count, score: 0, ask: r.ask, open: true }; missed = []; document.activeElement?.blur(); question();
    } catch (e) { toast(e.message); } finally { busy = false; }
  }
  const head = () => `<p class="st"><span>${g.ask.n + 1}/${g.count}</span><span>${g.score} ұпай</span></p>`;
  function question() {
    globe.marks = {}; globe.labels = []; globe.go([globe.rot[0], Math.max(-40, Math.min(40, globe.rot[1]))], 1); g.open = true;
    top(`${head()}<h1>${esc(g.ask.name)}</h1>`);
    panel(`<p>Осы елді тауып, үстінен бас. Дұрыс болса, ${g.ask.points} ұпай.</p><button class="btn alt" data-do="gSkip">Білмеймін</button>`, 'quiz');
  }
  async function pick(id) {
    if (!g?.open || busy) return;
    if (id === undefined || (id !== null && globe.info[id].n)) return toast(id ? `${globe.info[id].n} бұл ойында сұралмайды` : 'Мұнда ел жоқ');
    busy = true;
    try {
      const r = await post('globus/answer', { game: g.id, n: g.ask.n, pick: id });
      g.open = false; g.score = r.score; g.res = r;
      globe.marks = { ...(id && !r.ok ? { [id]: '#e2402f' } : {}), [r.id]: '#1faa4b' };
      globe.labels = [{ id: r.id, text: r.name }, ...(id && !r.ok ? [{ id, text: r.picked }] : [])];
      if (!r.ok) missed.push(r.name); globe.show(r.id); top(`${head()}<h1>${esc(r.name)}</h1>`);
      panel(`<p class="${r.ok ? 'yes' : 'no'}">${r.ok ? `Дұрыс! +${r.points} ұпай` : id ? `Қате. Бұл – ${esc(r.picked)}. Дұрысы жасылмен боялды.` : 'Дұрыс жауап жасылмен боялды.'}</p><button class="btn" data-do="gNext">${r.done ? 'Нәтижені көру' : 'Келесі ел'}</button>`, 'quiz');
      $('#gp .btn').focus({ preventScroll: true });
    } catch (e) { if (/Қайта баста/.test(e.message)) { toast(e.message); menu(); } else toast(e.message); } finally { busy = false; }
  }
  function next() {
    const r = g?.res; if (!r || g.open) return;
    if (!r.done) { g.ask = r.ask; return question(); }
    globe.marks = {}; globe.labels = []; globe.go([globe.rot[0], -20], 1); top('');
    panel(`<h1>${r.score} ұпай</h1><p>${g.count} елден ${r.right} елді таптың.${r.me ? ` Жалпы рейтингте ${r.me.place}-орындасың.` : ''}</p>${missed.length ? `<p class="dim">Қайталап қара: ${missed.map(esc).join(', ')}</p>` : ''}<button class="btn" data-do="gAgain">Қайта ойнау</button><button class="btn alt" data-do="gName">Басқа бала ойнайды</button><section><h2>Жалпы рейтинг</h2>${board(r)}</section>`, 'menu');
    g = null;
  }
  async function solo() {
    app.innerHTML = '<main class="globus menu"><a class="games" href="/">← Басқа ойындар</a><header id="ask" aria-live="polite"></header><div class="ball"><canvas id="gl" role="img" aria-label="Глобус: елдердің шекарасы сызылған"></canvas><div class="gzoom"><button data-do="gIn" aria-label="Үлкейту">+</button><button data-do="gOut" aria-label="Кішірейту">−</button></div></div><div id="gp"><h1>Глобус</h1><p class="dim">Карта жүктеліп жатыр…</p></div></main>';
    try { const r = await fetch('/party/globus.json'); if (!r.ok) throw 0; globe = new Globe($('#gl'), await r.json(), (id) => pick(id ?? undefined)); }
    catch { $('#gp').innerHTML = '<p>Карта жүктелмеді. Интернетті тексер.</p><a class="btn" href="">Қайта көру</a>'; return; }
    menu();
  }
  return { solo, menu, askName, next, skip: () => pick(null), again: () => start(lastName()), zoom: (f) => globe?.scaleBy(f) };
})();
Object.assign(DO, { gMenu: () => UI.globus.menu(), gName: () => UI.globus.askName(), gNext: () => UI.globus.next(), gSkip: () => UI.globus.skip(), gAgain: () => UI.globus.again(), gIn: () => UI.globus.zoom(1.6), gOut: () => UI.globus.zoom(1 / 1.6) });
