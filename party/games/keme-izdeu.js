'use strict';
const { DuelRoom } = require('../duel');
const FLEET = require('../../public/party/fleet');
const { rnd, err } = require('../util');

// Кезеңдер: place (кемелерді орналастыру) → fire (кезекпен ату)
// shots: әр ойыншының қарсылас торына жасаған атыстары, 100 таңба: '.' бос, 'm' тимеді, 'h' тиді, 's' батты, 'a' айналасы бос
class ShipsRoom extends DuelRoom {
  open(list) {
    this.victor = null; this.ok = {}; this.last = null;
    for (const p of list) { p.fleet = FLEET.random(); p.shots = '.'.repeat(100); }
    this.setPhase('place', 150);
  }
  pass(id) { this.turn = id; this.setPhase('fire', this.settings.time); }
  expire() { if (this.phase === 'place') this.pass(this.pair[rnd(2)]); else this.skip(); }
  check() { if (this.phase === 'place' && this.pair.every((id) => this.ok[id])) this.expire(); }
  play(p, m) {
    if (m.type === 'fleet' && this.phase === 'place') {
      if (!FLEET.valid(m.fleet)) throw err('Кемелер дұрыс тұрған жоқ');
      p.fleet = m.fleet.map((s) => s.slice()); this.ok[p.id] = !!m.done;
    } else if (m.type === 'fire' && this.phase === 'fire' && this.turn === p.id) {
      const c = m.cell; if (!Number.isInteger(c) || c < 0 || c > 99 || p.shots[c] !== '.') throw err('Басқа ұяшық таңда');
      this.idle = 0;
      const foe = this.get(this.foe(p.id)), s = [...p.shots], at = ([x, y]) => y * 10 + x;
      const ship = foe.fleet.find((f) => FLEET.cells(f).some((q) => at(q) === c));
      s[c] = ship ? 'h' : 'm';
      const sunk = ship && FLEET.cells(ship).every((q) => s[at(q)] === 'h');
      if (sunk) {
        for (const [x, y] of FLEET.cells(ship)) for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < 10 && Y < 10 && s[Y * 10 + X] === '.') s[Y * 10 + X] = 'a'; }
        for (const q of FLEET.cells(ship)) s[at(q)] = 's';
      }
      p.shots = s.join(''); this.last = { by: p.id, cell: c, out: sunk ? 'sunk' : ship ? 'hit' : 'miss' };
      if (foe.fleet.every((f) => s[at(FLEET.cells(f)[0])] === 's')) { this.victor = p.id; p.score = 1; return this.finish(); }
      this.pass(ship ? p.id : foe.id);
    } else return false;
  }
  gview(p) {
    const me = this.pair.includes(p.id) ? p : this.get(this.pair[0]) || p, foe = this.get(this.foe(me.id)), all = this.phase === 'final', own = me === p || all;
    const sunk = (who, shots) => (who?.fleet || []).filter((f) => all || shots[f[1] * 10 + f[0]] === 's');
    return { turn: this.turn, ok: this.ok, last: this.last, victor: this.victor, walk: this.walk, meId: me.id, foeId: foe?.id, foeName: foe?.name,
      fleet: own ? me.fleet : sunk(me, foe?.shots || ''), shots: me.shots, foeShots: foe?.shots, foeFleet: sunk(foe, me.shots || '') };
  }
}
module.exports = ShipsRoom;
