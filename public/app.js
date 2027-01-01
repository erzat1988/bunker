'use strict';
const $ = (s) => document.querySelector(s);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};

const setUrl = (u) => { try { history.replaceState(null, '', u); } catch {} };
let sess = null, S = null, prev = null, es = null, endAt = 0, lost = false, retry = null;

async function post(path, body) {
  let r, j;
  try { r = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); j = await r.json(); }
  catch { throw new Error('Байланыс жоқ, қайта көр'); }
  if (!r.ok) throw new Error(j.error || 'Қате шықты');
  return j;
}
const act = (type, extra) => post('act', { ...sess, type, ...extra }).catch((e) => toast(e.message));
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3000); }

// ---- байланыс ----
function connect() {
  es?.close(); clearTimeout(retry);
  es = new EventSource(`/api/events?room=${sess.room}&token=${sess.token}`);
  es.onmessage = (e) => {
    lost = false; prev = S; S = JSON.parse(e.data);
    endAt = S.left === null ? 0 : performance.now() + S.left;
    onState();
  };
  es.addEventListener('gone', () => { leaveLocal(); toast('Бөлме жабылған немесе сені шығарып жіберді'); });
  es.onerror = () => {
    lost = true; if (S) render();
    if (es && es.readyState === 2) { clearTimeout(retry); retry = setTimeout(() => sess && connect(), 3000); }
  };
}
function leaveLocal() {
  es?.close(); es = null; clearTimeout(retry); sess = S = prev = null; lost = false; store.set('bunker', null);
  setUrl('/bunker'); closeModal(); home();
}
function enter(r) {
  sess = { room: r.room, token: r.token }; store.set('bunker', JSON.stringify(sess));
  setUrl('/?room=' + r.room); app.innerHTML = '<div class="lobby"><p>Қосылып жатыр…</p></div>'; connect();
}
function onState() {
  sounds();
  if (S.phase === 'speak' && S.speaker === S.me && !(prev?.phase === 'speak' && prev.speaker === prev.me)) navigator.vibrate?.(200);
  if (S.phase !== prev?.phase) { closeModal(); if (S.phase === 'vote') navigator.vibrate?.([100, 80, 100]); if (['lobby', 'final'].includes(S.phase)) scrollTo(0, 0); }
  render();
}

