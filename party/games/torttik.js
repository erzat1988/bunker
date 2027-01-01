'use strict';
const { DuelRoom } = require('../duel');
const { rnd, err } = require('../util');
const W = 7, H = 6;

// Тор 42 таңбадан тұрады: '.' бос, '0' не '1' — pair ішіндегі ойыншы. 0-жол ең жоғарғысы.
function line(b, c) {
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const l = [c], x0 = c % W, y0 = Math.floor(c / W);
    for (const s of [1, -1]) for (let x = x0 + dx * s, y = y0 + dy * s; x >= 0 && y >= 0 && x < W && y < H && b[y * W + x] === b[c]; x += dx * s, y += dy * s) l.push(y * W + x);
    if (l.length > 3) return l;
  }
  return null;
}
// Кезеңдер: play (жүріс) → result
class FourRoom extends DuelRoom {
  open() { this.round = 0; this.first = this.pair[rnd(2)]; this.victor = null; this.nextRound(); }
  nextRound() {
    if (++this.round > this.settings.rounds) return this.finish();
    if (this.round > 1) this.first = this.foe(this.first);
    this.board = '.'.repeat(W * H); this.last = null; this.win = null; this.ok = {}; this.pass(this.first);
  }
  pass(id) { this.turn = id; this.setPhase('play', this.settings.time); }
  expire() { if (this.phase === 'play') this.skip(); else this.nextRound(); }
  check() { if (this.phase === 'result' && this.ready(this.active(), (p) => this.ok[p.id])) this.nextRound(); }
  play(p, m) {
    if (m.type === 'ok' && this.phase === 'result') { this.ok[p.id] = true; return; }
    if (m.type !== 'drop' || this.phase !== 'play' || this.turn !== p.id) return false;
    const x = m.col; if (!Number.isInteger(x) || x < 0 || x >= W || this.board[x] !== '.') throw err('Бұл баған толып қалды');
    let y = H - 1; while (this.board[y * W + x] !== '.') y--;
    const c = y * W + x; this.idle = 0; this.last = c;
    this.board = this.board.slice(0, c) + this.pair.indexOf(p.id) + this.board.slice(c + 1);
    this.win = line(this.board, c);
    if (this.win) p.score += 1;
    if (this.win || !this.board.includes('.')) { this.winner = this.win ? p.id : null; this.ok = {}; this.setPhase('result', 20); } else this.pass(this.foe(p.id));
  }
  gview() { return { pair: this.pair, round: this.round, rounds: this.settings.rounds, board: this.board, last: this.last, win: this.win, winner: this.winner, turn: this.turn, ok: this.ok, walk: this.walk, victor: this.victor }; }
}
module.exports = Object.assign(FourRoom, { line });
