'use strict';
// «Глобус»: бір адамдық ойын. Сұрақты да, жауапты да, ұпайды да сервер жүргізеді, жалпы рейтинг дискіде сақталады.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { shuffle, err, clean } = require('./util');
const { COUNTRIES } = require('./countries');
const POINTS = { 1: 10, 2: 20, 3: 30 }, PER_TIER = 5, TOP = 50, MAX_PLAYERS = 20000, HOUR = 36e5;
const dataDir = () => process.env.DATA_DIR || (fs.existsSync('/data') ? '/data' : path.join(__dirname, '..', 'data'));

class Globus {
  constructor(file) {
    this.file = file; this.games = new Map(); this.players = new Map(); this.sorted = null; this.timer = null;
    let raw = null;
    try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (raw) try { for (const p of JSON.parse(raw).players) this.players.set(p.token, p); } catch (e) {
      console.error('Глобус рейтингі оқылмады, көшірмесі сақталды:', e.message); fs.copyFileSync(file, `${file}.bad-${Date.now()}`);
    }
  }
  save() {
    clearTimeout(this.timer); this.timer = null;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file + '.tmp', JSON.stringify({ players: [...this.players.values()] })); fs.renameSync(this.file + '.tmp', this.file);
    } catch (e) { console.error('Глобус рейтингі сақталмады:', e.message); }
  }
  touch() { this.sorted = null; this.timer ||= setTimeout(() => this.save(), 1000); }
  flush() { if (this.timer) this.save(); }

  start(m, now = Date.now()) {
    const name = clean(m.name, 16);
    if (name.length < 2) throw err('Атыңды жаз');
    for (const [k, g] of this.games) if (now - g.at > HOUR) this.games.delete(k);
    if (this.games.size >= 5000) throw err('Сервер бос емес, кейінірек көріңіз');
    const old = this.players.get(String(m.token || ''));
    const p = old && old.name.toLowerCase() === name.toLowerCase() ? old : { id: crypto.randomBytes(4).toString('hex'), token: crypto.randomBytes(16).toString('hex'), name, total: 0, games: 0, best: 0, at: now };
    const ids = [...COUNTRIES.keys()], list = [1, 2, 3].flatMap((t) => shuffle(ids.filter((i) => COUNTRIES.get(i).tier === t)).slice(0, PER_TIER));
    const game = crypto.randomBytes(12).toString('hex');
    this.games.set(game, { p, list, n: 0, score: 0, right: 0, last: null, at: now });
    return { game, token: p.token, count: list.length, ask: this.ask(list, 0) };
  }
  ask(list, n) { const c = COUNTRIES.get(list[n]); return { n, name: c.name, points: POINTS[c.tier] }; }

  answer(m, now = Date.now()) {
    const g = this.games.get(String(m.game || ''));
    if (!g) throw err('Бұл ойын аяқталған. Қайта баста');
    if (g.last && m.n === g.n - 1) return g.last; // желі үзіліп, сұрау қайта келсе, ұпай екі рет қосылмайды
    if (m.n !== g.n || g.n >= g.list.length) throw err('Бұл сұраққа жауап берілген');
    if (m.pick !== null && !COUNTRIES.has(m.pick)) throw err('Мұндай ел жоқ');
    const id = g.list[g.n], ok = m.pick === id, p = (g.p = this.players.get(g.p.token) || g.p), points = ok ? POINTS[COUNTRIES.get(id).tier] : 0;
    g.n++; g.at = now; g.score += points; if (ok) g.right++;
    const done = g.n === g.list.length;
    // Ұпай әр жауаптан кейін бірден жазылады: ойынды тастап кетсе де жоғалмайды
    p.total += points; p.best = Math.max(p.best, g.score); if (done) p.games++; if (points) p.at = now;
    if (p.total) { this.players.set(p.token, p); this.trim(); this.touch(); }
    return (g.last = { ok, id, name: COUNTRIES.get(id).name, picked: m.pick && COUNTRIES.get(m.pick).name, points, score: g.score, right: g.right, done, ask: done ? null : this.ask(g.list, g.n), ...(done ? this.top(p.token) : {}) });
  }
  ranking() { return (this.sorted ||= [...this.players.values()].sort((a, b) => b.total - a.total || b.best - a.best || a.at - b.at)); }
  trim() { if (this.players.size > MAX_PLAYERS) { this.sorted = null; this.players.delete(this.ranking().at(-1).token); this.sorted = null; } }
  top(token) {
    const all = this.ranking(), row = (p, i) => ({ place: i + 1, id: p.id, name: p.name, total: p.total, best: p.best }), i = token ? all.findIndex((p) => p.token === token) : -1;
    return { top: all.slice(0, TOP).map(row), me: i < 0 ? null : row(all[i], i), all: all.length };
  }
  playing(now = Date.now()) { return [...this.games.values()].filter((g) => g.n < g.list.length && now - g.at < 2 * 60e3).length; }
}
module.exports = { Globus, dataDir };
