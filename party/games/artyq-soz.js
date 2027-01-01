'use strict';
const { PartyRoom } = require('../room');
const { PAIRS } = require('../words');
const { rnd, shuffle, err, clean, mentions } = require('../util');

// Кезеңдер: word (сөзді көру) → clue (ишара, кезекпен) → talk (талқылау) → vote → result
class OddRoom extends PartyRoom {
  get floor() { return 3; }
  begin() { this.round = 0; this.nextRound(); }
  nextRound() {
    if (++this.round > this.settings.rounds) return this.finish();
    const list = this.active().filter((p) => this.present(p));
    if (list.length < 3) return this.finish();
    const pair = shuffle(this.draw('pair', PAIRS));
    this.order = shuffle(list.map((p) => p.id));
    this.odd = this.order[rnd(this.order.length)];
    this.words = { common: pair[0], odd: pair[1] };
    this.clues = []; this.votes = {}; this.ok = {}; this.turn = -1; this.lap = 1; this.res = null; this.chat = [];
    this.setPhase('word', 20);
  }
  nextClue() {
    for (;;) {
      if (++this.turn >= this.order.length) { if (++this.lap > this.settings.laps) { this.ok = {}; return this.setPhase('talk', this.settings.talk); } this.turn = 0; }
      const p = this.get(this.order[this.turn]);
      if (p && this.present(p)) break;
      if (!this.order.some((id) => this.get(id) && this.present(this.get(id)))) return this.finish();
    }
    this.setPhase('clue', 45);
  }
  seated() { return this.order.map((id) => this.get(id)).filter((p) => p && !p.left); }
  tally() {
    const c = {}; for (const v of Object.values(this.votes)) c[v] = (c[v] || 0) + 1;
    const top = Math.max(0, ...Object.values(c)), lead = Object.keys(c).filter((k) => c[k] === top);
    const found = lead.length === 1 && lead[0] === this.odd;
    if (found) this.seated().forEach((p) => { if (p.id !== this.odd) p.score += 1; });
    else if (this.get(this.odd)) this.get(this.odd).score += 2;
    this.res = { odd: this.odd, oddName: this.get(this.odd)?.name, found, picked: lead.length === 1 ? lead[0] : null, votes: this.votes, ...{ common: this.words.common, other: this.words.odd } };
    this.ok = {}; this.setPhase('result', 25);
  }
  expire() {
    if (this.phase === 'word') this.nextClue();
    else if (this.phase === 'clue') { this.clues.push({ id: this.order[this.turn], text: null }); this.nextClue(); }
    else if (this.phase === 'talk') this.setPhase('vote', 40);
    else if (this.phase === 'vote') this.tally();
    else this.nextRound();
  }
  check() {
    if (['word', 'talk', 'result'].includes(this.phase) && this.ready(this.seated(), (p) => this.ok[p.id])) this.expire();
    else if (this.phase === 'vote' && this.ready(this.seated(), (p) => this.votes[p.id])) this.tally();
  }
  onLeave(p) {
    if (p.id === this.odd && this.phase !== 'result') {
      this.res = { odd: p.id, oddName: p.name, gone: true, votes: {}, common: this.words.common, other: this.words.odd };
      this.ok = {}; return this.setPhase('result', 15);
    }
    for (const k of Object.keys(this.votes)) if (k === p.id || this.votes[k] === p.id) delete this.votes[k];
    if (this.phase === 'clue' && this.order[this.turn] === p.id) this.nextClue();
  }
  play(p, m, host) {
    if (!this.order.includes(p.id)) throw err('Келесі сөзден бастап қосыласың');
    if (m.type === 'ok' && ['word', 'talk', 'result'].includes(this.phase)) this.ok[p.id] = true;
    else if (m.type === 'next' && host && ['talk', 'result'].includes(this.phase)) this.expire();
    else if (m.type === 'clue' && this.phase === 'clue' && this.order[this.turn] === p.id) {
      const text = m.aloud ? '' : clean(m.text, 60), w = p.id === this.odd ? this.words.odd : this.words.common;
      if (!m.aloud && !text) throw err('Ишараңды жаз');
      if (mentions(text, w)) throw err('Сөздің өзін айтуға болмайды');
      this.clues.push({ id: p.id, text, aloud: !!m.aloud }); this.nextClue();
    } else if (m.type === 'vote' && this.phase === 'vote') {
      if (m.id === p.id || !this.seated().some((x) => x.id === m.id)) throw err('Бұл адамға дауыс беруге болмайды');
      this.votes[p.id] = m.id;
    } else if (m.type === 'chat' && ['talk', 'vote', 'result'].includes(this.phase)) {
      const t = clean(m.text, 160); if (!t) return false; this.say(p, t);
    } else return false;
  }
  gview(p) {
    return {
      round: this.round, rounds: this.settings.rounds, order: this.order, turn: this.phase === 'clue' ? this.order[this.turn] : undefined,
      word: this.order?.includes(p.id) ? (p.id === this.odd ? this.words.odd : this.words.common) : undefined,
      clues: this.clues, ok: this.ok, voted: Object.keys(this.votes || {}), myVote: this.votes?.[p.id], res: this.phase === 'result' || this.phase === 'final' ? this.res : undefined,
    };
  }
}
module.exports = OddRoom;
