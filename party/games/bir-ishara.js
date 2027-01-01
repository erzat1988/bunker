'use strict';
const { PartyRoom } = require('../room');
const { CLUES } = require('../words');
const { shuffle, err, clean, fold, near, mentions } = require('../util');

// Кезеңдер: clue (ишара жазу) → guess (жауап) → result. Ұпай топқа ортақ.
class OneClueRoom extends PartyRoom {
  begin(list) {
    const ids = shuffle(list.map((p) => p.id)); this.queue = []; for (let i = 0; i < this.settings.laps; i++) this.queue.push(...ids);
    this.total = this.queue.length; this.no = 0; this.team = 0; this.hist = []; this.nextRound();
  }
  nextRound() {
    let p; do { if (!this.queue.length) return this.finish(); p = this.get(this.queue.shift()); this.no++; } while (!p || !this.present(p));
    const givers = this.active().filter((x) => x !== p && this.present(x));
    if (givers.length < 2) return this.finish();
    Object.assign(this, { solver: p.id, givers: givers.map((x) => x.id), word: this.draw('clue', CLUES), clues: {}, guess: null, good: false, ok: {} });
    this.setPhase('clue', 60);
  }
  reveal() {
    const c = Object.entries(this.clues).map(([id, t]) => ({ id, t, f: fold(t) }));
    this.list = shuffle(c.map((a) => ({ id: a.id, t: a.t, dup: c.some((b) => b !== a && (a.f === b.f || (a.f.length > 4 && near(a.f, b.f)))) })));
    this.setPhase('guess', 60);
  }
  end() { this.hist.push({ word: this.word, good: this.good }); this.ok = {}; this.setPhase('result', 15); }
  expire() { if (this.phase === 'clue') this.reveal(); else if (this.phase === 'guess') this.end(); else this.nextRound(); }
  check() {
    if (this.phase === 'clue' && this.ready(this.givers.map((id) => this.get(id)).filter((p) => p && !p.left), (p) => this.clues[p.id])) this.reveal();
    else if (this.phase === 'result' && this.ready(this.active(), (p) => this.ok[p.id])) this.nextRound();
  }
  onLeave(p) { if (p.id === this.solver && this.phase !== 'result') this.nextRound(); }
  play(p, m) {
    if (m.type === 'clue' && this.phase === 'clue' && this.givers.includes(p.id)) {
      const t = clean(m.text, 24); if (!t) throw err('Ишараңды жаз');
      if (/\s/.test(t)) throw err('Бір ғана сөз жаз');
      if (mentions(t, this.word) || (fold(t).length > 3 && fold(this.word).includes(fold(t)))) throw err('Сөздің өзін жазуға болмайды');
      this.clues[p.id] = t;
    } else if (m.type === 'guess' && this.phase === 'guess' && p.id === this.solver) {
      const t = clean(m.text, 40); if (!t) throw err('Жауабыңды жаз');
      const a = fold(t), w = fold(this.word); this.guess = t; this.good = a === w || (w.length > 4 && near(a, w));
      if (this.good) { this.team++; this.active().forEach((x) => { x.score = this.team; }); }
      this.end();
    } else if (m.type === 'pass' && this.phase === 'guess' && p.id === this.solver) this.end();
    else if (m.type === 'ok' && this.phase === 'result') this.ok[p.id] = true;
    else return false;
  }
  gview(p) {
    const solver = p.id === this.solver, end = this.phase === 'result' || this.phase === 'final';
    return { no: this.no, total: this.total, team: this.team, solver: this.solver, givers: this.givers, ok: this.ok,
      word: solver && !end ? undefined : this.word, myClue: this.clues?.[p.id], gave: Object.keys(this.clues || {}),
      // Жауап берушіге өшкен ишараның мәтіні берілмейді
      list: this.phase === 'guess' || this.phase === 'result' ? this.list?.map((c) => (c.dup && solver && !end ? { id: c.id, dup: true } : c)) : undefined,
      guess: end ? this.guess : undefined, good: end ? this.good : undefined, hist: this.phase === 'final' ? this.hist : undefined };
  }
}
module.exports = OneClueRoom;
