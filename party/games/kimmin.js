'use strict';
const { PartyRoom } = require('../room');
const { HEROES } = require('../words');
const { shuffle, err, clean, fold, near } = require('../util');

// Кезеңдер: ask (сұрақ не жауап) → answer (иә/жоқ) → shown; жауап айтылса → guessed
class WhoRoom extends PartyRoom {
  begin(list) {
    this.order = shuffle(list.map((p) => p.id)); this.turn = -1; this.lap = 0; this.log = []; this.places = []; this.streak = 0; this.cur = null;
    for (const p of list) { const [name, ...also] = this.draw('hero', HEROES).split('|'); p.hero = name; p.names = [name, ...also]; p.done = false; }
    this.nextTurn();
  }
  nextTurn() {
    this.streak = 0;
    const open = this.order.map((id) => this.get(id)).filter((p) => p && !p.left && !p.done);
    if (!open.length || !open.some((p) => this.present(p))) return this.finish();
    let p;
    do {
      if (++this.turn >= this.order.length || this.lap === 0) { this.turn = 0; if (++this.lap > this.settings.laps) return this.finish(); }
      p = this.get(this.order[this.turn]);
    } while (!p || p.done || !this.present(p));
    this.ask();
  }
  ask() { this.cur = { id: this.order[this.turn], ans: {} }; this.setPhase('ask', 60); }
  judges() { return this.active().filter((p) => p.id !== this.cur.id); }
  settle() {
    const v = Object.values(this.cur.ans), yes = v.filter((x) => x === 'yes').length, no = v.filter((x) => x === 'no').length;
    this.cur.out = yes > no ? 'yes' : no > yes ? 'no' : 'unk';
    this.log.push({ id: this.cur.id, q: this.cur.q, out: this.cur.out });
    this.streak++; this.setPhase('shown', 4);
  }
  expire() {
    if (this.phase === 'ask') this.nextTurn();
    else if (this.phase === 'answer') this.settle();
    else if (this.phase === 'shown' && this.cur.out === 'yes' && this.streak < 3 && this.present(this.get(this.cur.id))) this.ask();
    else this.nextTurn();
  }
  check() { if (this.phase === 'answer' && this.ready(this.judges(), (p) => this.cur.ans[p.id])) this.settle(); }
  onLeave(p) { if (this.cur?.id === p.id && ['ask', 'answer', 'shown'].includes(this.phase)) this.nextTurn(); else if (this.cur) delete this.cur.ans[p.id]; }
  play(p, m) {
    const mine = this.phase === 'ask' && this.cur.id === p.id;
    if (m.type === 'ask' && mine) {
      this.cur.q = clean(m.text, 120); if (!this.cur.q) throw err('Сұрағыңды жаз');
      this.setPhase('answer', 30);
    } else if (m.type === 'guess' && mine) {
      const t = clean(m.text, 60), f = fold(t); if (!f) throw err('Кейіпкердің атын жаз');
      const ok = p.names.some((n) => { const w = fold(n); return f === w || (w.length > 4 && near(f, w)); });
      if (ok) { p.done = true; this.places.push(p.id); p.score = this.order.length + 1 - this.places.length; }
      this.cur.guess = t; this.cur.ok = ok; this.log.push({ id: p.id, guess: t, ok }); this.setPhase('guessed', 6);
    } else if (m.type === 'pass' && mine) this.nextTurn();
    else if (m.type === 'answer' && this.phase === 'answer' && this.cur.id !== p.id && ['yes', 'no', 'unk'].includes(m.v)) this.cur.ans[p.id] = m.v;
    else return false;
  }
  gview(p) {
    const all = this.phase === 'final';
    return {
      lap: this.lap, laps: this.settings.laps, cur: this.cur, log: this.log.slice(-200), places: this.places, done: this.players.filter((x) => x.done).map((x) => x.id),
      heroes: Object.fromEntries(this.players.filter((x) => x.inGame && (x.id !== p.id || x.done || all)).map((x) => [x.id, x.hero])),
    };
  }
}
module.exports = WhoRoom;
