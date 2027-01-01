'use strict';
const { PartyRoom } = require('../room');
const { FACTS } = require('../words');
const { shuffle, err, clean, fold, near } = require('../util');
// Жазу мәнері шын жауапты білдіріп қоймауы үшін бәрі бірдей көрсетіледі
const tidy = (s) => { const t = clean(s, 60).replace(/[.!?;,\s]+$/, '').toLowerCase(); return t && t[0].toUpperCase() + t.slice(1); };
const same = (a, b) => { const x = fold(a), y = fold(b); return x === y || (x.length > 4 && /\D/.test(x) && near(x, y)); };

// Кезеңдер: write (жалған жауап) → pick (таңдау) → reveal
class BluffRoom extends PartyRoom {
  begin() { this.round = 0; this.nextRound(); }
  nextRound() {
    if (++this.round > this.settings.rounds) return this.finish();
    this.in = this.active().filter((p) => this.present(p)).map((p) => p.id); if (!this.in.length) return this.finish();
    const [q, a, ...fakes] = this.draw('fact', FACTS);
    Object.assign(this, { q, truth: tidy(a), fakes: fakes.map(tidy), lies: {}, picks: {}, ok: {}, opts: [], gain: {} });
    this.setPhase('write', 75);
  }
  seated() { return this.in.map((id) => this.get(id)).filter((p) => p && !p.left); }
  deal() {
    const o = [{ text: this.truth, by: [], real: true }];
    for (const id of this.in) { const t = this.lies[id]; if (!t) continue; const twin = o.find((x) => !x.real && same(x.text, t)); if (twin) twin.by.push(id); else o.push({ text: t, by: [id] }); }
    // Нұсқа аз болса, ойынның өз жалған жауаптары қосылады
    for (const f of this.fakes) if (o.length < 4 && !o.some((x) => same(x.text, f))) o.push({ text: f, by: [] });
    this.opts = shuffle(o); this.setPhase('pick', 45);
  }
  expire() {
    if (this.phase === 'write') this.deal();
    else if (this.phase === 'pick') {
      const add = (id, n) => { const p = this.get(id); if (p) { p.score += n; this.gain[id] = (this.gain[id] || 0) + n; } };
      for (const [id, k] of Object.entries(this.picks)) { const o = this.opts[k]; if (o.real) add(id, 2); else o.by.forEach((w) => add(w, 1)); }
      this.ok = {}; this.setPhase('reveal', 30);
    } else this.nextRound();
  }
  check() {
    const done = { write: (p) => this.lies[p.id], pick: (p) => p.id in this.picks, reveal: (p) => this.ok[p.id] }[this.phase];
    if (this.ready(this.seated(), done)) this.expire();
  }
  play(p, m) {
    if (!this.in.includes(p.id)) throw err('Келесі сұрақтан бастап қосыласың');
    if (m.type === 'lie' && this.phase === 'write') {
      const t = tidy(m.text); if (!t) throw err('Жауабыңды жаз');
      if (same(t, this.truth)) throw err('Бұл шын жауапқа тым ұқсас. Басқа жауап ойлап тап');
      this.lies[p.id] = t;
    } else if (m.type === 'pick' && this.phase === 'pick') {
      const o = Number.isInteger(m.k) && this.opts[m.k]; if (!o) return false;
      if (o.by.includes(p.id)) throw err('Бұл өз жауабың ғой');
      this.picks[p.id] = m.k;
    } else if (m.type === 'ok' && this.phase === 'reveal') this.ok[p.id] = true;
    else return false;
  }
  gview(p) {
    const show = this.phase === 'reveal';
    return { round: this.round, rounds: this.settings.rounds, q: this.q, in: this.in, ok: this.ok, myLie: this.lies?.[p.id], myPick: this.picks?.[p.id],
      count: this.phase === 'write' ? Object.keys(this.lies).length : Object.keys(this.picks || {}).length,
      opts: this.phase === 'pick' ? this.opts.map((o) => ({ text: o.text, own: o.by.includes(p.id) })) : show ? this.opts.map((o, k) => ({ ...o, got: Object.keys(this.picks).filter((id) => this.picks[id] === k) })) : undefined,
      gain: show ? this.gain : undefined };
  }
}
module.exports = BluffRoom;
