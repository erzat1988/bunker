'use strict';
// Карта: контурлар Natural Earth деректерінен (қоғамдық игілік), ел, қала атаулары жазылмайды
const HUES = ['#ff5a4e', '#2f6fff', '#a239ca', '#ff9f1c', '#00897b', '#d6246e', '#5d4037', '#3f9b0b', '#0097c4', '#7a5cff', '#b8860b', '#444'];
const PART = ['#fbe7b2', '#d5e8c0', '#f8d3c0', '#dcd6ee', '#c9e6e0']; // өңірлердің түсі, аты жазылмайды
class MapView {
  constructor(el, d, onTap) {
    Object.assign(this, { el, d, onTap, ctx: el.getContext('2d'), pins: [], k: 0, x: d.w / 2, y: d.h / 2 });
    this.p = Object.fromEntries(['land', 'home', 'lakes', 'rivers', 'borders', 'disputed', 'regions'].filter((k) => d[k]).map((k) => [k, new Path2D(d[k])]));
    this.parts = (d.parts || []).map(([c, p]) => [PART[c], new Path2D(p)]);
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(el); this.size(); this.events();
  }
  size() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; const r = Math.min(devicePixelRatio || 1, 2);
    this.r = r; this.w = w; this.h = h; this.el.width = w * r; this.el.height = h * r;
    this.min = Math.min(w / this.d.w, h / this.d.h); this.max = this.min * 40;
    if (!this.k) this.k = this.min;
    this.draw();
  }
  xy(lon, lat) { const d = this.d; return [(lon - d.box[0]) * d.sx, (d.box[3] - lat) * d.sy]; }
  geo(px, py) { const d = this.d, x = this.x + (px - this.w / 2) / this.k, y = this.y + (py - this.h / 2) / this.k; return { lon: Math.max(-180, Math.min(180, d.box[0] + x / d.sx)), lat: Math.max(-90, Math.min(90, d.box[3] - y / d.sy)) }; }
  clamp() {
    this.k = Math.max(this.min, Math.min(this.max, this.k));
    for (const [a, n, s] of [['x', this.d.w, this.w], ['y', this.d.h, this.h]]) { const half = s / 2 / this.k; this[a] = half * 2 >= n ? n / 2 : Math.max(half, Math.min(n - half, this[a])); }
  }
  zoom(f, px = this.w / 2, py = this.h / 2) { const x = this.x + (px - this.w / 2) / this.k, y = this.y + (py - this.h / 2) / this.k; this.k *= f; this.clamp(); this.x = x - (px - this.w / 2) / this.k; this.y = y - (py - this.h / 2) / this.k; this.draw(); }
  fit(list) {
    const q = list.map((p) => this.xy(p.lon, p.lat)), xs = q.map((a) => a[0]), ys = q.map((a) => a[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    this.x = (x0 + x1) / 2; this.y = (y0 + y1) / 2; this.k = Math.min((this.w - 90) / Math.max(x1 - x0, 1), (this.h - 110) / Math.max(y1 - y0, 1), this.min * 7); this.draw();
  }
  draw() {
    if (!this.w) return; this.clamp(); const c = this.ctx, k = this.k * this.r, L = (n) => n / this.k;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#9fd0e6'; c.fillRect(0, 0, this.el.width, this.el.height);
    c.setTransform(k, 0, 0, k, this.el.width / 2 - this.x * k, this.el.height / 2 - this.y * k); c.lineJoin = 'round';
    c.fillStyle = this.p.home ? '#dfe3d2' : '#f2edd9'; c.fill(this.p.land);
    if (this.p.home) { c.fillStyle = '#fff6d6'; c.fill(this.p.home); c.save(); c.clip(this.p.home); for (const [f, p] of this.parts) { c.fillStyle = f; c.fill(p); } c.restore(); }
    if (this.p.rivers) { c.strokeStyle = '#7dbbd8'; c.lineWidth = L(1.3); c.stroke(this.p.rivers); }
    c.fillStyle = '#9fd0e6'; c.fill(this.p.lakes); c.strokeStyle = '#6fa9c4'; c.lineWidth = L(0.7); c.stroke(this.p.lakes); c.stroke(this.p.land);
    c.strokeStyle = '#a89f86'; c.lineWidth = L(0.9); c.stroke(this.p.borders); if (this.p.disputed) { c.setLineDash([L(4), L(4)]); c.stroke(this.p.disputed); c.setLineDash([]); }
    if (this.p.regions) { c.save(); c.clip(this.p.home); c.strokeStyle = '#8d6a55'; c.lineWidth = L(1.3); c.stroke(this.p.regions); c.restore(); }
    if (this.p.home) { c.strokeStyle = '#b4552d'; c.lineWidth = L(2); c.stroke(this.p.home); }
    c.setTransform(this.r, 0, 0, this.r, 0, 0); c.font = '600 14px Golos,sans-serif'; c.textAlign = 'center';
    const at = (p) => { const [x, y] = this.xy(p.lon, p.lat); return [(x - this.x) * this.k + this.w / 2, (y - this.y) * this.k + this.h / 2]; };
    const goal = this.pins.find((p) => p.goal);
    if (goal) { const [gx, gy] = at(goal); c.setLineDash([5, 5]); c.lineWidth = 2; for (const p of this.pins) if (p !== goal) { const [x, y] = at(p); c.strokeStyle = p.color; c.beginPath(); c.moveTo(x, y); c.lineTo(gx, gy); c.stroke(); } c.setLineDash([]); }
    const used = []; // атаулар бірін-бірі жаппауы үшін
    for (const p of this.pins) {
      const [x, y] = at(p); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.fillStyle = p.color; c.beginPath();
      if (p.goal) { c.arc(x, y, 11, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
      else { c.moveTo(x, y); c.bezierCurveTo(x - 4, y - 12, x - 13, y - 14, x - 13, y - 25); c.arc(x, y - 25, 13, Math.PI, 0); c.bezierCurveTo(x + 13, y - 14, x + 4, y - 12, x, y); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y - 25, 4.5, 0, 7); c.fill(); }
      if (p.label) { const ty = p.goal ? y + 28 : y - 44, hw = c.measureText(p.label).width / 2 + 4, tx = Math.max(hw, Math.min(this.w - hw, x)), rect = [tx - hw, ty - 14, tx + hw, ty + 5]; if (used.some((u) => u[0] < rect[2] && u[2] > rect[0] && u[1] < rect[3] && u[3] > rect[1])) continue; used.push(rect);
        c.lineWidth = 4; c.strokeStyle = '#fff'; c.strokeText(p.label, tx, ty); c.fillStyle = '#1b1b1b'; c.fillText(p.label, tx, ty); }
    }
  }
  events() {
    const el = this.el, P2 = new Map(); let moved = 0, gap = 0;
    const pos = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} if (!P2.size) moved = 0; P2.set(e.pointerId, pos(e)); if (P2.size > 1) { moved = 99; gap = 0; } });
    el.addEventListener('pointermove', (e) => {
      const a = P2.get(e.pointerId); if (!a) return; const b = pos(e);
      if (P2.size === 1) { moved += Math.hypot(b[0] - a[0], b[1] - a[1]); if (moved > 7) { this.x -= (b[0] - a[0]) / this.k; this.y -= (b[1] - a[1]) / this.k; this.draw(); } P2.set(e.pointerId, b); return; }
      const mid = () => { const [p, q] = [...P2.values()]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.hypot(p[0] - q[0], p[1] - q[1])]; };
      const m0 = mid(); P2.set(e.pointerId, b); const m1 = mid(); this.x -= (m1[0] - m0[0]) / this.k; this.y -= (m1[1] - m0[1]) / this.k; if (m0[2] > 0) this.zoom(m1[2] / m0[2], m1[0], m1[1]);
    });
    const up = (e) => { const a = P2.get(e.pointerId); if (!a) return; P2.delete(e.pointerId); if (e.type === 'pointerup' && moved <= 7 && !P2.size) this.onTap?.(this.geo(...a)); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * 0.0016), ...pos(e)); }, { passive: false });
  }
}
UI['kartadan-tap'] = (() => {
  let data = null, map = null, mine = null;
  const color = (id) => HUES[S.players.findIndex((p) => p.id === id) % HUES.length];
  const frame = '<div class="mapbox"><canvas id="map" class="map" role="img" aria-label="Карта"></canvas><div class="zoom"><button data-do="zin" aria-label="Үлкейту">+</button><button data-do="zout" aria-label="Кішірейту">−</button></div><small class="mapby" hidden></small></div>';
  async function open(after) {
    const key = screenKey;
    try { data ??= await fetch('/party/map.json').then((r) => { if (!r.ok) throw 0; return r.json(); }); } catch { return toast('Карта ашылмады, бетті жаңарт'); }
    const el = $('#map'); if (!el || key !== screenKey) return;
    if (data[S.g.area].credit) { const by = $('.mapby'); by.textContent = data[S.g.area].credit; by.hidden = false; }
    map = new MapView(el, data[S.g.area], S.phase === 'pin' && !S.watching ? set : null); after();
  }
  const show = () => { map.pins = mine ? [{ ...mine, color: color(S.me) }] : []; map.draw(); };
  function set(p) { if (S.g.ok[S.me]) return toast('Өзгерту үшін алдымен «Өзгерту» батырмасын бас'); mine = p; show(); fill(UI[SLUG]); move('pin', p); }
  const km = (n) => `${n.toLocaleString('ru-RU')} км`;
  return {
    mine: () => false, zoom(f) { map?.zoom(f); }, send(done) { move('pin', { ...mine, done }); },
    leave() { map?.ro.disconnect(); map = null; },
    screen() {
      const g = S.g;
      if (S.phase === 'pin') return { key: 'pin' + S.seq, cls: 'fixed', html: `<main class="mapplay"><div class="clue2">${g.photo ? `<img src="/party/places/${g.photo}.jpg" alt="Табу керек жердің суреті">` : `<p>${esc(g.text)}</p>`}</div>${frame}<div data-slot="state"></div></main>`, mount() { mine = g.pin || null; open(show); } };
      return { key: 'show' + S.seq, cls: 'fixed', html: `<main class="mapplay shown"><div class="clue2"><h2>${esc(g.place.name)}</h2><p>${esc(g.text)}</p></div>${frame}<div class="under"><div data-slot="list"></div><div data-slot="state"></div>${g.credit ? `<p class="credit">Фото: ${esc(g.credit.by)}, ${esc(g.credit.lic)}, Wikimedia Commons</p>` : ''}</div></main>`, mount() { open(() => { map.pins = [{ ...S.g.place, color: '#111', goal: true, label: S.g.place.name.split(',')[0] }, ...S.g.res.filter((r) => r.km !== undefined).map((r) => ({ lat: r.lat, lon: r.lon, color: color(r.id), label: S.g.res.length > 1 ? P(r.id).name : '' }))]; map.fit(map.pins); }); } };
    },
    slots() {
      const g = S.g, n = Object.values(g.ok).filter(Boolean).length, all = inGame().length, o = { title: S.phase === 'pin' ? (g.photo ? 'Бұл қай жер?' : 'Картадан тап') : 'Жауабы', sub: `${g.round}-айналым, барлығы ${g.rounds}` };
      if (S.phase === 'pin') o.state = S.watching ? '' : g.ok[S.me] ? `<div class="two"><p class="wait">Белгіледің. Дайын: ${n}/${all}</p><button class="btn alt" data-do="repin">Өзгерту</button></div>` : `<button class="btn" data-do="pinOk" ${mine ? '' : 'disabled'}>${mine ? 'Осы жер' : 'Картаны бас'}</button>`;
      else {
        o.list = `<ol class="rank dist">${g.res.map((r) => `<li class="${r.id === S.me ? 'me' : ''}"><i style="background:${color(r.id)}"></i><span>${nm(r.id)}</span><small>${r.km === undefined ? 'белгілемеді' : r.km < 10 ? 'дәл тапты' : km(r.km)}</small><b>${r.pts}</b></li>`).join('')}</ol>`;
        o.state = readyBtn(g.round < g.rounds ? 'Келесі жер' : 'Қорытынды');
      }
      return o;
    },
    final() { const l = inGame(); return winners() + (l.length > 1 ? ranks() : `<p class="dim">${S.g.rounds} айналым, ең көбі ${S.g.rounds * 1000} ұпай</p>`); },
  };
})();
DO.zin = () => UI['kartadan-tap'].zoom(1.8); DO.zout = () => UI['kartadan-tap'].zoom(1 / 1.8);
DO.pinOk = () => UI['kartadan-tap'].send(true); DO.repin = () => UI['kartadan-tap'].send(false);
