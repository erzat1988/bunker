'use strict';
const { PartyRoom } = require('../room');
const { ROOMS } = require('../words');
const { rnd, shuffle, err, clean, mentions } = require('../util');

// Кезеңдер: role (рөлді көру) → ask (сұрақ) → reply (жауап) → … → vote → result
class SpyRoom extends PartyRoom {
  get floor() { return 3; }
  begin() { this.round = 0; this.nextRound(); }
  nextRound() {
    if (++this.round > this.settings.rounds) return this.finish();
    const list = this.active().filter((p) => this.present(p));
    if (list.length < 3) return this.finish();
    this.order = shuffle(list.map((p) => p.id)); this.spy = this.order[rnd(this.order.length)]; this.place = this.draw('room', ROOMS);
    this.log = []; this.votes = {}; this.ok = {}; this.turn = -1; this.lap = 1; this.cur = null; this.res = null; this.chat = [];
    this.setPhase('role', 20);
  }
  seated() { return this.order.map((id) => this.get(id)).filter((p) => p && !p.left); }
  nextAsk() {
    this.cur = null;
    if (!this.seated().some((p) => this.present(p))) return this.finish();
    let p;
    do { if (++this.turn >= this.order.length) { this.turn = 0; if (++this.lap > this.settings.laps) { this.ok = {}; return this.setPhase('vote', 75); } } p = this.get(this.order[this.turn]); } while (!p || !this.present(p));
    this.cur = { from: p.id }; this.setPhase('ask', 60);
  }
  close(how, guess) { // how: guessed, wrong, caught, missed, gone
    const good = how === 'wrong' || how === 'caught';
    if (good) this.seated().forEach((p) => { if (p.id !== this.spy) p.score += 1; });
    else if (how !== 'gone') this.get(this.spy).score += how === 'guessed' ? 3 : 2;
    this.res = { how, guess, spy: this.spy, spyName: this.get(this.spy)?.name, place: this.place, votes: this.votes };
    this.ok = {}; this.setPhase('result', 25);
  }
  tally() {
    const c = {}; for (const v of Object.values(this.votes)) c[v] = (c[v] || 0) + 1;
    const top = Math.max(0, ...Object.values(c)), lead = Object.keys(c).filter((k) => c[k] === top);
    this.close(lead.length === 1 && lead[0] === this.spy ? 'caught' : 'missed');
  }
  expire() {
    if (this.phase === 'role' || this.phase === 'ask') this.nextAsk();
    else if (this.phase === 'reply') { this.log.push({ ...this.cur, a: null }); this.nextAsk(); }
    else if (this.phase === 'vote') this.tally();
    else this.nextRound();
  }
  check() {
    if (['role', 'result'].includes(this.phase) && this.ready(this.seated(), (p) => this.ok[p.id])) this.expire();
    else if (this.phase === 'vote' && this.ready(this.seated(), (p) => this.votes[p.id])) this.tally();
  }
  onLeave(p) {
    if (p.id === this.spy && this.phase !== 'result') return this.close('gone');
    for (const k of Object.keys(this.votes)) if (k === p.id || this.votes[k] === p.id) delete this.votes[k];
    if (this.cur && (this.cur.from === p.id || this.cur.to === p.id)) this.nextAsk();
  }
  play(p, m) {
    if (!this.order.includes(p.id)) throw err('Келесі орыннан бастап қосыласың');
    const talk = ['ask', 'reply', 'vote'].includes(this.phase);
    const text = (max) => { const t = m.aloud ? '' : clean(m.text, max); if (!m.aloud && !t) throw err('Алдымен жаз'); if (p.id !== this.spy && mentions(t, this.place)) throw err('Орынның атын айтуға болмайды'); return t; };
    if (m.type === 'ok' && ['role', 'result'].includes(this.phase)) this.ok[p.id] = true;
    else if (m.type === 'ask' && this.phase === 'ask' && this.cur.from === p.id) {
      const to = this.seated().find((x) => x.id === m.to && x !== p); if (!to) throw err('Кімнен сұрайтыныңды таңда');
      Object.assign(this.cur, { to: to.id, q: text(140), qa: !!m.aloud }); this.setPhase('reply', 60);
    } else if (m.type === 'reply' && this.phase === 'reply' && this.cur.to === p.id) {
      this.log.push({ ...this.cur, a: text(140), aa: !!m.aloud }); this.nextAsk();
    } else if (m.type === 'guess' && talk && p.id === this.spy) {
      if (!ROOMS.includes(m.place)) throw err('Орынды тізімнен таңда');
      this.close(m.place === this.place ? 'guessed' : 'wrong', m.place);
    } else if (m.type === 'vote' && this.phase === 'vote') {
      if (m.id === p.id || !this.seated().some((x) => x.id === m.id)) throw err('Бұл адамға дауыс беруге болмайды');
      this.votes[p.id] = m.id;
    } else if (m.type === 'chat' && ['vote', 'result'].includes(this.phase)) { const t = clean(m.text, 160); if (!t) return false; this.say(p, t); } else return false;
  }
  gview(p) {
    const inn = this.order?.includes(p.id);
    return { round: this.round, rounds: this.settings.rounds, order: this.order, cur: this.cur, log: this.log, ok: this.ok, all: ROOMS,
      spy: inn && p.id === this.spy, place: inn && p.id !== this.spy ? this.place : undefined,
      voted: Object.keys(this.votes || {}), myVote: this.votes?.[p.id], res: this.phase === 'result' ? this.res : undefined };
  }
}
module.exports = SpyRoom;
