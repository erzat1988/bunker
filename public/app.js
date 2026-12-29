'use strict';
const $ = (s) => document.querySelector(s);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};

const setUrl = (u) => { try { history.replaceState(null, '', u); } catch {} };
let sess = null, S = null, prev = null, es = null, tab = 'me', endAt = 0, lost = false, retry = null;
const openFiles = new Set();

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
  setUrl('/'); closeModal(); home();
}
function enter(r) {
  sess = { room: r.room, token: r.token }; store.set('bunker', JSON.stringify(sess));
  setUrl('/?room=' + r.room); app.innerHTML = '<div class="lobby"><p>Қосылып жатыр…</p></div>'; connect();
}
function onState() {
  sounds();
  const mine = S.phase === 'speak' && S.speaker === S.me;
  const was = prev && prev.phase === 'speak' && prev.speaker === prev.me;
  if (mine && !was) { tab = 'me'; navigator.vibrate?.(200); }
  if (S.phase !== prev?.phase) {
    closeModal(); 
    if (S.phase === 'vote') navigator.vibrate?.([100, 80, 100]);
    if (S.phase === 'lobby' || prev?.phase === 'lobby' || S.phase === 'final' || prev?.phase === 'deal') { scrollTo(0, 0); openFiles.clear(); }
  }
  render();
}

