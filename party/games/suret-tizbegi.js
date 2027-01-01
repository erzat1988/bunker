'use strict';
const crypto = require('crypto');
const { PartyRoom } = require('../room');
const { SENTENCES } = require('../words');
const { shuffle, err, clean, Canvas } = require('../util');

// Кезеңдер: write (сөйлем) → sketch (сурет) → tell (сипаттау) → … → show (бірге қарау)
class ChainRoom extends PartyRoom {
  begin(list) {
    this.order = shuffle(list.map((p) => p.id));
    // Тақ сан: тізбек әрқашан сөзбен бітеді, сонда бастапқы сөйлеммен салыстыруға болады
    const n = Math.min(list.length, 9); this.steps = n % 2 ? n : n - 1;
    this.chains = this.order.map(() => []); this.pics = new Map();
    this.tips = Object.fromEntries(this.order.map((id) => [id, this.draw('tip', SENTENCES)]));
    this.step = 0; this.work = {}; this.ok = {};
    this.setPhase('write', 75);
  }
  chainOf(id) { const n = this.order.length; return this.chains[(this.order.indexOf(id) - this.step % n + n) % n]; }
  seated() { return this.order.map((id) => this.get(id)).filter((p) => p && !p.left); }
  nextStep() {
    this.order.forEach((id) => {
      const w = this.work[id], e = { by: this.get(id)?.name || '—', kind: this.phase === 'sketch' ? 'pic' : 'text', val: null };
      if (e.kind === 'pic') { if (w?.length) { e.val = crypto.randomBytes(8).toString('hex'); this.pics.set(e.val, JSON.stringify(w)); } }
      else e.val = w || (this.step === 0 ? this.tips[id] : null);
      this.chainOf(id).push(e);
    });
    this.work = {}; this.ok = {};
    if (++this.step >= this.steps) { this.at = [0, 1]; return this.setPhase('show'); }
    this.setPhase(this.step % 2 ? 'sketch' : 'tell', this.step % 2 ? this.settings.time : 60);
  }
  expire() { this.nextStep(); }
  check() { if (this.phase !== 'show' && this.ready(this.seated(), (p) => this.ok[p.id])) this.nextStep(); }
  play(p, m, host) {
    if (this.phase === 'show') {
      if (m.type !== 'next' || !host) return false;
      if (this.at[1] < this.steps) this.at[1]++;
      else if (this.at[0] + 1 < this.chains.length) this.at = [this.at[0] + 1, 1];
      else return this.finish();
      this.seq++; return;
    }
    if (m.type !== 'work') return false;
    if (this.phase === 'sketch') { if (!Canvas.valid(m.pic)) throw err('Сурет сақталмады'); this.work[p.id] = m.pic; }
    else this.work[p.id] = clean(m.text, 120);
    if (m.done && !this.work[p.id].length) throw err(this.phase === 'sketch' ? 'Алдымен сурет сал' : 'Алдымен бірдеңе жаз');
    if (typeof m.done !== 'boolean' || !!this.ok[p.id] === m.done) return false; // автосақтау
    this.ok[p.id] = m.done;
  }
  gview(p) {
    const g = { step: this.step, steps: this.steps, ok: this.ok, in: this.order };
    if (this.phase === 'show') return { ...g, at: this.at, total: this.chains.length, chain: this.chains[this.at[0]].slice(0, this.at[1]) };
    if (this.phase === 'final') return { ...g, chains: this.step >= this.steps ? this.chains : [] };
    if (!this.order.includes(p.id)) return g;
    if (this.phase === 'write') g.tip = this.tips[p.id];
    // Алдыңғы қадам бос қалса, одан бұрынғы мәтін көрсетіледі
    else { const c = this.chainOf(p.id), last = c[c.length - 1]; g.from = last.val ? last : c.filter((e) => e.kind === 'text' && e.val).pop(); }
    return g;
  }
}
module.exports = ChainRoom;
