'use strict';
const { PartyRoom } = require('../room');
const { DRAW } = require('../words');
const { rnd, shuffle, err, clean, fold, near, mentions, Canvas } = require('../util');

// Кезеңдер: choose (сөз таңдау) → draw (салу) → reveal (жауап)
class DrawRoom extends PartyRoom {
  get joinMid() { return true; }
  begin() { this.lap = 0; this.queue = []; this.canvas = new Canvas(); this.nextTurn(); }
  nextTurn() {
    let p;
    do {
      if (!this.queue.length) {
        if (++this.lap > this.settings.laps) return this.finish();
        this.queue = shuffle(this.active().map((x) => x.id));
      }
      p = this.get(this.queue.shift());
    } while (!p || !this.present(p));
    this.drawer = p.id; this.word = null; this.got = {}; this.open = []; this.canvas = new Canvas();
    this.options = [0, 1, 2].map(() => this.draw('word', DRAW));
    this.setPhase('choose', 15);
    this.io.canvas(this);
  }
  choose(w) {
    this.word = w; this.options = null;
    this.setPhase('draw', this.settings.time);
    const letters = [...w].map((c, i) => (c === ' ' ? -1 : i)).filter((i) => i >= 0);
    const hints = shuffle(letters).slice(0, letters.length < 4 ? 1 : 2);
    hints.forEach((i, k) => this.later(this.settings.time * (k ? 0.75 : 0.5), () => this.open.push(i)));
  }
  reveal() {
    const n = Object.keys(this.got).length, total = this.active().filter((p) => p.id !== this.drawer && (this.present(p) || this.got[p.id])).length;
    const d = this.get(this.drawer);
    if (d && n) { this.got[d.id] = Math.round(80 * n / Math.max(total, n)); d.score += this.got[d.id]; }
    this.setPhase('reveal', 7);
  }
  expire() {
    if (this.phase === 'choose') this.choose(this.options[rnd(3)]);
    else if (this.phase === 'draw') this.reveal();
    else this.nextTurn();
  }
  check() {
    if (this.phase === 'draw' && this.ready(this.active().filter((p) => p.id !== this.drawer), (p) => this.got[p.id])) this.reveal();
  }
  onLeave(p) {
    if (p.id !== this.drawer) return;
    if (this.phase === 'choose') this.nextTurn(); else if (this.phase === 'draw') this.reveal();
  }
  play(p, m) {
    if (m.type === 'choose' && this.phase === 'choose' && p.id === this.drawer) {
      if (!this.options.includes(m.word)) throw err('Сөзді тізімнен таңда');
      return this.choose(m.word);
    }
    if (m.type === 'ops') { // тірі сурет: күйді қайта таратпай, тек сызықтарды жіберу
      if (this.phase === 'draw' && p.id === this.drawer && Array.isArray(m.ops)) {
        const ok = m.ops.slice(0, 500).filter((o) => this.canvas.apply(o));
        if (ok.length) this.io.ops(this, ok, p);
      }
      return false;
    }
    if (m.type !== 'chat') return false;
    const text = clean(m.text, 80);
    if (!text) return false;
    if (this.phase === 'draw') {
      if (p.id === this.drawer) throw err('Суретші чатқа жаза алмайды');
      const a = fold(text), w = fold(this.word);
      const know = [this.drawer, ...Object.keys(this.got)];
      if (this.got[p.id]) return this.say(p, text, { only: know, soft: true });
      if (a === w) {
        const left = Math.max(0, this.deadline - Date.now()) / (this.span * 1000);
        this.got[p.id] = 50 + Math.round(50 * left); p.score += this.got[p.id];
        return this.note({ sys: true, good: true, text: `${p.name} тапты` });
      }
      if (w.length > 3 && near(a, w)) return this.say(p, text, { only: [p.id], close: true });
      // Сөз сөйлем ішінде айтылса, басқаларға көрінбейді
      if (mentions(text, this.word)) return this.say(p, text, { only: [p.id], close: true });
    }
    this.say(p, text);
  }
  gview(p) {
    const know = p.id === this.drawer || this.got?.[p.id] || this.phase === 'reveal';
    return {
      lap: this.lap, laps: this.settings.laps, drawer: this.drawer, got: this.got,
      options: this.phase === 'choose' && p.id === this.drawer ? this.options : undefined,
      word: this.word && know ? this.word : undefined,
      mask: this.word && !know ? [...this.word].map((c, i) => (c === ' ' ? ' ' : this.open.includes(i) ? c : '_')) : undefined,
    };
  }
}
module.exports = DrawRoom;
