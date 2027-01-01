'use strict';
const crypto = require('crypto');
const META = require('../public/party/meta');
const { err, clean, shuffle } = require('./util');

// Ортақ бөлме: ойыншылар, жүргізуші, таймер, чат. Әр ойын осыдан мұраланып, мыналарды жазады:
// begin(), expire(), play(p, m), check(), onLeave(p), gview(p).
class PartyRoom {
  constructor(slug, code, io) {
    Object.assign(this, { slug, code, io, meta: META[slug], players: [], hostId: null, locked: false, phase: 'lobby', chat: [], timers: [], deadline: 0, touched: Date.now(), used: {}, seq: 0 });
    this.settings = Object.fromEntries(Object.entries(this.meta.settings).map(([k, s]) => [k, s.def]));
  }

  // ---- ойыншылар ----
  join(name) {
    name = clean(name, 16);
    if (!name) throw err('Атыңды жаз');
    if (this.locked) throw err('Бөлме жабық. Жүргізушіден ашуын сұра');
    if (this.here().length >= this.meta.max) throw err(`Бөлме толы: ең көбі ${this.meta.max} адам`);
    if (this.here().some((p) => p.name.toLowerCase() === name.toLowerCase())) throw err('Мұндай ат бар, басқасын жаз');
    const p = { id: crypto.randomBytes(4).toString('hex'), token: crypto.randomBytes(16).toString('hex'), name, online: false, seen: Date.now(), inGame: false, score: 0, left: false };
    this.players.push(p);
    if (!this.hostId) this.hostId = p.id;
    if (this.running() && this.joinMid) p.inGame = true;
    this.changed();
    return p;
  }
  here() { return this.players.filter((p) => !p.left); }
  byToken(t) { return this.players.find((p) => p.token === t && !p.left); }
  get(id) { return this.players.find((p) => p.id === id); }
  active() { return this.players.filter((p) => p.inGame && !p.left); }
  // Бетін жаңартып жатқан адам бірден «жоқ» деп саналмайды
  present(p) { return !p.left && (p.online || Date.now() - p.seen < 12000); }
  ready(list, done) { const w = list.filter((p) => this.present(p)); return w.length > 0 && w.every(done); }
  running() { return this.phase !== 'lobby' && this.phase !== 'final'; }
  changed() { this.touched = Date.now(); this.io.state(this); }

  setOnline(p, on) { if (p.online !== on) { p.online = on; p.seen = Date.now(); this.changed(); } }
  sweep(now = Date.now()) {
    const gone = (p) => !p.online && now - p.seen > 25000;
    const n = this.players.length, h = this.hostId, ph = this.phase, sq = this.seq;
    this.players = this.players.filter((p) => !(gone(p) && (this.running() ? !p.inGame : this.phase === 'lobby')));
    const host = this.get(this.hostId);
    if (!host || host.left || gone(host)) this.hostId = (this.here().find((p) => p.online) || (host && !host.left ? host : this.here()[0]))?.id || null;
    if (this.running()) this.check();
    if (n !== this.players.length || h !== this.hostId || ph !== this.phase || sq !== this.seq) this.changed();
  }
  remove(p) {
    if (this.phase === 'lobby' || !p.inGame) this.players = this.players.filter((x) => x !== p);
    p.left = true; p.online = false;
    if (this.hostId === p.id) this.hostId = (this.here().find((x) => x.online) || this.here()[0])?.id || null;
    if (this.running() && p.inGame) {
      if (this.active().length < (this.floor || 2)) this.finish();
      else { this.onLeave(p); if (this.running()) this.check(); }
    }
    this.changed();
  }

  // ---- таймер ----
  setPhase(phase, sec) {
    this.timers.forEach(clearTimeout); this.timers = [];
    this.phase = phase; this.seq++; this.span = sec || 0;
    this.deadline = sec ? Date.now() + sec * 1000 : 0;
    if (sec) this.later(sec, () => this.expire());
  }
  later(sec, fn) { const t = setTimeout(() => { fn(); this.changed(); }, sec * 1000); t.unref?.(); this.timers.push(t); }
  destroy() { this.timers.forEach(clearTimeout); }

  // ---- ойын ----
  start() {
    const list = this.here().filter((p) => p.online);
    if (list.length < this.meta.min) throw err(`Кемінде ${this.meta.min} ойыншы керек`);
    this.players = list; this.chat = [];
    for (const p of list) Object.assign(p, { inGame: true, score: 0 });
    this.begin(list);
  }
  finish() { this.setPhase('final'); }
  // Тізімнен бұл бөлмеде әлі түспеген элемент
  draw(key, list) {
    let d = this.used[key];
    if (!d || !d.length) d = this.used[key] = shuffle(list);
    return d.pop();
  }
  say(p, text, extra) {
    const now = Date.now();
    p.said = (p.said || []).filter((t) => now - t < 4000);
    if (p.said.length >= 6) throw err('Сәл баяулат');
    p.said.push(now);
    this.note({ from: p.id, name: p.name, text, ...extra });
  }
  note(m) { this.chat.push({ n: ++this.msg || (this.msg = 1), ...m }); if (this.chat.length > 80) this.chat.shift(); }

  act(p, m) {
    const host = p.id === this.hostId, onlyHost = () => { if (!host) throw err('Мұны тек жүргізуші жасай алады'); };
    switch (m.type) {
      case 'leave': return this.remove(p);
      case 'kick': { onlyHost(); const x = this.get(m.id); if (x && x !== p && !x.left) this.remove(x); return; }
      case 'lock': onlyHost(); this.locked = !this.locked; break;
      case 'set': {
        onlyHost();
        const s = Object.hasOwn(this.meta.settings, m.key) && this.meta.settings[m.key], v = Number(m.value);
        if (this.phase !== 'lobby' || !s || !s.opts.some((o) => o[0] === v)) throw err('Бұл баптау жарамайды');
        this.settings[m.key] = v; break;
      }
      case 'start': onlyHost(); if (this.phase !== 'lobby') return; this.start(); break;
      case 'end': onlyHost(); if (this.running()) this.finish(); break;
      case 'again':
        onlyHost(); if (this.phase !== 'final') return;
        this.players = this.here(); this.players.forEach((x) => { x.inGame = false; x.score = 0; }); this.chat = []; this.setPhase('lobby'); break;
      default:
        if (!this.running()) return;
        if (!p.inGame) throw err('Бұл ойынды бақылап отырсың, келесісіне қосыласың');
        // Кешіккен сұрау келесі кезеңге түсіп кетпейді
        if (m.seq !== undefined && m.seq !== this.seq) return;
        if (this.play(p, m, host) === false) return;
        if (this.running()) this.check();
    }
    this.changed();
  }
  check() {}
  onLeave() {}

  view(p) {
    return {
      slug: this.slug, code: this.code, me: p.id, host: this.hostId, locked: this.locked, phase: this.phase, seq: this.seq, span: this.span,
      left: this.deadline ? Math.max(0, this.deadline - Date.now()) : null, settings: this.settings, watching: !p.inGame,
      players: this.players.filter((x) => !x.left || this.phase === 'final').map((x) => ({ id: x.id, name: x.name, online: x.online, inGame: x.inGame, score: x.score })),
      chat: this.chat.filter((c) => !c.only || c.only.includes(p.id)).map(({ only, ...c }) => c),
      g: this.phase === 'lobby' ? null : this.gview(p),
    };
  }
}
module.exports = { PartyRoom };
