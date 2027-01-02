'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { GAMES } = require('../party');
const { fold, near, mentions, Canvas } = require('../party/util');

const io = { state() {}, ops() {}, canvas() {} };
function room(slug, n, set = {}) {
  const r = new GAMES[slug](slug, '1234', io);
  const ps = Array.from({ length: n }, (_, i) => { const p = r.join('Ойыншы' + i); r.setOnline(p, true); return p; });
  Object.assign(r.settings, set);
  r.act(ps[0], { type: 'start' });
  return { r, ps };
}
const json = (r, p) => JSON.stringify(r.view(p));

test('сөз салыстыру', () => {
  assert.equal(fold('Құлпынай!'), fold('кулпынай'));
  assert.ok(near('карбыз', 'карбыс') && near('карбы', 'карбыз') && !near('алма', 'анар'));
  assert.ok(mentions('бұл ай ғой', 'ай') && !mentions('айналады', 'ай') && mentions('шаңғымен', 'шаңғы'));
  const c = new Canvas();
  assert.ok(c.apply(['b', 1, 1, 5, 5]) && c.apply(['p', 6, 6]) && !c.apply(['p', 9999, 1]) && !c.apply(['b', 99, 1, 5, 5]));
  assert.ok(Canvas.valid(c.strokes) && !Canvas.valid([[1, 1, ['<', 2]]]));
});

test('ортақ ереже: ойыншы саны, жүргізуші, бөтен әрекет', () => {
  const r = new GAMES['artyq-soz']('artyq-soz', '1', io);
  const a = r.join('А'), b = r.join('Б'); r.setOnline(a, true); r.setOnline(b, true);
  assert.throws(() => r.act(a, { type: 'start' }), /Кемінде 4/);
  assert.throws(() => r.act(b, { type: 'start' }), /жүргізуші/);
  assert.throws(() => r.join('а'), /Мұндай ат/);
  r.remove(a); assert.equal(r.hostId, b.id);
});

test('Сал да тап: сөз жасырын, ұпай, суретші ауысады', () => {
  const { r, ps } = room('sal-da-tap', 3, { laps: 1 });
  const seen = new Set();
  while (r.phase !== 'final') {
    const d = r.get(r.drawer), others = ps.filter((p) => p !== d); seen.add(d.id);
    assert.ok(!r.view(others[0]).g.options);
    const word = r.options[0]; r.act(d, { type: 'choose', word });
    assert.ok(!json(r, others[0]).includes(`"${word}"`)); assert.equal(r.view(d).g.word, word);
    r.act(d, { type: 'ops', ops: [['b', 1, 1, 10, 10], ['p', 20, 20]] }); assert.equal(r.canvas.strokes.length, 1);
    r.act(others[0], { type: 'ops', ops: [['c']] }); assert.equal(r.canvas.strokes.length, 1);
    assert.throws(() => r.act(d, { type: 'chat', text: word }), /Суретші/);
    r.act(others[0], { type: 'chat', text: word.toUpperCase() });
    assert.ok(!r.view(others[1]).chat.some((c) => fold(c.text) === fold(word)));
    r.act(others[1], { type: 'chat', text: word });
    assert.equal(r.phase, 'reveal'); r.expire();
  }
  assert.equal(seen.size, 3); assert.ok(ps.every((p) => p.score > 200)); r.destroy();
});
test('Сал да тап: суретші шықса, айналым жалғасады', () => {
  const { r } = room('sal-da-tap', 4);
  const d = r.get(r.drawer); r.act(d, { type: 'leave' });
  assert.notEqual(r.drawer, d.id); assert.equal(r.phase, 'choose'); r.destroy();
});

