'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Globus } = require('../party/globus');
const { COUNTRIES } = require('../party/countries');
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'globus-')), 'globus.json');
const idOf = (name) => [...COUNTRIES].find(([, c]) => c.name === name)[0];
function play(g, s, wrong = 0) {
  let ask = s.ask, r;
  for (let i = 0; ask; i++) { const id = idOf(ask.name); r = g.answer({ game: s.game, n: ask.n, pick: i < wrong ? (id === 'KZ' ? 'RU' : 'KZ') : id }); ask = r.ask; }
  return r;
}
test('елдер: аттары қайталанбайды, бәрі картада бар', () => {
  const map = require('../public/party/globus.json'), names = [...COUNTRIES.values()].map((c) => c.name);
  assert.equal(new Set(names).size, names.length);
  for (const id of COUNTRIES.keys()) { assert.ok(map.fine.objects[id], id); assert.ok(map.coarse.objects[id], id); assert.equal(map.info[id].n, undefined, id); }
  for (const [id, x] of Object.entries(map.info)) assert.ok(COUNTRIES.has(id) || x.n, id);
});
test('ойын, ұпай, рейтинг және сақталу', () => {
  const file = tmp(), g = new Globus(file);
  const a = g.start({ name: '  Алихан ' }), ra = play(g, a);
  assert.equal(ra.score, 300); assert.equal(ra.right, 15); assert.equal(ra.me.place, 1);
  const b = g.start({ name: 'Аружан' }), rb = play(g, b, 5);
  assert.equal(rb.score, 250); assert.equal(rb.me.place, 2);
  play(g, g.start({ name: 'аружан', token: b.token })); // сол бала қайта ойнады
  assert.deepEqual(g.top(b.token).top.map((p) => [p.name, p.total]), [['Аружан', 550], ['Алихан', 300]]);
  assert.notEqual(g.start({ name: 'Дана', token: b.token }).token, b.token); // сол құрылғыда басқа бала
  assert.ok(!JSON.stringify(g.top(b.token)).includes(a.token), 'құпия белгі сыртқа шықпайды');
  g.flush();
  assert.deepEqual(new Globus(file).top(b.token), g.top(b.token));
});
test('қате сұраулар ұпайға әсер етпейді', () => {
  const g = new Globus(tmp()), s = g.start({ name: 'Ер' }), id = idOf(s.ask.name);
  assert.throws(() => g.start({ name: ' ' }), /Атыңды/);
  assert.throws(() => g.answer({ game: s.game, n: 0, pick: 'GL' }), /ел жоқ/);
  assert.throws(() => g.answer({ game: s.game, n: 3, pick: id }), /жауап берілген/);
  const r = g.answer({ game: s.game, n: 0, pick: id });
  assert.deepEqual(g.answer({ game: s.game, n: 0, pick: id }), r);
  assert.equal(g.top(s.token).me.total, 10);
  assert.equal(g.answer({ game: s.game, n: 1, pick: null }).ok, false);
  assert.throws(() => g.answer({ game: 'жоқ', n: 0, pick: id }), /Қайта баста/);
  g.flush();
});
test('бүлінген файл өшірілмейді', () => {
  const file = tmp(); fs.writeFileSync(file, '{бүлінген');
  assert.equal(new Globus(file).top().all, 0);
  assert.ok(fs.readdirSync(path.dirname(file)).some((f) => f.includes('.bad-')));
});
