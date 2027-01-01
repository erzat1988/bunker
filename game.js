'use strict';
const crypto = require('crypto');
const C = require('./content');
const { INTRO_TOTAL } = require('./public/intro');

const TYPE_KEYS = Object.keys(C.TYPES);
const ROUNDS = 5;
const MIN = 3;
const MAX = 16;
const DEAL = 11; // карта тарату анимациясының ұзақтығы, секунд
const rnd = (n) => crypto.randomInt(n);
const pick = (a) => a[rnd(a.length)];
const shuffle = (a) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const err = (m) => { const e = new Error(m); e.user = true; return e; };

// 3 адамда 2 орын: екеу қалғанда дауыс әрқашан тең түсер еді, сондықтан бір-ақ адам шығады.
const capacityFor = (n) => (n === 3 ? 2 : Math.floor(n / 2));
// Әр айналымда неше адам шығады: соңғы айналымдарға көбірек, 1-айналымда ешкім шықпайды.
function planFor(n) {
  const plan = Array(ROUNDS).fill(0);
  let left = n - capacityFor(n);
  for (let i = ROUNDS - 1; left > 0; i = i > 1 ? i - 1 : ROUNDS - 1) { plan[i]++; left--; }
  return plan;
}

class Room {
  constructor(code, onChange) {
    this.code = code;
    this.onChange = onChange || (() => {});
    this.players = [];
    this.hostId = null;
    this.settings = { speak: 60, discuss: 120, intro: 'all' };
    this.locked = false;
    this.phase = 'lobby';
    this.log = [];
    this.touched = Date.now();
    this.timer = null;
    this.deadline = 0;
  }

  // ---- ойыншылар ----
  join(name) {
    name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16);
    if (!name) throw err('Атыңды жаз');
    if (this.locked) throw err('Бөлме жабық. Жүргізушіден ашуын сұра');
    if (this.players.length >= MAX) throw err(`Бөлме толы: ең көбі ${MAX} адам`);
    if (this.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw err('Мұндай ат бар, басқасын жаз');
    const p = {
      id: crypto.randomBytes(4).toString('hex'), token: crypto.randomBytes(16).toString('hex'),
      name, online: false, seen: Date.now(), inGame: false, alive: false,
    };
    this.players.push(p);
    if (!this.hostId) this.hostId = p.id;
    this.changed();
    return p;
  }
  byToken(t) { return this.players.find((p) => p.token === t); }
  get(id) { return this.players.find((p) => p.id === id); }
  alive() { return this.players.filter((p) => p.inGame && p.alive); }
  say(text) { this.log.push(text); if (this.log.length > 60) this.log.shift(); }
  changed() { this.touched = Date.now(); this.onChange(this); }

  setOnline(p, on) {
    if (p.online === on) return;
    p.online = on; p.seen = Date.now();
    if (!on && this.phase === 'vote' && this.checkVotes()) return;
    this.changed();
  }
  // Кеткендерді тазалау және жүргізушіні ауыстыру (server.js әр 5 секунд сайын шақырады)
  sweep(now = Date.now()) {
    let dirty = false;
    const gone = (p, ms) => !p.online && now - p.seen > ms;
    const before = this.players.length;
    this.players = this.players.filter((p) => !(gone(p, 25000) && ((this.phase === 'lobby' && !this.locked) || (this.phase !== 'lobby' && !p.inGame))));
    if (this.players.length !== before) dirty = true;
    const host = this.get(this.hostId);
    if (!host || gone(host, 25000)) {
      const next = this.players.find((p) => p.online);
      if (next) { this.hostId = next.id; dirty = true; } else if (!host) this.hostId = this.players[0]?.id || null;
    }
    if (dirty) this.changed();
  }
  remove(p) {
    if (this.phase !== 'lobby' && p.inGame && p.alive && this.phase !== 'final') {
      this.eliminate(p, `${p.name} ойыннан шықты`);
      p.left = true;
      if (this.alive().length <= this.capacity) this.finish();
      else if (this.phase === 'speak' && this.speaker === p.id) this.nextTurn();
      else if (this.phase === 'vote') {
        this.candidates = this.candidates.filter((id) => id !== p.id);
        delete this.votes[p.id];
        for (const k of Object.keys(this.votes)) if (this.votes[k] === p.id) delete this.votes[k];
        if (this.candidates.length < 2) this.startVote(); else this.checkVotes();
      }
    } else if (this.phase === 'lobby' || !p.inGame) {
      this.players = this.players.filter((x) => x !== p);
    }
    if (this.hostId === p.id) this.hostId = (this.players.find((x) => x.online && x !== p) || this.players.find((x) => x !== p))?.id || null;
    this.changed();
  }