test('Артық сөз: бір адамда ғана басқа сөз, дауыс, ұпай', () => {
  const { r, ps } = room('artyq-soz', 5, { rounds: 2 });
  for (let k = 0; k < 2; k++) {
    const words = ps.map((p) => r.view(p).g.word), cnt = words.filter((w) => w === r.words.odd).length;
    assert.equal(cnt, 1);
    assert.ok(!json(r, ps.find((p) => p.id === r.odd)).includes(`"${r.words.common}"`)); assert.ok(!r.view(ps[0]).g.res && !('odd' in r.view(ps[0]).g));
    ps.forEach((p) => r.act(p, { type: 'ok' }));
    assert.equal(r.phase, 'clue');
    while (r.phase === 'clue') {
      const p = r.get(r.order[r.turn]), q = ps.find((x) => x !== p);
      r.act(q, { type: 'clue', text: 'бөтен' });
      assert.throws(() => r.act(p, { type: 'clue', text: r.view(p).g.word }), /Сөздің өзін/);
      r.act(p, { type: 'clue', text: 'ишара' });
    }
    assert.equal(r.clues.length, 5); ps.forEach((p) => r.act(p, { type: 'ok' })); assert.equal(r.phase, 'vote');
    assert.throws(() => r.act(ps[0], { type: 'vote', id: ps[0].id }));
    const other = ps.find((p) => p.id !== r.odd).id;
    ps.forEach((p) => r.act(p, { type: 'vote', id: k === 0 ? (p.id === r.odd ? other : r.odd) : (p.id === other ? r.odd : other) }));
    assert.equal(r.res.found, k === 0);
    const sum = ps.reduce((s, p) => s + p.score, 0); assert.equal(sum, k === 0 ? 4 : 6);
    ps.forEach((p) => r.act(p, { type: 'ok' }));
  }
  assert.equal(r.phase, 'final'); r.destroy();
});

test('Кіммін?: өз кейіпкерің көрінбейді, иә/жоқ, жауап', () => {
  const { r, ps } = room('kimmin', 3);
  for (const p of ps) { const h = r.view(p).g.heroes; assert.ok(!(p.id in h)); assert.equal(Object.keys(h).length, 2); assert.ok(!json(r, p).includes(p.hero)); }
  const cur = () => r.get(r.cur.id), rest = () => ps.filter((p) => p !== cur());
  const a = cur(); r.act(a, { type: 'ask', text: 'Мен еркекпін бе?' }); assert.equal(r.phase, 'answer');
  rest().forEach((p) => r.act(p, { type: 'answer', v: 'yes' })); assert.equal(r.phase, 'shown'); r.expire(); assert.equal(cur(), a);
  r.act(a, { type: 'ask', text: 'Мен құспын ба?' }); rest().forEach((p) => r.act(p, { type: 'answer', v: 'no' })); r.expire(); assert.notEqual(cur(), a);
  const b = cur(); r.act(b, { type: 'guess', text: 'мүлде басқа' }); assert.equal(r.cur.ok, false); r.expire();
  while (r.phase !== 'final') { const c = cur(); r.act(c, { type: 'guess', text: c.names.at(-1).toLowerCase() }); assert.ok(c.done); r.expire(); }
  assert.deepEqual(ps.map((p) => p.score).sort(), [1, 2, 3]); r.destroy();
});
test('Кіммін?: айналым шегінен кейін бітеді', () => {
  const { r } = room('kimmin', 3, { laps: 6 });
  let n = 0; while (r.phase !== 'final' && n < 100) { r.expire(); n++; }
  assert.equal(n, 18); r.destroy();
});

test('Бір әріп: бірегей 10, қайталанса 5, қате әріп 0, дауыспен алып тастау', () => {
  const { r, ps } = room('bir-arip', 3, { rounds: 3 });
  r.letter = 'Қ'; r.expire();
  const A = [{ city: 'Қарағанды', name: 'Қанат', animal: 'қой', food: 'қымыз' }, { city: 'қарағанды', name: 'Қайрат', animal: 'қоян', food: 'Қққ' }, { city: 'Алматы', name: '', animal: 'қой', food: '' }];
  ps.forEach((p, i) => r.act(p, { type: 'save', ans: A[i], done: true }));
  assert.equal(r.phase, 'review');
  const t = () => r.view(ps[0]).g.table;
  assert.equal(t()[ps[0].id].city.pts, 5); assert.equal(t()[ps[0].id].name.pts, 10); assert.equal(t()[ps[2].id].city.pts, 0);
  r.act(ps[0], { type: 'no', id: ps[1].id, cat: 'food' }); assert.equal(t()[ps[1].id].food.pts, 10);
  r.act(ps[2], { type: 'no', id: ps[1].id, cat: 'food' }); assert.equal(t()[ps[1].id].food.pts, 0);
  ps.forEach((p) => r.act(p, { type: 'ok' }));
  assert.deepEqual(ps.map((p) => p.score), [30, 25, 5]); r.destroy();
});
test('Бір әріп: автосақтау «дайын» белгісін өшірмейді, басқаның жауабы көрінбейді', () => {
  const { r, ps } = room('bir-arip', 2); r.expire();
  r.act(ps[0], { type: 'save', ans: { city: 'Құпия' }, done: true }); r.act(ps[0], { type: 'save', ans: { city: 'Құпия' } });
  assert.ok(r.ok[ps[0].id]); assert.ok(!json(r, ps[1]).includes('Құпия')); r.destroy();
});

