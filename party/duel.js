'use strict';
const { PartyRoom } = require('./room');
// Екі адамдық ойындар: кезек, үш рет қатарынан жүрмей қалу және қарсыластың шығып кетуі
class DuelRoom extends PartyRoom {
  begin(list) { this.pair = list.map((p) => p.id); this.idle = 0; this.walk = null; this.open(list); }
  foe(id) { return this.pair[0] === id ? this.pair[1] : this.pair[0]; }
  // Уақыты біткен адамның кезегі өтеді
  skip() { if (++this.idle >= 3) this.finish(); else this.pass(this.foe(this.turn)); }
  finish() {
    const gone = this.players.find((p) => p.inGame && p.left);
    if (gone) { this.walk = gone.name; this.victor = this.foe(gone.id); }
    super.finish();
  }
}
module.exports = { DuelRoom };