// ---- беттер ----
function home() {
  const code = new URLSearchParams(location.search).get('room') || '';
  const invited = /^\d{4}$/.test(code);
  const create = `<button class="btn ${invited ? 'alt' : ''}" type="button" data-do="create">Жаңа ойын ашу</button>`;
  const join = `<div class="join"><label>Бөлме коды<input class="code" id="code" inputmode="numeric" maxlength="4" autocomplete="off" value="${invited ? code : ''}"></label>
    <button class="btn ${invited ? '' : 'alt'}" type="submit">Ойынға кіру</button></div>`;
  app.innerHTML = `<main class="home">
    <div><h1>Бункер</h1><p class="lead">Апат болды. Бункерде топтың жартысына ғана орын бар. Неге дәл сен кіруің керек?</p></div>
    <form id="f"><label>Атың<input id="name" maxlength="16" autocomplete="given-name" value="${esc(store.get('bunkerName'))}"></label>
      ${invited ? join + create : create + join}</form>
    <section class="rules"><h2>Қалай ойнайды</h2><ol>
      <li>4–16 адам әрқайсысы өз телефонынан бір бөлмеге кіреді. Сайт адам санын өзі санап, бункердегі орынды есептейді.</li>
      <li>Әркімге 8 сипаттама мен бір арнайы карта беріледі. Оларды өзіңнен басқа ешкім көрмейді.</li>
      <li>5 айналым бар. Әр айналымда кезекпен бір картаңды ашып, бункерге не үшін керек екеніңді дәлелдейсің.</li>
      <li>Талқылаудан кейін бәрі дауыс береді. Ең көп дауыс жинаған адам сыртта қалады.</li>
      <li>Соңында сайт бункерге кіргендердің аман қалу мүмкіндігін талдайды.</li></ol></section></main>`;
}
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
    ${h ? `<div class="sets"><label>Сөйлеу уақыты<select data-set="speak">${[30, 60, 90].map((v) => opt(v, S.settings.speak, v + ' секунд')).join('')}</select></label>
      <label>Талқылау уақыты<select data-set="discuss">${[60, 120, 180, 300].map((v) => opt(v, S.settings.discuss, v / 60 + ' минут')).join('')}</select></label></div>
      <button class="btn" data-do="start" ${ok ? '' : 'disabled'}>${ok ? 'Карта таратып, бастау' : `Тағы ${S.min - n} адам керек`}</button>`
    : `<p>${ok ? `Жүргізуші ${esc(P(S.host).name)} ойынды бастағанша күт.` : `Бастау үшін тағы ${S.min - n} адам керек.`}</p>`}
  </div><div><h2 style="margin-bottom:12px">Ойыншылар</h2><ul class="names">${S.players.map((p) => `<li class="${p.online ? '' : 'off'}"><span>${esc(p.name)}</span>
    <span class="dim">${[p.id === S.me && 'сен', p.id === S.host && 'жүргізуші', !p.online && 'байланыс жоқ'].filter(Boolean).join(', ')}</span>
    ${h && p.id !== S.me ? `<button class="x" data-do="kick" data-id="${p.id}" aria-label="${esc(p.name)} ойыншысын шығару">Шығару</button>` : ''}</li>`).join('')}</ul>
    <button class="x" data-do="leave" style="margin-top:10px">Бөлмеден шығу</button></div></main>`;
}

function action() {
  const me = P(S.me), h = isHost();
  const skip = (t) => (h ? `<div><button class="btn alt small" data-do="skip">${t}</button></div>` : '');
  if (S.phase === 'speak') {
    const sp = P(S.speaker);
    if (S.speaker === S.me) {
      return `<section class="act mine"><h2>Сенің кезегің</h2>${S.opened
        ? `<p>Картаң ашылды. Енді бункерге не үшін керек екеніңді айт.</p><button class="btn" data-do="done">Сөзімді аяқтадым</button>`
        : `<p>${S.round === 1 ? 'Бірінші айналымда бәрі мамандығын ашады. Төмендегі «Мамандық» картасын бас.' : 'Төменнен бір картаңды таңдап, бәріне аш.'}</p>`}</section>`;
    }
    const o = sp.last && S.opened && sp.cards?.[sp.last];
    return `<section class="act"><h2>${esc(sp.name)} сөйлеп жатыр</h2><p>${o ? `${S.types[sp.last]}: <b>${esc(o)}</b>` : 'Қай картасын ашатынын таңдап жатыр.'}</p>${skip('Кезекті өткізу')}</section>`;
  }
  if (S.phase === 'discuss') {
    return `<section class="act"><h2>Ортақ талқылау</h2><p>${S.toElim ? `Кім артық? Талқылаудан кейін ${S.toElim} адам бункерден шығады.` : 'Бұл айналымда ешкім шықпайды. Бір-біріңе сұрақ қойыңдар.'}</p>${skip(S.toElim ? 'Дауыс беруге көшу' : 'Келесі айналым')}</section>`;
  }
  if (S.phase === 'vote') {
    const can = me.inGame && me.alive;
    return `<section class="act ${can && !S.myVote ? 'mine' : ''}"><h2>${S.revote ? 'Қайта дауыс беру' : 'Кім сыртта қалады?'}</h2>
      <p>${can ? (S.myVote ? 'Дауысың қабылданды. Бәрі біткенше өзгерте аласың.' : 'Бір адамды таңда.') : 'Ойыншылар дауыс беріп жатыр.'} <span class="dim">Дауыс бергені: ${S.voted.length} / ${S.players.filter((p) => p.alive).length}</span></p>
      <div class="vote">${S.candidates.map((id) => `<button data-do="vote" data-id="${id}" aria-pressed="${S.myVote === id}" ${!can || id === S.me ? 'disabled' : ''}>${esc(P(id).name)}${id === S.me ? ' (сен)' : ''}</button>`).join('')}</div></section>`;
  }
  const r = S.result, max = Math.max(1, ...Object.values(r.count));
  const who = (id) => Object.entries(r.votes).filter(([, t]) => t === id).map(([f]) => P(f).name).join(', ');
  return `<section class="act"><h2>${r.tie ? 'Дауыс тең бөлінді' : `${esc(P(r.out).name)} сыртта қалды`}</h2>
    <p>${r.tie ? 'Тең түскендер арасында қайта дауыс беріледі.' : r.lot ? 'Дауыс қайтадан тең түсті, сондықтан жеребе шешті.' : r.out === S.me ? 'Енді ойынды бақылаушы болып көресің.' : 'Оның барлық картасы ашылды.'}</p>
    <ul class="tally">${Object.entries(r.count).sort((a, b) => b[1] - a[1]).map(([id, c]) => `<li class="${id === r.out ? 'out' : ''}"><b>${esc(P(id).name)}</b><b>${c}</b><div class="bar"><span style="width:${(c / max) * 100}%"></span></div>${who(id) ? `<small>Дауыс бергендер: ${esc(who(id))}</small>` : ''}</li>`).join('')}</ul>${skip('Әрі қарай')}</section>`;
}

function mineView() {
  if (!S.mine) return '<p>Ойын басталып кеткен. Қазір бақылаушысың, келесі ойынға автоматты түрде қосыласың.</p>';
  const m = S.mine, turn = S.phase === 'speak' && S.speaker === S.me && !S.opened, alive = P(S.me).alive;
  const cards = Object.entries(m.cards).map(([k, c]) => {
    const can = turn && !c.open && (S.round > 1 || m.cards.prof.open || k === 'prof');
    const fresh = prev?.mine && !prev.mine.cards[k].open && c.open ? 'flip' : '';
    const inner = `<small>${S.types[k]}</small><b>${esc(c.text)}</b><i>${c.open ? 'Ашық' : can ? 'Ашу үшін бас' : 'Тек сен көресің'}</i>`;
    return can ? `<button class="card" data-do="open" data-card="${k}">${inner}</button>` : `<div class="card ${c.open ? 'open' : ''} ${fresh}">${inner}</div>`;
  }).join('');
  const s = m.special, now = ['speak', 'discuss'].includes(S.phase);
  return `<h2>Менің карталарым</h2><div class="cards">${cards}</div>
    ${alive || s.used ? `<div class="special ${s.used ? 'used' : ''}"><small>Арнайы карта${s.used ? ' (қолданылды)' : ''}</small><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p>
    ${s.used ? '' : `<button class="btn" data-do="special" ${now ? '' : 'disabled'}>Қолдану</button>`}</div>` : ''}
    ${m.notes.length ? `<div class="act"><h3>Құпия дерек</h3><ul class="notes">${m.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}`;
}
function fileView(p) {
  const known = Object.entries(p.cards).filter(([, v]) => v), hid = Object.keys(p.cards).length - known.length;
  const old = prev?.players.find((x) => x.id === p.id);
  const dl = `<dl>${known.map(([k, v]) => `<div class="${old?.cards && !old.cards[k] && p.alive && S.phase !== 'final' ? 'fresh' : ''}"><dt>${S.types[k]}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const tags = [p.id === S.me && 'сен', !p.online && p.alive && 'байланыс жоқ', p.immune && 'қорғаныста'].filter(Boolean).join(', ');
  const kick = isHost() && p.id !== S.me && p.alive && !p.online && S.phase !== 'final' ? `<button class="x" data-do="kick" data-id="${p.id}" style="color:var(--ink2);justify-self:start">Ойыннан шығару</button>` : '';
  if (!p.alive) return `<article class="file out"><header><h3>${esc(p.name)}</h3><span class="tag r">${p.outRound}-айналымда шықты</span></header><details data-file="${p.id}" ${openFiles.has(p.id) ? 'open' : ''}><summary>Карталарын көру</summary>${dl}</details></article>`;
  return `<article class="file ${S.speaker === p.id && S.phase === 'speak' ? 'now' : ''}"><header><h3>${esc(p.name)}</h3><span class="tag">${tags}</span></header>${dl}${hid ? `<p class="tag">Жабық карта: ${hid}</p>` : ''}${kick}</article>`;
}
function filesView() {
  const l = S.players.filter((p) => p.inGame);
  return `<h2>Ойыншылар</h2><p class="dim">Ойында ${l.filter((p) => p.alive).length} адам, бункерде ${S.capacity} орын</p>
  <div class="files">${[...l.filter((p) => p.alive), ...l.filter((p) => !p.alive)].map(fileView).join('')}</div>`;
}
function bunkerView() {
  return `<div class="stack"><h2>${esc(S.cat.name)}</h2><p>${esc(S.cat.text)}</p>
    <p class="dim">Бункерде болатын уақыт: ${S.cat.months} ай<br>Тірі қалған халық: ${S.cat.left}</p></div>
    <div><h3 style="margin-bottom:10px">Бункер туралы дерек</h3><ul class="facts">${S.facts.map((f, i) => `<li class="${f ? '' : 'dim'}">${f ? esc(f) : `${i + 1}-айналымда ашылады`}</li>`).join('')}</ul></div>
    <div><h3 style="margin-bottom:10px">Ойын барысы</h3><ul class="log">${S.log.slice().reverse().map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
    <div><button class="x" data-do="leave">Ойыннан шығу</button></div>`;
}
function finalView() {
  const r = S.report, team = S.players.filter((p) => p.alive);
  const rest = S.players.filter((p) => p.inGame && !p.alive);
  return `<main class="final"><div><p class="dim">Аман қалу мүмкіндігі</p><p class="big">${r.chance}%</p><h2 style="margin-top:14px">${r.verdict}</h2>
    <p style="margin-top:8px">${esc(S.cat.name)}, ${S.cat.months} ай. Бункерге кіргендер: ${esc(team.map((p) => p.name).join(', '))}.</p></div>
    ${isHost() ? '<button class="btn" data-do="again">Қайта ойнау</button>' : '<p class="dim">Жүргізуші жаңа ойын ашқанша күт.</p>'}
    <ul class="checks">${r.checks.map((c) => `<li class="${c.ok ? '' : 'no'}"><span class="m" aria-hidden="true">${c.ok ? '✓' : '✕'}</span><div><b>${c.title}${c.vital ? ' (бұл апатта өте маңызды)' : ''}</b><p>${c.text}</p>${c.src.length ? `<small>${esc(c.src.join(', '))}</small>` : ''}</div></li>`).join('')}
    ${r.ill.length ? `<li class="no"><span class="m" aria-hidden="true">✕</span><div><b>Ауыр науқас</b><p>Емдейтін ештеңе жоқ, ал ауырып жүргендер: ${esc(r.ill.join(', '))}</p></div></li>` : ''}</ul>
    <h2>Бункерге кіргендер</h2><div class="files">${team.map(fileView).join('')}</div>
    ${rest.length ? `<h2>Сыртта қалғандар</h2><div class="files">${rest.map(fileView).join('')}</div>` : ''}
    <div><button class="x" data-do="leave">Бөлмеден шығу</button></div></main>`;
}
function render() {
  if (!S) return;
  if (S.phase === 'deal') return dealView();
  const act0 = document.activeElement, key = act0?.dataset?.do && [act0.dataset.do, act0.dataset.id, act0.dataset.tab, act0.dataset.card];
  const banner = lost ? '<div class="lost">Байланыс үзілді, қайта қосылып жатыр…</div>' : '';
  if (S.phase === 'lobby') {
    // Ашық тұрған тізімді жаңарту кезінде жауып алмау
    if (act0?.dataset?.set && !lost) { const l = act0.dataset.set; app.innerHTML = lobby(); $(`[data-set=${l}]`)?.focus(); return; }
    app.innerHTML = banner + lobby();
  } else if (S.phase === 'final') app.innerHTML = banner + finalView();
  else {
    const phase = { speak: 'Кезекпен сөйлеу', discuss: 'Талқылау', vote: 'Дауыс беру', result: 'Нәтиже' }[S.phase];
    const pane = (k, html) => `<div class="pane ${tab === k ? 'on' : ''}">${html}</div>`;
    const t = (k, n) => `<button data-do="tab" data-tab="${k}" aria-pressed="${tab === k}">${n}</button>`;
    app.innerHTML = `${banner}<div class="top"><div class="t"><h2>${phase}</h2><p>${S.round}-айналым / ${S.rounds}, бөлме ${S.code}</p></div><div class="clock" id="clock"></div>${soundBtn()}</div>
      <main class="game">${action()}${pane('bunker', bunkerView())}${pane('all', filesView())}${pane('me', mineView())}</main>
      <nav class="tabs">${t('me', 'Картам')}${t('all', 'Ойыншылар')}${t('bunker', 'Бункер')}</nav>`;
    tick();
  }
  if (key) [...document.querySelectorAll('[data-do]')].find((e) => e.dataset.do === key[0] && e.dataset.id === key[1] && e.dataset.tab === key[2] && e.dataset.card === key[3])?.focus({ preventScroll: true });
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
  door() { if (!this.ready()) return; const t = this.ctx.currentTime; this.tone(t, 110, 0.7, 0.5, 'sine', 42); this.hiss(t, 0.3, 500, 120, 0.7, 0.6); },
  join() { if (this.ready()) this.tone(this.ctx.currentTime, 660, 0.12, 0.1, 'triangle', 880); },
};
for (const ev of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(ev, () => sfx.unlock(), { passive: true });
const soundBtn = () => `<button class="snd" data-do="sound" aria-pressed="${sfx.on}">Дыбыс: ${sfx.on ? 'қосулы' : 'өшірулі'}</button>`;
function sounds() {
  if (!prev) return;
  const opened = (s) => s.players.reduce((n, p) => n + (p.cards && p.alive ? Object.values(p.cards).filter(Boolean).length : 0), 0);
  if (S.phase === 'lobby' && prev.phase === 'lobby' && S.online > prev.online) sfx.join();
  if (S.phase === 'result' && prev.phase !== 'result' && S.result.out) return sfx.door();
  if (S.phase === 'final' && prev.phase !== 'final') return sfx.door();
  if (S.phase !== 'lobby' && prev.cat && opened(S) > opened(prev)) sfx.flip();
  if (S.phase === 'speak' && S.speaker === S.me && !(prev.phase === 'speak' && prev.speaker === prev.me)) sfx.turn();
}

// ---- карта тарату ----
let dealRun = 0;
function dealView() {
  if ($('#deal')) return;
  const seats = S.players.filter((p) => p.inGame), my = seats.findIndex((p) => p.id === S.me), n = seats.length;
  const order = my < 0 ? seats : [...seats.slice(my), ...seats.slice(0, my)];
  const pos = order.map((_, i) => { const a = Math.PI / 2 + (i / n) * Math.PI * 2; return [50 + 39 * Math.cos(a), 48 + 39 * Math.sin(a)]; });
  app.innerHTML = `<main class="deal" id="deal"><div class="row"><h2 id="dealT">Колода араласып жатыр</h2>${soundBtn()}</div>
    <div class="table" id="table"><div class="deck" id="deck"><span class="back"></span><span class="back"></span><span class="back"></span></div>
    ${order.map((p, i) => `<div class="seat ${p.id === S.me ? 'me' : ''}" style="left:${pos[i][0]}%;top:${pos[i][1]}%"><div class="pile"></div><span>${esc(p.name)}</span></div>`).join('')}</div>
    <div class="hand" id="hand"></div></main>`;
  runDeal(++dealRun, n);
}
async function runDeal(run, n) {
  const until = endAt, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const live = () => run === dealRun && S?.phase === 'deal' && $('#deal');
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const full = until - performance.now() > 9500; // кеш қосылған адамға бірден қолындағы карталары көрсетіледі
  if (full && !calm) {
    sfx.shuffle();
    const [a, , c] = $('#deck').children;
    for (const [el, d] of [[a, -1], [c, 1]]) el.animate([{ transform: 'none' }, { transform: `translateX(${d * 34}px) rotate(${d * 9}deg)` }, { transform: 'none' }], { duration: 560, iterations: 2, easing: 'ease-in-out' });
    await wait(1250); if (!live()) return;
    $('#dealT').textContent = 'Карта таратылып жатыр';
    const piles = [...document.querySelectorAll('.pile')], total = n * 9, gap = Math.min(95, 4600 / total);
    const t0 = performance.now(); let done = 0, lastSound = 0;
    while (done < total) {
      const due = Math.min(total, Math.floor((performance.now() - t0) / gap) + 1);
      for (; done < due; done++) throwCard(piles[done % n], done);
      if (performance.now() - lastSound > 62) { sfx.deal(); lastSound = performance.now(); }
      await wait(Math.max(12, gap)); if (!live()) return;
    }
    $('#deck').style.visibility = 'hidden';
    await wait(350); if (!live()) return;
  }
  if (!S.mine) { $('#dealT').textContent = 'Карталар таратылды'; return; }
  $('#dealT').textContent = 'Сенің карталарың';
  $('#table').hidden = true;
  $('#hand').innerHTML = Object.entries(S.mine.cards).map(([k, c]) => `<div class="hc"><div class="in"><span class="back"></span><div class="card"><small>${S.types[k]}</small><b>${esc(c.text)}</b></div></div></div>`).join('');
  await wait(450);
  for (const el of document.querySelectorAll('.hc')) { if (!live()) return; el.classList.add('up'); sfx.flip(); await wait(210); }
}
function throwCard(pile, i) {
  const el = document.createElement('span'); el.className = 'back';
  const rot = (Math.random() - 0.5) * 26; el.style.transform = `rotate(${rot}deg)`;
  pile.append(el);
  while (pile.children.length > 5) pile.firstChild.remove();
  const a = $('#deck').getBoundingClientRect(), b = pile.getBoundingClientRect();
  el.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) rotate(${rot - 200}deg)` }, { transform: `rotate(${rot}deg)` }], { duration: 230, easing: 'cubic-bezier(.2,.7,.3,1)' });
}

// ---- терезелер ----
let modalFrom = null;
function modal(html) { modalFrom = document.activeElement; $('#modal').innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; $('#modal button')?.focus(); }
function closeModal() { $('#modal').innerHTML = ''; if (modalFrom?.isConnected) modalFrom.focus(); modalFrom = null; }
function confirmBox(title, text, yes, fn) {
  modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn red" id="yes">${esc(yes)}</button><button class="btn alt" data-do="close">Болдырмау</button>`);
  $('#yes').onclick = () => { closeModal(); fn(); };
}