// ---- беттер ----
// mode: '' — таңдау, 'create' — бөлме ашу, 'join' — бөлмеге кіру
function home(mode) {
  T.unmount(); Intro.unmount();
  const code = new URLSearchParams(location.search).get('room') || '';
  const invited = /^\d{4}$/.test(code);
  if (typeof mode !== 'string') mode = invited ? 'join' : '';
  const name = `<label>Атың<input id="name" maxlength="16" autocomplete="given-name" value="${esc(store.get('bunkerName'))}"></label>`;
  const back = '<button class="x" type="button" data-do="home">Артқа</button>';
  const pick = '<div class="picks"><button class="btn" data-do="openForm">Бөлме ашу</button><button class="btn alt" data-do="joinForm">Бөлмеге кіру</button></div>';
  const form = mode === 'create'
    ? `<form id="f" data-mode="create"><h2>Бөлме ашу</h2>${name}<button class="btn" type="submit">Бөлме ашу</button>${back}</form>`
    : `<form id="f" data-mode="join"><h2>Бөлмеге кіру</h2><label>Бөлме коды<input class="code" id="code" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000" value="${invited ? code : ''}"></label>${name}<button class="btn" type="submit">Бөлмеге кіру</button>${back}</form>`;
  app.innerHTML = `<main class="home ${mode ? 'formed' : ''}">
    <a class="games" href="/">← Басқа ойындар</a>
    <div class="hero">${DOOR}<h1>Бункер</h1><p class="lead">Апат болды, ал бункерде топтың жартысына ғана орын бар. Кім кіреді?</p></div>
    ${mode ? form : pick}
    <section class="rules"><h2>Қалай ойнайды</h2><ol>
      <li>Бір адам бөлме ашады, қалғандары сол бөлмеге өз телефонынан кіреді. 3–16 адам ойнай алады.</li>
      <li>Әркімге 8 сипаттама мен бір арнайы карта беріледі. Оларды өзіңнен басқа ешкім көрмейді.</li>
      <li>5 айналым бар. Әр айналымда кезекпен бір картаңды ашып, бункерге не үшін керек екеніңді дәлелдейсің.</li>
      <li>Талқылаудан кейін бәрі дауыс береді. Ең көп дауыс жинаған адам сыртта қалады.</li>
      <li>Соңында сайт бункерге кіргендердің аман қалу мүмкіндігін талдайды.</li></ol></section></main>`;
  if (mode) { const el = mode === 'join' && !$('#code').value ? $('#code') : $('#name').value ? null : $('#name'); el?.focus(); }
}
const DOOR = (() => {
  const ring = Array.from({ length: 12 }, (_, i) => `<circle cx="${(200 + 150 * Math.cos(i * Math.PI / 6)).toFixed(1)}" cy="${(200 + 150 * Math.sin(i * Math.PI / 6)).toFixed(1)}" r="7" fill="#6d6a66" stroke="#1a1817" stroke-width="2"/>`).join('');
  const wheel = '<circle cx="200" cy="200" r="66"/><path d="M200 134v132M143 167l114 66M257 167l-114 66"/>';
  return `<svg class="door" viewBox="0 0 400 400" aria-hidden="true"><defs><linearGradient id="m" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#989189"/><stop offset=".5" stop-color="#4b4846"/><stop offset="1" stop-color="#242221"/></linearGradient></defs><circle cx="200" cy="200" r="178" fill="#1b1918"/><circle cx="200" cy="200" r="170" fill="url(#m)"/><circle cx="200" cy="200" r="133" fill="#2d2a29"/><circle cx="200" cy="200" r="128" fill="url(#m)"/>${ring}<g class="wheel"><g fill="none" stroke="#1a1817" stroke-width="22">${wheel}</g><g fill="none" stroke="#c9a25a" stroke-width="13">${wheel}</g><circle cx="200" cy="200" r="18" fill="#e0bd78" stroke="#1a1817" stroke-width="4"/></g></svg>`;
})();
const isHost = () => S.host === S.me;
const P = (id) => S.players.find((p) => p.id === id) || { name: '—' };