  // ---- таймер ----
  setPhase(phase, sec) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.deadline = sec ? Date.now() + sec * 1000 : 0;
    if (sec) { this.timer = setTimeout(() => this.expire(), sec * 1000); this.timer.unref?.(); }
  }
  expire() {
    if (this.phase === 'intro') this.setPhase('deal', DEAL);
    else if (this.phase === 'deal') this.startRound();
    else if (this.phase === 'speak') this.nextTurn();
    else if (this.phase === 'discuss') this.afterDiscuss();
    else if (this.phase === 'vote') this.tally();
    else if (this.phase === 'result') this.afterResult();
    this.changed();
  }
  destroy() { clearTimeout(this.timer); }

  // ---- ойын ----
  start() {
    const list = this.players.filter((p) => p.online);
    if (list.length < MIN) throw err(`Кемінде ${MIN} ойыншы керек`);
    this.players = list;
    const n = list.length;
    this.capacity = capacityFor(n);
    this.plan = planFor(n);
    this.startCount = n;
    this.cat = pick(C.catastrophes);
    this.facts = shuffle(C.bunker).slice(0, ROUNDS);
    this.decks = {};
    for (const t of TYPE_KEYS) if (t !== 'bio') this.decks[t] = shuffle(C[t]);
    const specials = shuffle([...shuffle(C.specials), ...shuffle(C.specials)].slice(0, Math.max(n, C.specials.length)));
    const firstSex = rnd(2);
    const seats = shuffle(list);
    seats.forEach((p, i) => {
      const age = 18 + (rnd(10) < 7 ? rnd(30) : rnd(58));
      const bio = { text: `${(i + firstSex) % 2 ? 'Әйел' : 'Ер адам'}, ${age} жас`, tags: [] };
      p.cards = {};
      for (const t of TYPE_KEYS) p.cards[t] = { ...(t === 'bio' ? bio : this.decks[t].pop()), open: false };
      Object.assign(p, { inGame: true, alive: true, left: false, special: specials[i], used: false, notes: [], last: null, outRound: null, immune: false, double: false, mute: false });
    });
    this.order = seats.map((p) => p.id);
    this.round = 0;
    this.log = [];
    this.report = null;
    this.event = null;
    this.eventN = this.eventN || 0;
    this.say(`Ойын басталды: ${n} адам, бункерде ${this.capacity} орын`);
    if (this.settings.intro === 'off') this.setPhase('deal', DEAL);
    else this.setPhase('intro', INTRO_TOTAL);
    this.changed();
  }
  startRound() {
    this.round++;
    this.toElim = Math.min(this.plan[this.round - 1], this.alive().length - this.capacity);
    this.say(`${this.round}-айналым. Бункер: ${this.facts[this.round - 1].text}`);
    const s = (this.round - 1) % this.order.length;
    const rot = [...this.order.slice(s), ...this.order.slice(0, s)];
    this.queue = rot.filter((id) => this.get(id)?.alive);
    this.speaker = null;
    this.nextTurn();
  }
  hidden(p) { return TYPE_KEYS.filter((t) => !p.cards[t].open); }
  open(p, t) { p.cards[t].open = true; p.last = t; this.say(`${p.name} ашты — ${C.TYPES[t]}: ${p.cards[t].text}`); }
  nextTurn() {
    const cur = this.speaker && this.get(this.speaker);
    if (cur && cur.alive && !this.opened) this.autoOpen(cur);
    let id;
    while ((id = this.queue.shift()) && !this.get(id)?.alive);
    if (!id) { this.speaker = null; this.setPhase('discuss', this.settings.discuss); return; }
    this.speaker = id;
    this.opened = this.hidden(this.get(id)).length === 0;
    this.setPhase('speak', this.get(id).online ? this.settings.speak : 10);
  }
  autoOpen(p) {
    const h = this.hidden(p);
    if (h.length) this.open(p, this.round === 1 && h.includes('prof') ? 'prof' : pick(h));
    this.opened = true;
  }
  afterDiscuss() { if (this.toElim > 0) this.startVote(); else this.endRound(); }
  startVote(candidates) {
    this.revote = !!candidates;
    this.candidates = candidates || this.alive().filter((p) => !p.immune).map((p) => p.id);
    if (this.candidates.length < 2) this.candidates = this.alive().map((p) => p.id);
    this.votes = {};
    this.setPhase('vote', this.revote ? 40 : 60);
  }
  voters() { return this.alive().filter((p) => p.online || this.votes[p.id]); }
  checkVotes() {
    const v = this.voters();
    if (v.length && v.every((p) => this.votes[p.id])) { this.tally(); this.changed(); return true; }
    return false;
  }
  tally() {
    const count = Object.fromEntries(this.candidates.map((id) => [id, 0]));
    for (const [from, to] of Object.entries(this.votes)) {
      const p = this.get(from);
      if (to in count) count[to] += p.mute ? 0 : p.double ? 2 : 1;
    }
    const max = Math.max(...Object.values(count));
    const top = this.candidates.filter((id) => count[id] === max);
    this.result = { count, votes: { ...this.votes }, tie: false, lot: false, out: null };
    if (top.length > 1 && !this.revote) {
      this.result.tie = true;
      this.tied = top;
      this.say('Дауыс тең бөлінді, қайта дауыс беріледі');
    } else {
      const out = this.get(pick(top));
      this.result.lot = top.length > 1;
      this.result.out = out.id;
      this.tied = null;
      this.eliminate(out, `${out.name} бункерге кірмеді${top.length > 1 ? ' (жеребе шешті)' : ''}`);
      this.toElim--;
      for (const p of this.players) p.immune = p.double = p.mute = false;
    }
    this.setPhase('result', 12);
  }
  eliminate(p, text) {
    p.alive = false;
    p.outRound = this.round;
    for (const t of TYPE_KEYS) p.cards[t].open = true;
    this.say(text);
  }
  afterResult() {
    if (this.alive().length <= this.capacity) return this.finish();
    if (this.tied) {
      const t = this.tied.filter((id) => this.get(id)?.alive);
      this.tied = null;
      return this.startVote(t.length > 1 ? t : undefined);
    }
    if (this.toElim > 0) return this.startVote();
    this.endRound();
  }
  endRound() { if (this.round >= ROUNDS || this.alive().length <= this.capacity) this.finish(); else this.startRound(); }

  finish() {
    const team = this.alive();
    for (const p of team) for (const t of TYPE_KEYS) p.cards[t].open = true;
    const has = (tag) => {
      const src = [];
      for (const p of team) for (const t of TYPE_KEYS) if (p.cards[t].tags.includes(tag)) src.push(`${p.name} (${p.cards[t].text})`);
      for (const f of this.facts) if (f.tags.includes(tag)) src.push(`бункер (${f.text})`);
      return src;
    };
    let got = 0, total = 0;
    const checks = Object.entries(C.CHECKS).map(([k, [title, yes, no]]) => {
      const src = has(k);
      const vital = this.cat.needs.includes(k), w = vital ? 2 : 1;
      total += w; if (src.length) got += w;
      return { title, ok: src.length > 0, vital, text: src.length ? yes : no, src: src.slice(0, 3) };
    });
    let chance = Math.round((got / total) * 90) + 5;
    const ill = team.filter((p) => p.cards.health.tags.includes('ill'));
    const noMed = ill.length && !checks[0].ok;
    if (noMed) chance -= 15;
    chance = Math.max(3, chance);
    this.report = {
      chance, checks, ill: noMed ? ill.map((p) => p.name) : [],
      verdict: chance >= 80 ? 'Бұл топ аман қалады' : chance >= 50 ? 'Қиын болады, бірақ үміт бар' : 'Бұл топтың аман қалуы екіталай',
    };
    this.say('Бункердің есігі жабылды');
    this.setPhase('final');
  }

  // ---- арнайы карта ----
  useSpecial(p, targetId) {
    if (!['speak', 'discuss'].includes(this.phase)) throw err('Арнайы карта тек сөйлеу мен талқылау кезінде қолданылады');
    if (p.used) throw err('Арнайы карта қолданылып қойған');
    const s = p.special;
    const t = s.target ? this.get(targetId) : null;
    if (s.target && (!t || !t.alive || t === p)) throw err('Ойыншыны таңда');
    const reroll = (k) => {
      const open = p.cards[k].open;
      p.cards[k] = { ...this.decks[k].pop(), open };
    };
    const swap = (k) => {
      const a = p.cards[k], b = t.cards[k];
      p.cards[k] = { ...b, open: a.open }; t.cards[k] = { ...a, open: b.open };
    };
    const mix = (k) => {
      const team = this.alive();
      const cards = shuffle(team.map((x) => x.cards[k]));
      const opens = team.map((x) => x.cards[k].open);
      team.forEach((x, i) => { x.cards[k] = { ...cards[i], open: opens[i] }; });
    };
    switch (s.id) {
      case 'reroll_health': reroll('health'); break;
      case 'reroll_prof': reroll('prof'); break;
      case 'swap_bag': swap('bag'); break;
      case 'swap_health': swap('health'); break;
      case 'swap_bio': swap('bio'); break;
      case 'expose': case 'peek': {
        const h = shuffle(this.hidden(t));
        if (!h.length) throw err('Бұл ойыншының жабық картасы жоқ');
        if (s.id === 'peek') h.slice(0, 2).forEach((k) => p.notes.push(`${t.name} — ${C.TYPES[k]}: ${t.cards[k].text}`));
        break;
      }
      case 'immune':
        if (this.alive().filter((x) => !x.immune && x !== p).length < 2) throw err('Қазір қорғаныс қолдануға болмайды');
        p.immune = true; break;
      case 'double': p.double = true; break;
      case 'mute': t.mute = true; break;
      case 'shuffle_bag': mix('bag'); break;
      case 'shuffle_hobby': mix('hobby'); break;
    }
    p.used = true;
    this.event = { n: ++this.eventN, by: p.id, to: t ? t.id : null, title: s.title, text: s.text };
    this.say(`${p.name} арнайы карта қолданды: «${s.title}»${t ? ` → ${t.name}` : ''}`);
    if (s.id === 'expose') {
      this.open(t, pick(this.hidden(t)));
      if (this.speaker === t.id && !this.hidden(t).length) this.opened = true;
    }
  }

  // ---- клиент әрекеттері ----
  act(p, m) {
    const host = p.id === this.hostId;
    const needHost = () => { if (!host) throw err('Мұны тек жүргізуші істей алады'); };
    switch (m.type) {
      case 'ping': return;
      case 'settings': {
        needHost();
        if ([30, 60, 90].includes(m.speak)) this.settings.speak = m.speak;
        if (['all', 'host', 'off'].includes(m.intro)) this.settings.intro = m.intro;
        if ([60, 120, 180, 300].includes(m.discuss)) this.settings.discuss = m.discuss;
        break;
      }
      case 'lock': needHost(); this.locked = !!m.on; break;
      case 'start': needHost(); if (this.phase !== 'lobby') throw err('Ойын басталып кеткен'); return this.start();
      case 'kick': {
        needHost();
        const t = this.get(m.id);
        if (!t || t === p) throw err('Ойыншы табылмады');
        return this.remove(t);
      }
      case 'leave': return this.remove(p);
      case 'open': {
        if (this.phase !== 'speak' || this.speaker !== p.id) throw err('Қазір сенің кезегің емес');
        if (this.opened) throw err('Бұл айналымда картаңды аштың');
        if (!TYPE_KEYS.includes(m.card) || p.cards[m.card].open) throw err('Бұл карта ашық тұр');
        if (this.round === 1 && !p.cards.prof.open && m.card !== 'prof') throw err('1-айналымда бәрі мамандығын ашады');
        this.open(p, m.card); this.opened = true; break;
      }
      case 'done':
        if (this.phase !== 'speak' || this.speaker !== p.id) throw err('Қазір сенің кезегің емес');
        if (!this.opened) throw err('Алдымен бір картаңды аш');
        this.nextTurn(); break;
      case 'skip':
        needHost();
        // step — кеш келген басу келесі кезеңді өткізіп жібермеуі үшін
        if (m.step !== this.step() || !['intro', 'speak', 'discuss', 'result'].includes(this.phase)) return;
        return this.expire();
      case 'vote': {
        if (this.phase !== 'vote' || !p.inGame || !p.alive) throw err('Қазір дауыс бере алмайсың');
        if (m.id === p.id || !this.candidates.includes(m.id)) throw err('Бұл ойыншыға дауыс беруге болмайды');
        this.votes[p.id] = m.id;
        if (this.checkVotes()) return;
        break;
      }
      case 'special': if (!p.inGame || !p.alive) throw err('Сен ойыннан шықтың'); this.useSpecial(p, m.id); break;
      case 'again':
        needHost();
        if (this.phase !== 'final') throw err('Ойын әлі аяқталған жоқ');
        this.setPhase('lobby');
        this.settings.intro = 'off'; // бұл топ ережені естіп қойды
        this.players = this.players.filter((x) => !x.left);
        for (const x of this.players) { x.inGame = x.alive = false; if (!x.online) x.seen = Date.now(); }
        this.log = []; break;
      default: throw err('Белгісіз әрекет');
    }
    this.changed();
  }
  step() { return `${this.phase}:${this.round || 0}:${this.speaker || ''}:${this.deadline}`; }

  // Әр ойыншыға тек өзі көруге тиіс дерек жіберіледі
  view(me) {
    const n = this.players.filter((p) => p.online).length;
    const v = {
      code: this.code, phase: this.phase, me: me.id, host: this.hostId, locked: this.locked, settings: this.settings,
      min: MIN, max: MAX, online: n, capacityPreview: capacityFor(n), step: this.step(),
      left: this.deadline ? Math.max(0, this.deadline - Date.now()) : null,
      players: this.players.map((p) => ({ id: p.id, name: p.name, online: p.online, inGame: p.inGame, alive: p.alive })),
      log: this.log.slice(-30),
    };
    if (this.phase === 'lobby') return v;
    Object.assign(v, {
      introTotal: INTRO_TOTAL, types: C.TYPES, round: this.round, rounds: ROUNDS, plan: this.plan, capacity: this.capacity, startCount: this.startCount,
      cat: { name: this.cat.name, text: this.cat.text, months: this.cat.months, left: this.cat.left },
      facts: this.facts.map((f, i) => (i < this.round || this.phase === 'final' ? f.text : null)),
      toElim: this.toElim, speaker: this.speaker, opened: this.opened, order: this.order, event: this.event,
    });
    v.players.forEach((o, i) => {
      const p = this.players[i];
      if (!p.inGame) return;
      o.cards = {};
      for (const t of TYPE_KEYS) o.cards[t] = p.cards[t].open ? p.cards[t].text : null;
      o.last = p.last; o.immune = p.immune; o.outRound = p.outRound; o.used = p.used;
    });
    if (me.inGame) {
      v.mine = {
        cards: Object.fromEntries(TYPE_KEYS.map((t) => [t, { text: me.cards[t].text, open: me.cards[t].open }])),
        special: { ...me.special, used: me.used }, notes: me.notes, double: me.double,
      };
    }
    if (this.phase === 'vote') Object.assign(v, { candidates: this.candidates, revote: this.revote, voted: Object.keys(this.votes), myVote: this.votes[me.id] || null });
    if (this.phase === 'result') v.result = this.result;
    if (this.phase === 'final') v.report = this.report;
    return v;
  }
}

module.exports = { Room, capacityFor, planFor, TYPE_KEYS, MIN, MAX, ROUNDS };
