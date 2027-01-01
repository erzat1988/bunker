'use strict';
const { PartyRoom } = require('../room');
const { LETTERS } = require('../words');
const { err, clean, fold } = require('../util');
const CATS = ['city', 'name', 'animal', 'food'];

// Кезеңдер: letter (әріп) → write (жазу) → review (бірге тексеру) → score
class LetterRoom extends PartyRoom {
  begin() { this.round = 0; this.nextRound(); }
  nextRound() {
    if (++this.round > this.settings.rounds) return this.finish();
    this.letter = this.draw('letter', LETTERS); this.ans = {}; this.ok = {}; this.no = {};
    this.in = this.active().filter((p) => this.present(p)).map((p) => p.id);
    if (!this.in.length) return this.finish();
    this.setPhase('letter', 4);
  }
  seated() { return this.in.map((id) => this.get(id)).filter((p) => p && !p.left); }
  // Бір ұяшық: мәтіні, жарамдылығы, ұпайы
  cell(id, c) {
    const text = this.ans[id]?.[c] || '', no = this.no[id + c] || [];
    if (!text) return { text, pts: 0 };
    if (text[0].toUpperCase() !== this.letter) return { text, pts: 0, bad: 'letter' };
    if (this.rejected(id, c)) return { text, pts: 0, bad: 'vote', no };
    const twin = this.in.some((o) => o !== id && !this.rejected(o, c) && this.ans[o]?.[c] && this.ans[o][c][0].toUpperCase() === this.letter && fold(this.ans[o][c]) === fold(text));
    return { text, pts: twin ? 5 : 10, no };
  }
  rejected(id, c) { const no = this.no[id + c] || [], n = this.seated().filter((p) => p.id !== id && this.present(p)).length; return no.length > 0 && no.length > n / 2; }
  expire() {
    if (this.phase === 'letter') this.setPhase('write', this.settings.time);
    else if (this.phase === 'write') { this.ok = {}; this.setPhase('review', 60); }
    else if (this.phase === 'review') {
      this.gain = {};
      this.table = this.build();
      for (const p of this.seated()) { this.gain[p.id] = CATS.reduce((s, c) => s + this.table[p.id][c].pts, 0); p.score += this.gain[p.id]; }
      this.ok = {}; this.setPhase('score', 15);
    } else this.nextRound();
  }
  build() { return Object.fromEntries(this.seated().map((p) => [p.id, Object.fromEntries(CATS.map((c) => [c, this.cell(p.id, c)]))])); }
  check() { if (['write', 'review', 'score'].includes(this.phase) && this.ready(this.seated(), (p) => this.ok[p.id])) this.expire(); }
  play(p, m, host) {
    if (!this.in.includes(p.id)) throw err('Келесі әріптен бастап қосыласың');
    if (m.type === 'save' && this.phase === 'write') {
      this.ans[p.id] = Object.fromEntries(CATS.map((c) => [c, clean(m.ans?.[c], 30)]));
      // Автосақтауда done болмайды: «дайын» белгісі өзгермейді, басқаларға тарату да керек емес
      if (typeof m.done !== 'boolean' || !!this.ok[p.id] === m.done) return false;
      this.ok[p.id] = m.done;
    } else if (m.type === 'ok' && ['review', 'score'].includes(this.phase)) this.ok[p.id] = true;
    else if (m.type === 'next' && host && ['review', 'score'].includes(this.phase)) this.expire();
    else if (m.type === 'no' && this.phase === 'review') {
      if (m.id === p.id || !this.in.includes(m.id) || !CATS.includes(m.cat)) throw err('Бұл жауапты белгілей алмайсың');
      const k = m.id + m.cat, a = this.no[k] || [];
      this.no[k] = a.includes(p.id) ? a.filter((x) => x !== p.id) : [...a, p.id];
    } else return false;
  }
  gview(p) {
    return {
      round: this.round, rounds: this.settings.rounds, letter: this.letter, ok: this.ok, in: this.in,
      mine: this.phase === 'write' ? this.ans[p.id] : undefined,
      table: this.phase === 'review' ? this.build() : this.phase === 'score' ? this.table : undefined, gain: this.phase === 'score' ? this.gain : undefined,
    };
  }
}
module.exports = LetterRoom;