async function go(kind) {
  const name = $('#name').value.trim(), room = $('#code').value.trim();
  if (!name) { toast('Алдымен атыңды жаз'); return $('#name').focus(); }
  if (kind === 'join' && !/^\d{4}$/.test(room)) { toast('4 таңбалы бөлме кодын жаз'); return $('#code').focus(); }
  store.set('bunkerName', name);
  try { enter(await post(kind, { name, room })); } catch (e) { toast(e.message); }
}
const actions = {
  sound: () => { sfx.toggle(); document.querySelectorAll('[data-do=sound]').forEach((b) => { b.outerHTML = soundBtn(); }); },
  create: () => go('create'),
  start: () => act('start'), done: () => act('done'), again: () => act('again'),
  skip: () => act('skip', { step: S.step }),
  open: (d) => act('open', { card: d.card }),
  vote: (d) => act('vote', { id: d.id }),
  tab: (d) => { tab = d.tab; render(); },
  close: closeModal,
  target: (d) => { closeModal(); act('special', { id: d.id }); },
  kick: (d) => confirmBox(`${P(d.id).name} шығарылсын ба?`, S.phase === 'lobby' ? 'Кодпен қайта кіре алады.' : 'Бұл ойынға қайта қосыла алмайды.', 'Шығару', () => act('kick', { id: d.id })),
  leave: () => confirmBox('Шығасың ба?', S.phase === 'lobby' || S.phase === 'final' ? 'Бөлмеге кодпен қайта кіруге болады.' : 'Кейіпкерің бункерден шығады, бұл ойынға қайта қосыла алмайсың.', 'Шығу', async () => { await act('leave'); leaveLocal(); }),
  special: () => {
    const s = S.mine.special;
    if (!s.target) return confirmBox(s.title, `${s.text} Карта бір рет қана қолданылады.`, 'Қолдану', () => act('special'));
    modal(`<h2>${esc(s.title)}</h2><p>${esc(s.text)}</p><div class="vote">${S.players.filter((p) => p.alive && p.id !== S.me).map((p) => `<button data-do="target" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div><button class="btn alt" data-do="close">Болдырмау</button>`);
  },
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
document.addEventListener('submit', (e) => { e.preventDefault(); go(/^\d{4}$/.test($('#code').value.trim()) ? 'join' : 'create'); });
document.addEventListener('change', (e) => { const k = e.target.dataset.set; if (k) act('settings', { [k]: +e.target.value }); });
document.addEventListener('toggle', (e) => { const id = e.target.dataset?.file; if (id) openFiles[e.target.open ? 'add' : 'delete'](id); }, true);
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
