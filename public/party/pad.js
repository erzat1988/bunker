'use strict';
// Сурет тақтасы. Координаттар 1000×750 өрісінде, сондықтан кез келген экранда бірдей көрінеді.
const COLORS = ['#ffffff', '#1d1b1a', '#8b8b8b', '#7a4a25', '#d92b2b', '#f27a1a', '#f7cf1f', '#7cc43a', '#1f7a3d', '#4cc3ea', '#2356c5', '#7d3bb8', '#f07fb4', '#f2c79c'];
const COLOR_NAMES = ['ақ', 'қара', 'сұр', 'қоңыр', 'қызыл', 'қызғылт сары', 'сары', 'ашық жасыл', 'жасыл', 'көгілдір', 'көк', 'күлгін', 'қызғылт', 'дене түсі'];
const SIZES = [7, 18, 46], SIZE_NAMES = ['жіңішке', 'орташа', 'жуан'];

function paint(ctx, k, s, from = 0) {
  const p = s[2]; ctx.strokeStyle = ctx.fillStyle = COLORS[s[0]]; ctx.lineWidth = SIZES[s[1]] * k; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  if (p.length === 2) { ctx.arc(p[0] * k, p[1] * k, SIZES[s[1]] * k / 2, 0, 7); return ctx.fill(); }
  const i0 = Math.max(0, from - 2);
  ctx.moveTo(p[i0] * k, p[i0 + 1] * k);
  for (let i = i0 + 2; i < p.length; i += 2) ctx.lineTo(p[i] * k, p[i + 1] * k);
  ctx.stroke();
}
class Pad {
  constructor(el) {
    this.el = el; this.ctx = el.getContext('2d'); this.strokes = [];
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(el); this.fit();
  }
  fit() {
    const w = Math.round(this.el.clientWidth * Math.min(devicePixelRatio || 1, 2)); if (!w) return;
    if (this.el.width !== w) { this.el.width = w; this.el.height = Math.round(w * 0.75); }
    this.redraw();
  }
  redraw() {
    this.k = this.el.width / 1000; this.ctx.fillStyle = '#fff'; this.ctx.fillRect(0, 0, this.el.width, this.el.height);
    for (const s of this.strokes) paint(this.ctx, this.k, s);
  }
  set(strokes) { this.strokes = strokes; this.redraw(); }
  apply(op) {
    const last = this.strokes[this.strokes.length - 1];
    if (op[0] === 'b') { const s = [op[1], op[2], [op[3], op[4]]]; this.strokes.push(s); paint(this.ctx, this.k, s); }
    else if (op[0] === 'p' && last) { const n = last[2].length; for (let i = 1; i < op.length; i++) last[2].push(op[i]); paint(this.ctx, this.k, last, n); }
    else if (op[0] === 'u') { this.strokes.pop(); this.redraw(); }
    else if (op[0] === 'c') { this.strokes = []; this.redraw(); }
  }
  // Саусақпен не тышқанмен салу. onOp әр әрекетте, onEnd сызық біткенде шақырылады.
  edit(onOp, onEnd = () => {}) {
    this.color = 1; this.size = 1; let id = null, lx = 0, ly = 0;
    const at = (e) => { const r = this.el.getBoundingClientRect(); return [Math.max(0, Math.min(1000, Math.round((e.clientX - r.left) / r.width * 1000))), Math.max(0, Math.min(750, Math.round((e.clientY - r.top) / r.height * 750)))]; };
    const op = (o) => { this.apply(o); onOp(o); };
    this.do = (o) => { op(o); onEnd(); };
    this.el.addEventListener('pointerdown', (e) => {
      if (id !== null || e.button) return; e.preventDefault(); id = e.pointerId;
      try { this.el.setPointerCapture(id); } catch {}
      [lx, ly] = at(e); op(['b', this.color, this.size, lx, ly]);
    });
    this.el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const o = ['p'];
      for (const c of e.getCoalescedEvents?.() || [e]) { const [x, y] = at(c); if (Math.hypot(x - lx, y - ly) >= 3) { o.push(x, y); lx = x; ly = y; } }
      if (o.length > 1) op(o);
    });
    const up = (e) => { if (e.pointerId === id) { id = null; onEnd(); } };
    this.el.addEventListener('pointerup', up); this.el.addEventListener('pointercancel', up);
  }
}
const padTools = () => `<div class="tools"><div class="cols">${COLORS.map((c, i) => `<button type="button" data-do="color" data-i="${i}" aria-pressed="${i === 1}" aria-label="${i ? COLOR_NAMES[i] : 'ақ түс, өшіргіш'}" style="--c:${c}"></button>`).join('')}</div>
  <div class="sizes">${SIZES.map((s, i) => `<button type="button" data-do="size" data-i="${i}" aria-pressed="${i === 1}" aria-label="${SIZE_NAMES[i]} сызық"><i style="--s:${[6, 13, 24][i]}px"></i></button>`).join('')}
  <button type="button" data-do="undo">Қайтару</button><button type="button" data-do="wipe">Тазалау</button></div></div>`;
