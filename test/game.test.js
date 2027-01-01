'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../content');
const { Room, planFor, capacityFor, TYPE_KEYS } = require('../game');

const make = (n) => {
  const r = new Room('1000');
  for (let i = 0; i < n; i++) { const p = r.join('Ойыншы ' + i); r.setOnline(p, true); }
  return r;
};

test('орын саны мен шығу жоспары 3–16 адамға сәйкес', () => {
  for (let n = 3; n <= 16; n++) {
    const plan = planFor(n);
    assert.equal(plan.reduce((a, b) => a + b), n - capacityFor(n));
    assert.equal(plan[0], 0);
    for (const t of TYPE_KEYS) if (t !== 'bio') assert.ok(C[t].length >= 16 + 4, t);
  }
});

test('3–16 адаммен толық ойын аяқталады, жасырын карта ағып кетпейді', () => {
  for (let n = 3; n <= 16; n++) for (let k = 0; k < 25; k++) {
    const r = make(n);
    r.act(r.players[0], { type: 'start' });
    for (const t of TYPE_KEYS) if (t !== 'bio') assert.equal(new Set(r.players.map((p) => p.cards[t].text)).size, n);
    let guard = 0;
    while (r.phase !== 'final') {
      assert.ok(guard++ < 2000);
      for (const p of r.players) {
        const v = r.view(p);
        for (const o of v.players) if (o.id !== p.id) for (const t of TYPE_KEYS) assert.equal(o.cards[t], r.get(o.id).cards[t].open ? r.get(o.id).cards[t].text : null);
        assert.ok(!JSON.stringify(v).includes(r.players.find((x) => x !== p).token));
      }
      if (['speak', 'discuss'].includes(r.phase) && Math.random() < 0.2) {
        const p = r.alive()[Math.floor(Math.random() * r.alive().length)];
        const t = r.alive().find((x) => x !== p);
        try { r.act(p, { type: 'special', id: t.id }); } catch (e) { if (!e.user) throw e; }
      }
      if (r.phase === 'speak') {
        const p = r.get(r.speaker);
        if (Math.random() < 0.3) { r.expire(); continue; }
        if (!r.opened) r.act(p, { type: 'open', card: r.round === 1 && !p.cards.prof.open ? 'prof' : r.hidden(p)[0] });
        r.act(p, { type: 'done' });
      } else if (r.phase === 'vote') {
        for (const p of r.alive()) {
          if (r.phase !== 'vote') break;
          const c = r.candidates.filter((id) => id !== p.id);
          r.act(p, { type: 'vote', id: c[Math.floor(Math.random() * c.length)] });
        }
      } else r.expire();
    }
    assert.equal(r.alive().length, capacityFor(n));
    assert.ok(r.report.chance >= 3 && r.report.chance <= 95);
    r.act(r.players[0], { type: 'again' });
    assert.equal(r.phase, 'lobby');
    r.destroy();
  }
});

test('ойыншылар ортада кетсе де ойын аяқталады', () => {
  for (let k = 0; k < 300; k++) {
    const r = make(8);
    r.act(r.players[0], { type: 'start' });
    let guard = 0;
    while (r.phase !== 'final') {
      assert.ok(guard++ < 500);
      const roll = Math.random(), p = r.alive()[Math.floor(Math.random() * r.alive().length)];
      if (roll < 0.05) r.act(p, { type: 'leave' });
      else if (roll < 0.15) r.setOnline(p, !p.online);
      else r.expire();
    }
    assert.ok(r.alive().length <= 4);
    r.destroy();
  }
});

test('ережелер: ерте бастау, бөтен кезек, өзіне дауыс', () => {
  const r = make(2);
  assert.throws(() => r.act(r.players[0], { type: 'start' }), /Кемінде 3/);
  r.setOnline(r.join('Үшінші'), true);
  assert.throws(() => r.act(r.players[1], { type: 'start' }), /жүргізуші/);
  r.act(r.players[0], { type: 'start' });
  assert.equal(r.phase, 'intro');
  r.act(r.players[0], { type: 'skip', step: r.step() });
  assert.equal(r.phase, 'deal');
  r.expire();
  const other = r.players.find((p) => p.id !== r.speaker);
  assert.throws(() => r.act(other, { type: 'open', card: 'prof' }), /кезегің/);
  assert.throws(() => r.act(r.get(r.speaker), { type: 'open', card: 'bag' }), /мамандығын/);
  r.startVote();
  assert.throws(() => r.act(other, { type: 'vote', id: other.id }));
  r.destroy();
});

test('лоббиден кеткен адам саннан шығады, жүргізуші ауысады', () => {
  const r = make(5);
  const [a, b] = r.players;
  r.setOnline(a, false);
  assert.equal(r.view(b).online, 4);
  r.sweep(Date.now() + 30000);
  assert.equal(r.players.length, 4);
  assert.equal(r.hostId, b.id);
});

test('үш адамда екі орын; жабық бөлмеге бөтен адам кірмейді, ойыншы қайта қосыла алады', () => {
  assert.equal(capacityFor(3), 2);
  assert.deepEqual(planFor(3), [0, 0, 0, 0, 1]);
  const r = make(3);
  assert.throws(() => r.act(r.players[1], { type: 'lock', on: true }), /жүргізуші/);
  r.act(r.players[0], { type: 'lock', on: true });
  assert.throws(() => r.join('Бөтен'), /жабық/);
  const p = r.players[2];
  r.setOnline(p, false);
  r.sweep(Date.now() + 60000);
  assert.ok(r.byToken(p.token));
  r.act(r.players[0], { type: 'lock', on: false });
  assert.ok(r.join('Бөтен'));
});

test('ереже бір рет түсіндіріледі, өшіруге болады', () => {
  const r = make(4);
  r.act(r.players[0], { type: 'settings', intro: 'off' });
  r.act(r.players[0], { type: 'start' });
  assert.equal(r.phase, 'deal');
  r.finish();
  r.settings.intro = 'host';
  r.act(r.players[0], { type: 'again' });
  assert.equal(r.settings.intro, 'off');
  r.destroy();
});