test('Сурет тізбегі: әр қадамда тізбек келесі адамға өтеді', () => {
  for (const n of [3, 4, 5, 12]) {
    const { r, ps } = room('suret-tizbegi', n);
    assert.equal(r.steps, n === 12 ? 9 : n % 2 ? n : n - 1);
    for (let s = 0; s < r.steps; s++) {
      assert.equal(r.phase, s === 0 ? 'write' : s % 2 ? 'sketch' : 'tell');
      ps.forEach((p) => r.act(p, r.phase === 'sketch' ? { type: 'work', pic: [[1, 1, [1, 1]]], done: true } : { type: 'work', text: p.name + s, done: true }));
    }
    assert.equal(r.phase, 'show');
    for (const c of r.chains) { assert.equal(c.length, r.steps); assert.equal(new Set(c.map((e) => e.by)).size, r.steps); assert.equal(c.at(-1).kind, 'text'); }
    let k = 0; while (r.phase === 'show') { r.act(ps[0], { type: 'next' }); k++; }
    assert.equal(k, n * r.steps); r.destroy();
  }
});
test('Сурет тізбегі: біреу үлгермесе не шықса да жалғасады', () => {
  const { r, ps } = room('suret-tizbegi', 4);
  r.expire(); r.act(ps[1], { type: 'leave' }); r.expire();
  const w = ps.filter((p) => p !== ps[1]); assert.equal(r.phase, 'tell');
  for (const p of w) assert.equal(r.view(p).g.from.kind, 'text');
  w.forEach((p) => r.act(p, { type: 'work', text: 'бірдеңе', done: true })); assert.equal(r.phase, 'show'); r.destroy();
});
test('кешіккен сұрау келесі кезеңге түспейді', () => {
  const { r, ps } = room('artyq-soz', 4), seq = r.seq; r.expire();
  const p = r.get(r.order[0]); r.act(p, { type: 'clue', text: 'х', seq }); assert.equal(r.clues.length, 0); r.destroy();
});