function lobby() {
  const h = isHost(), n = S.online, ok = n >= S.min;
  const opt = (v, cur, t) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`;
  return `<main class="lobby"><div class="stack">
    <div class="ticket"><div><p class="small">Бөлме коды</p><p class="big">${S.code}</p><p class="small">Кодты айт немесе QR-ды көрсет</p></div>
      <img src="/api/qr?room=${S.code}" alt="Бөлмеге кіретін QR-код" width="124" height="124"></div>
    <button class="btn alt" data-do="share">Сілтемені жіберу</button>
    <div class="count"><div><p class="big">${n}</p><p class="dim">адам кірді</p></div><div><p class="big">${ok ? S.capacityPreview : '–'}</p><p class="dim">бункердегі орын</p></div></div>
    ${h ? `<button class="btn alt" data-do="lock">${S.locked ? 'Бөлмені ашу' : 'Бөлмені жабу'}</button><p class="dim">${S.locked ? `Бөлме жабық. Тек осы ${S.players.length} адам ойнайды, басқа ешкім кіре алмайды.` : 'Бәрің жиналған соң бөлмені жапсаң, бөтен адам кіре алмайды.'}</p>` : S.locked ? '<p class="dim">Бөлме жабық, жаңа адам кіре алмайды.</p>' : ''}
    ${h ? `<div class="sets"><label>Сөйлеу уақыты<select data-set="speak">${[30, 60, 90].map((v) => opt(v, S.settings.speak, v + ' секунд')).join('')}</select></label>
      <label>Талқылау уақыты<select data-set="discuss">${[60, 120, 180, 300].map((v) => opt(v, S.settings.discuss, v / 60 + ' минут')).join('')}</select></label></div>
      <label>Ережені дауыстап түсіндіру<select data-set="intro">${[['all', 'Барлық телефонда'], ['host', 'Тек менің телефонымда'], ['off', 'Түсіндірмей бастау']].map(([v, t]) => opt(v, S.settings.intro, t)).join('')}</select></label>
      ${S.settings.intro === 'all' ? '<p class="dim">Бәрің бір бөлмеде отырсаңдар, дауыс жаңғырмауы үшін «Тек менің телефонымда» дегенді таңда.</p>' : ''}
      <button class="btn ${ok ? 'next' : ''}" data-do="start" ${ok ? '' : 'disabled'}>${ok ? 'Карта таратып, бастау' : `Тағы ${S.min - n} адам керек`}</button>`
    : `<p>${ok ? `Жүргізуші ${esc(P(S.host).name)} ойынды бастағанша күт.` : `Бастау үшін тағы ${S.min - n} адам керек.`}</p>`}
  </div><div><h2 style="margin-bottom:12px">Ойыншылар</h2><ul class="names">${S.players.map((p) => `<li class="${p.online ? '' : 'off'}"><span>${esc(p.name)}</span>
    <span class="dim">${[p.id === S.me && 'сен', p.id === S.host && 'жүргізуші', !p.online && 'байланыс жоқ'].filter(Boolean).join(', ')}</span>
    ${h && p.id !== S.me ? `<button class="x" data-do="kick" data-id="${p.id}" aria-label="${esc(p.name)} ойыншысын шығару">Шығару</button>` : ''}</li>`).join('')}</ul>
    <button class="x" data-do="leave" style="margin-top:10px">Бөлмеден шығу</button></div></main>`;
}

const teamRow = (p) => `<section class="mate"><h3>${esc(p.name)}</h3><div class="strip">${KEYS().map((k) => face(k, S.types[k], p.cards[k])).join('')}</div></section>`;
function finalView() {
  const r = S.report, team = S.players.filter((p) => p.alive);
  const rest = S.players.filter((p) => p.inGame && !p.alive);
  return `<main class="final"><div><p class="dim">Аман қалу мүмкіндігі</p><p class="big">${r.chance}%</p><h2 style="margin-top:14px">${r.verdict}</h2>
    <p style="margin-top:8px">${esc(S.cat.name)}, ${S.cat.months} ай. Бункерге кіргендер: ${esc(team.map((p) => p.name).join(', '))}.</p></div>
    ${isHost() ? '<button class="btn next" data-do="again">Қайта ойнау</button>' : '<p class="dim">Жүргізуші жаңа ойын ашқанша күт.</p>'}
    <ul class="checks">${r.checks.map((c) => `<li class="${c.ok ? '' : 'no'}"><span class="m" aria-hidden="true">${c.ok ? '✓' : '✕'}</span><div><b>${c.title}${c.vital ? ' (бұл апатта өте маңызды)' : ''}</b><p>${c.text}</p>${c.src.length ? `<small>${esc(c.src.join(', '))}</small>` : ''}</div></li>`).join('')}
    ${r.ill.length ? `<li class="no"><span class="m" aria-hidden="true">✕</span><div><b>Ауыр науқас</b><p>Емдейтін ештеңе жоқ, ал ауырып жүргендер: ${esc(r.ill.join(', '))}</p></div></li>` : ''}</ul>
    <h2>Бункерге кіргендер</h2>${team.map(teamRow).join('')}
    ${rest.length ? `<h2>Сыртта қалғандар</h2><div class="outs">${rest.map((p) => `<button class="btn alt small" data-do="seat" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>` : ''}
    <div><button class="x" data-do="leave">Бөлмеден шығу</button></div></main>`;
}
function render() {
  if (!S) return;
  if (S.phase === 'intro') return Intro.update();
  Intro.unmount();
  if (S.phase === 'lobby') Intro.load();
  if (!['lobby', 'final'].includes(S.phase)) return T.update();
  T.unmount();
  const act0 = document.activeElement, key = act0?.dataset?.do && [act0.dataset.do, act0.dataset.id];
  const banner = lost ? '<div class="lost">Байланыс үзілді, қайта қосылып жатыр…</div>' : '';
  if (S.phase === 'final') { if (prev?.phase === 'final' && !lost && $('.final')) return; app.innerHTML = banner + finalView(); return; }
  const set = act0?.dataset?.set;
  app.innerHTML = banner + lobby();
  if (set) $(`[data-set=${set}]`)?.focus();
  else if (key) [...document.querySelectorAll('[data-do]')].find((e) => e.dataset.do === key[0] && e.dataset.id === key[1])?.focus({ preventScroll: true });
}
function tick() {
  const el = $('#clock'); if (!el) return;
  const s = endAt ? Math.max(0, Math.ceil((endAt - performance.now()) / 1000)) : 0;
  el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  el.classList.toggle('low', s <= 10);
}
setInterval(tick, 250);

// ---- дыбыс (файлсыз, Web Audio арқылы жасалады) ----
const sfx = {
  ctx: null, on: store.get('bunkerSound') !== 'off',
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      const n = this.ctx.sampleRate * 0.5, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  },
  toggle() { this.on = !this.on; store.set('bunkerSound', this.on ? null : 'off'); if (this.on) { this.unlock(); this.flip(); } },
  ready() { return this.on && this.ctx && this.ctx.state === 'running'; },
  // Қағаздың сусылы: сүзгіден өткен шу
  hiss(at, dur, f0, f1, vol, q = 0.9) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(c.destination); s.start(at, Math.random() * 0.2, dur + 0.02);
  },
  tone(at, f, dur, vol, type = 'sine', f1 = f) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(c.destination); o.start(at); o.stop(at + dur + 0.02);
  },
  // Карта столға сырғып барып түседі
  deal(loud = 1) {
    if (!this.ready()) return;
    const t = this.ctx.currentTime, v = 0.85 + Math.random() * 0.3;
    this.hiss(t, 0.1, 2600 * v, 5200 * v, 0.28 * loud);
    this.hiss(t + 0.1, 0.035, 1900 * v, 900 * v, 0.55 * loud, 0.6);
    this.tone(t + 0.1, 170 * v, 0.05, 0.18 * loud, 'sine', 90);
  },
  // Карта аударылады
  flip() {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    this.hiss(t, 0.07, 1800, 4200, 0.35); this.hiss(t + 0.09, 0.04, 3200, 1100, 0.7, 0.6); this.tone(t + 0.09, 190, 0.06, 0.2, 'sine', 100);
  },
  // Колода араластыру
  shuffle() {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    for (const base of [0, 0.62]) for (let i = 0; i < 20; i++) this.hiss(t + base + i * 0.022 + Math.random() * 0.006, 0.02, 3000 + i * 60, 1500, 0.3, 0.7);
  },
  turn() { if (!this.ready()) return; const t = this.ctx.currentTime; this.tone(t, 523, 0.25, 0.16, 'triangle'); this.tone(t + 0.14, 784, 0.4, 0.16, 'triangle'); },
  lift() { if (!this.ready()) return; this.hiss(this.ctx.currentTime, 0.05, 2400, 4800, 0.14); },
  chip() { if (!this.ready()) return; const t = this.ctx.currentTime; for (const [d, f, v] of [[0, 2300, 0.2], [0.035, 1750, 0.14], [0.08, 2050, 0.07]]) { this.tone(t + d, f, 0.045, v, 'triangle'); this.hiss(t + d, 0.015, 5000, 3000, v); } },
  gong() { if (!this.ready()) return; const t = this.ctx.currentTime; this.tone(t, 196, 0.9, 0.22, 'triangle', 190); this.tone(t, 392, 0.6, 0.1, 'sine', 386); },
  door() { if (!this.ready()) return; const t = this.ctx.currentTime; this.tone(t, 110, 0.7, 0.5, 'sine', 42); this.hiss(t, 0.3, 500, 120, 0.7, 0.6); },
  join() { if (this.ready()) this.tone(this.ctx.currentTime, 660, 0.12, 0.1, 'triangle', 880); },
};
for (const ev of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(ev, () => sfx.unlock(), { passive: true });
const soundBtn = () => `<button class="snd" data-do="sound" aria-pressed="${sfx.on}">Дыбыс: ${sfx.on ? 'қосулы' : 'өшірулі'}</button>`;
function sounds() {
  if (!prev) return;
  if (S.phase === 'lobby' && prev.phase === 'lobby' && S.online > prev.online) sfx.join();
  if (S.phase === 'final' && prev.phase !== 'final') return sfx.door();
  if (S.phase === 'speak' && S.speaker === S.me && !(prev.phase === 'speak' && prev.speaker === prev.me)) sfx.turn();
}

// ---- терезелер ----
let modalFrom = null;
function modal(html, cls = '') { modalFrom = document.activeElement; $('#modal').innerHTML = `<div role="dialog" aria-modal="true" class="${cls}">${html}</div>`; $('#modal button')?.focus(); }
function closeModal() { $('#modal').innerHTML = ''; if (modalFrom?.isConnected) modalFrom.focus(); modalFrom = null; }
function confirmBox(title, text, yes, fn) {
  modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn red" id="yes">${esc(yes)}</button><button class="btn alt" data-do="close">Болдырмау</button>`);
  $('#yes').onclick = () => { closeModal(); fn(); };
}

async function go(kind) {
  const name = $('#name').value.trim(), room = $('#code')?.value.trim();
  if (!name) { toast('Алдымен атыңды жаз'); return $('#name').focus(); }
  if (kind === 'join' && !/^\d{4}$/.test(room)) { toast('4 таңбалы бөлме кодын жаз'); return $('#code').focus(); }
  store.set('bunkerName', name);
  try { enter(await post(kind, { name, room })); } catch (e) { toast(e.message); }
}
const actions = {
  sound: () => { sfx.toggle(); document.querySelectorAll('[data-do=sound]').forEach((b) => { b.outerHTML = soundBtn(); }); },
  create: () => go('create'), openForm: () => home('create'), joinForm: () => home('join'), home: () => home(''),
  start: () => act('start'), lock: () => act('lock', { on: !S.locked }), done: () => act('done'), again: () => act('again'),
  skip: () => act('skip', { step: S.step }),
  open: (d) => act('open', { card: d.card }),
  vote: (d) => { closeModal(); sfx.chip(); act('vote', { id: d.id }); },
  play: () => T.play(),
  unaim: () => { T.stopAim(); T.say(); },
  seat: (d) => { if (S.phase === 'deal') return; if (T.on && T.aim && T.targetable(P(d.id))) return T.play(d.id); T.look(d.id); },
  bunk: () => T.lookBunker(),
  menu: () => modal(`<h2>Мәзір</h2><p>Бөлме ${S.code}. ${S.cat ? esc(S.cat.name) : ''}</p>${soundBtn()}
    ${S.mine?.notes.length ? `<h3>Құпия дерек</h3><ul class="notes">${S.mine.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <h3>Ойын барысы</h3><ul class="log">${S.log.slice().reverse().map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    <button class="btn alt" data-do="leave">Ойыннан шығу</button><button class="btn" data-do="close">Үстелге қайту</button>`),
  close: closeModal,
  kick: (d) => confirmBox(`${P(d.id).name} шығарылсын ба?`, S.phase === 'lobby' ? 'Кодпен қайта кіре алады.' : 'Бұл ойынға қайта қосыла алмайды.', 'Шығару', () => act('kick', { id: d.id })),
  leave: () => confirmBox('Шығасың ба?', S.phase === 'lobby' || S.phase === 'final' ? 'Бөлмеге кодпен қайта кіруге болады.' : 'Кейіпкерің бункерден шығады, бұл ойынға қайта қосыла алмайсың.', 'Шығу', async () => { await act('leave'); leaveLocal(); }),
  share: async () => {
    const url = `${location.origin}/?room=${S.code}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Бункер', text: `Бункер ойнаймыз! Бөлме коды: ${S.code}`, url });
      else { await navigator.clipboard.writeText(url); toast('Сілтеме көшірілді'); }
    } catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
};
document.addEventListener('click', (e) => {
  if (e.target.id === 'modal') return closeModal();
  const b = e.target.closest('[data-do]'); if (b && !b.disabled) actions[b.dataset.do](b.dataset);
});
document.addEventListener('submit', (e) => { e.preventDefault(); go(e.target.dataset.mode); });
document.addEventListener('change', (e) => { const k = e.target.dataset.set; if (k) act('settings', { [k]: k === 'intro' ? e.target.value : +e.target.value }); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && sess && (!es || es.readyState === 2 || lost)) connect(); });
// Ойын кезінде сервер ұйықтап қалмауы үшін
setInterval(() => { if (sess) post('act', { ...sess, type: 'ping' }).catch(() => {}); }, 60000);

(function init() {
  let saved = null;
  try { saved = JSON.parse(store.get('bunker')); } catch {}
  const q = new URLSearchParams(location.search).get('room');
  if (saved?.token && (!q || q === saved.room)) { app.innerHTML = '<div class="lobby"><p>Қосылып жатыр…</p></div>'; enter(saved); } else home();
})();