test('Жасырын бөлме: орын жасырын ойыншыға көрінбейді, дауыс пен болжам', () => {
  const { r, ps } = room('jasyryn-bolme', 4, { rounds: 3 });
  const spy = () => r.get(r.spy), crew = () => ps.filter((p) => p.id !== r.spy);
  const s = { ...r.view(spy()).g, all: [] }; assert.ok(s.spy && !JSON.stringify(s).includes(r.place));
  assert.equal(crew().filter((p) => r.view(p).g.place === r.place && !r.view(p).g.spy).length, 3);
  ps.forEach((p) => r.act(p, { type: 'ok' }));
  while (r.phase === 'ask') {
    const a = r.get(r.cur.from), b = ps.find((p) => p !== a);
    if (a !== spy()) assert.throws(() => r.act(a, { type: 'ask', to: b.id, text: r.place + 'да ма?' }), /атын айтуға/);
    r.act(a, { type: 'ask', to: b.id, text: 'Қалайсың?' }); r.act(a, { type: 'reply', text: 'бөтен' }); assert.equal(r.phase, 'reply'); r.act(b, { type: 'reply', aloud: true });
  }
  assert.equal(r.log.length, 4); assert.equal(r.phase, 'vote');
  const x = crew()[0]; ps.forEach((p) => r.act(p, { type: 'vote', id: p === spy() ? x.id : r.spy })); assert.equal(r.res.how, 'caught');
  r.expire(); r.expire(); const before = spy().score; assert.throws(() => r.act(spy(), { type: 'guess', place: 'Ай' })); r.act(crew()[0], { type: 'guess', place: r.place }); assert.equal(r.phase, 'ask');
  r.act(spy(), { type: 'guess', place: r.place }); assert.equal(r.res.how, 'guessed'); assert.equal(spy().score, before + 3); r.destroy();
});
test('Шын ба, ойдан ба?: шын жауап алдын ала шықпайды, ұпай', () => {
  const { r, ps } = room('shyn-ba', 3, { rounds: 5 });
  assert.ok(!json(r, ps[0]).includes(r.truth)); assert.throws(() => r.act(ps[0], { type: 'lie', text: r.truth.toUpperCase() + '.' }), /тым ұқсас/);
  ps.forEach((p, i) => r.act(p, { type: 'lie', text: ['мүлде бөтен жауап', 'Мүлде бөтен жауап.', 'зымыран отыны'][i] }));
  assert.equal(r.phase, 'pick'); assert.ok(r.opts.length >= 4); assert.ok(!json(r, ps[0]).includes('real'));
  const k = (f) => r.opts.findIndex(f); assert.throws(() => r.act(ps[0], { type: 'pick', k: k((o) => o.by.includes(ps[0].id)) }), /өз жауабың/);
  r.act(ps[0], { type: 'pick', k: k((o) => o.real) }); r.act(ps[1], { type: 'pick', k: k((o) => o.by.includes(ps[2].id)) }); r.act(ps[2], { type: 'pick', k: k((o) => o.by.includes(ps[0].id)) });
  assert.deepEqual(ps.map((p) => p.score), [3, 1, 1]); r.destroy();
});
test('Бір ишара: қайталанған ишара өшеді, сөз жауап берушіге көрінбейді', () => {
  const { r, ps } = room('bir-ishara', 4, { laps: 1 }); r.word = 'домбыра';
  const s = r.get(r.solver), o = ps.filter((p) => p !== s); assert.ok(!json(r, s).includes('домбыра'));
  assert.throws(() => r.act(o[0], { type: 'clue', text: 'домбырашы' })); assert.throws(() => r.act(o[0], { type: 'clue', text: 'екі сөз' }));
  r.act(o[0], { type: 'clue', text: 'Аспап' }); r.act(o[1], { type: 'clue', text: 'аспап' }); r.act(o[2], { type: 'clue', text: 'күй' });
  assert.equal(r.phase, 'guess'); assert.equal(r.view(s).g.list.filter((c) => c.dup).length, 2); assert.ok(!json(r, s).toLowerCase().includes('аспап'));
  r.act(s, { type: 'guess', text: 'Домбыра' }); assert.equal(r.team, 1); while (r.phase !== 'final') r.expire(); assert.equal(r.hist.length, 4); r.destroy();
});
test('Кеме іздеу: орналасу, жасырын кеме, тигенде қайта ату, жеңіс', () => {
  const F = require('../public/party/fleet');
  for (let i = 0; i < 200; i++) assert.ok(F.valid(F.random()));
  assert.ok(!F.valid(F.random().map(() => [0, 0, 1, 0])));
  const { r, ps } = room('keme-izdeu', 2); assert.throws(() => r.join('Үшінші'), /толы/);
  ps.forEach((p) => r.act(p, { type: 'fleet', fleet: F.random(), done: true })); assert.equal(r.phase, 'fire');
  const a = r.get(r.turn), b = ps.find((p) => p !== a); assert.equal(r.view(a).g.foeFleet.length, 0);
  const cells = b.fleet.flatMap((s) => F.cells(s).map(([x, y]) => y * 10 + x)); assert.equal(cells.length, 20);
  const miss = Array.from({ length: 100 }, (_, i) => i).find((i) => !cells.includes(i));
  r.act(a, { type: 'fire', cell: miss }); assert.equal(r.turn, b.id); r.act(a, { type: 'fire', cell: cells[0] }); assert.equal(a.shots[cells[0]], '.'); r.expire(); assert.equal(r.turn, a.id);
  cells.forEach((c, i) => { assert.equal(r.turn, a.id); r.act(a, { type: 'fire', cell: c }); if (i === 3) assert.equal(r.view(a).g.foeFleet.length, 1); });
  assert.equal(r.phase, 'final'); assert.equal(r.victor, a.id); r.destroy();
});
test('Төрттік: төрт бағытта жеңіс, толған баған, қарсылас шықса жеңіс', () => {
  const { line } = require('../party/games/torttik');
  const B = (l) => { const b = Array(42).fill('.'); l.forEach((i) => { b[i] = '0'; }); return b.join(''); };
  assert.equal(line(B([35, 36, 37, 38]), 36).length, 4); assert.ok(line(B([14, 21, 28, 35]), 14)); assert.ok(line(B([14, 22, 30, 38]), 30)); assert.ok(line(B([17, 23, 29, 35]), 17)); assert.equal(line(B([4, 5, 6, 7]), 5), null);
  const { r, ps } = room('torttik', 2, { rounds: 3 }); const a = r.get(r.turn), b = ps.find((p) => p !== a);
  for (let i = 0; i < 3; i++) { r.act(a, { type: 'drop', col: 0 }); r.act(a, { type: 'drop', col: 0 }); r.act(b, { type: 'drop', col: 1 }); } r.act(a, { type: 'drop', col: 0 });
  assert.equal(r.phase, 'result'); assert.equal(a.score, 1); ps.forEach((p) => r.act(p, { type: 'ok' })); assert.equal(r.turn, b.id);
  r.act(a, { type: 'leave' }); assert.equal(r.phase, 'final'); assert.equal(r.victor, b.id); r.destroy();
  const q = room('torttik', 2).r; q.expire(); q.expire(); q.expire(); assert.equal(q.phase, 'final'); q.destroy();
});
test('Картадан тап: жақын адам көп ұпай алады, жалғыз ойнауға болады', () => {
  const { dist } = require('../party/games/kartadan-tap'); assert.ok(Math.abs(dist({ lat: 51.13, lon: 71.43 }, { lat: 43.24, lon: 76.9 }) - 970) < 15);
  const { r, ps } = room('kartadan-tap', 2, { area: 3 }); const g = r.view(ps[0]).g; assert.ok(!g.place && !json(r, ps[0]).includes(r.place.name));
  r.act(ps[0], { type: 'pin', lat: r.place.lat, lon: r.place.lon, done: true }); assert.ok(!json(r, ps[1]).includes('"lat"')); r.act(ps[1], { type: 'pin', lat: r.place.lat - 3, lon: r.place.lon, done: true });
  assert.equal(r.phase, 'show'); assert.equal(ps[0].score, 1000); assert.ok(ps[1].score < 900); r.expire(); assert.equal(r.place.r, 'world'); r.destroy();
  const o = room('kartadan-tap', 1); while (o.r.phase !== 'final') o.r.expire(); assert.equal(o.r.round, 6);
  for (const p of require('../party/places')) assert.ok(p.r === 'kz' ? p.lat > 40 && p.lat < 56 && p.lon > 46 && p.lon < 88 : true, p.name);
});
test('Күннің сөзі: белгілеу, күн ауысуы, сөз ерте шықпайды', () => {
  const D = require('../party/daily');
  assert.deepEqual(D.mark('балта', 'алтын'), [0, 1, 1, 1, 0]); assert.deepEqual(D.mark('қазан', 'қазақ'), [2, 2, 2, 2, 0]);
  const t = Date.UTC(2027, 0, 1, 18, 59); assert.equal(D.today(t) + 1, D.today(t + 60e3));
  const w = D.wordOf(D.today()), other = D.ANSWERS.find((x) => x !== w);
  assert.equal(D.play({ guesses: [other] }).word, undefined); assert.ok(D.play({ guesses: [other, w] }).won); assert.equal(D.play({ guesses: Array(6).fill(other) }).word, w);
  assert.throws(() => D.play({ guesses: ['ыыыыы'] }), /сөздікте жоқ/); assert.throws(() => D.play({ guesses: [5] })); assert.ok(D.ANSWERS.every((x) => [...x].length === 5) && new Set(D.ANSWERS).size === D.ANSWERS.length);
});
test('Қазақстан картасында 20 өңір белгіленген, атаулары жазылмаған', () => {
  const { kz } = require('../public/party/map.json');
  assert.equal(kz.parts.length, 20); assert.ok(kz.regions.startsWith('M'));
  for (const [c, p] of kz.parts) { assert.ok(c >= 0 && c < 5); assert.match(p, /^[M\d,.lz -]+$/); }
});
