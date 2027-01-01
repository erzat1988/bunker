'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app'), SLUG = document.body.dataset.game, META = PARTY[SLUG];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};
const setUrl = (u) => { try { history.replaceState(null, '', u); } catch {} };
let sess = null, S = null, prev = null, es = null, endAt = 0, lost = false, retry = null, pad = null, screenKey = null;
const UI = {}; // ойындар беті games.js ішінде
const DO = {}; // батырма әрекеттері
const SEND = {}; // ерекше жіберілетін формалар

async function post(path, body) {
  let r, j;
  try { r = await fetch('/party/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); j = await r.json(); }
  catch { throw new Error('Байланыс жоқ, қайта көр'); }
  if (!r.ok) throw new Error(j.error || 'Қате шықты');
  return j;
}
// Ойын әрекеттері кезең нөмірімен (seq) кетеді: кешіккен сұрау келесі кезеңге түспейді
const act = (type, extra) => post('act', { ...sess, type, ...extra }).then(() => true, (e) => { toast(e.message); return false; });
const move = (type, extra) => act(type, { seq: S.seq, ...extra });
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3000); }

// ---- байланыс ----
function connect() {
  es?.close(); clearTimeout(retry);
  es = new EventSource(`/party/api/events?room=${sess.room}&token=${sess.token}`);
  es.onmessage = (e) => {
    lost = false; prev = S; S = JSON.parse(e.data);
    endAt = S.left === null ? 0 : performance.now() + S.left;
    render();
  };
  es.addEventListener('ops', (e) => { if (pad && UI[SLUG].live) JSON.parse(e.data).forEach((o) => pad.apply(o)); });
  es.addEventListener('canvas', (e) => { strokes = JSON.parse(e.data); if (pad && UI[SLUG].live) pad.set(strokes); });
  es.addEventListener('gone', () => { leaveLocal(); toast('Бөлме жабылған немесе сені шығарып жіберді'); });
  es.onerror = () => {
    lost = true; $('#lost')?.removeAttribute('hidden');
    if (es && es.readyState === 2) { clearTimeout(retry); retry = setTimeout(() => sess && connect(), 3000); }
  };
}
let strokes = [];
function leaveLocal() {
  es?.close(); es = null; clearTimeout(retry); sess = S = prev = null; lost = false; screenKey = null; dropPad(); store.set('party', null);
  setUrl('/' + SLUG); closeModal(); home();
}
function enter(r) {
  store.set('party', JSON.stringify(r));
  if (r.game !== SLUG) { location.href = `/${r.game}?room=${r.room}`; return; } // код басқа ойындікі
  sess = { room: r.room, token: r.token };
  setUrl(`/${SLUG}?room=${r.room}`); app.innerHTML = '<div class="lobby"><p>Қосылып жатыр…</p></div>'; connect();
}

// ---- басты бет ----
function home(mode) {
  const code = new URLSearchParams(location.search).get('room') || '', invited = /^\d{4}$/.test(code);
  if (typeof mode !== 'string') mode = invited ? 'join' : '';
  document.title = `${META.name}: қазақша онлайн ойын`;
  const name = `<label>Атың<input id="name" maxlength="16" autocomplete="given-name" value="${esc(store.get('bunkerName'))}"></label>`;
  const back = '<button class="x" type="button" data-do="home">Артқа</button>';
  const body = mode === 'create' ? `<form id="f" data-mode="create"><h2>Бөлме ашу</h2>${name}<button class="btn">Бөлме ашу</button>${back}</form>`
    : mode === 'join' ? `<form id="f" data-mode="join"><h2>Бөлмеге кіру</h2><label>Бөлме коды<input class="code" id="code" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000" value="${invited ? code : ''}"></label>${name}<button class="btn">Бөлмеге кіру</button>${back}</form>`
      : '<div class="picks"><button class="btn" data-do="openForm">Бөлме ашу</button><button class="btn alt" data-do="joinForm">Бөлмеге кіру</button></div>';
  app.innerHTML = `<main class="home ${mode ? 'formed' : ''}"><a class="games" href="/">← Басқа ойындар</a>
    <div class="hero"><img class="emblem" src="/party/art/${SLUG}.svg" alt="" width="220" height="220"><h1>${META.name}</h1><p class="lead">${META.lead}</p></div>${body}
    <section class="rules"><h2>Қалай ойналады</h2><p class="dim">${crowd()}</p>${rulesList()}</section></main>`;
  if (mode) { const c = $('#code'); (c && !c.value ? c : $('#name').value ? null : $('#name'))?.focus(); }
}
const crowd = () => `${META.min === META.max ? META.min : `${META.min}–${META.max}`} адам. ${META.min === 1 ? 'Бөлме ашып, жалғыз ойнай бересің немесе достарыңды шақырасың.' : 'Әркім өз телефонынан кіреді.'}`;
const rulesList = () => `<ol>${META.rules.map((r) => `<li>${r}</li>`).join('')}</ol>`;

// ---- бөлме ----
const isHost = () => S.host === S.me;
const P = (id) => S.players.find((p) => p.id === id) || { name: '—' };
const nm = (id) => esc(P(id).name);
const inGame = () => S.players.filter((p) => p.inGame);
function lobby() {
  const h = isHost(), n = S.players.filter((p) => p.online).length, need = META.min - n;
  return `<main class="lobby"><div class="stack">
    <div class="ticket"><div><p class="small">Бөлме коды</p><p class="big">${S.code}</p><p class="small">Кодты айт немесе QR-ды көрсет</p></div>
      <img src="/party/api/qr?room=${S.code}" alt="Бөлмеге кіретін QR-код" width="124" height="124"></div>
    <button class="btn alt" data-do="share">Сілтемені жіберу</button>
    ${h ? `<div class="sets">${Object.entries(META.settings).map(([k, s]) => `<label>${s.label}<select data-set="${k}">${s.opts.map(([v, t]) => `<option value="${v}" ${v === S.settings[k] ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}</div>
      <button class="btn" data-do="start" ${need > 0 ? 'disabled' : ''}>${need > 0 ? `Тағы ${need} адам керек` : 'Ойынды бастау'}</button>
      <button class="x" data-do="lock">${S.locked ? 'Бөлме жабық. Қайта ашу' : 'Бөтен адам кірмес үшін бөлмені жабу'}</button>`
    : `<p>${need > 0 ? `Бастау үшін тағы ${need} адам керек.` : `Жүргізуші ${nm(S.host)} ойынды бастағанша күт.`}</p>`}
  </div><div class="stack"><div><h2>Ойыншылар: ${S.players.length}</h2>${people(h)}</div>
    <details><summary>Қалай ойналады</summary>${rulesList()}</details>
    <button class="x" data-do="leave">Бөлмеден шығу</button></div></main>`;
}
const people = (kick) => `<ul class="names">${S.players.map((p) => `<li class="${p.online ? '' : 'off'}"><span>${esc(p.name)}</span>
  <span class="dim">${[p.id === S.me && 'сен', p.id === S.host && 'жүргізуші', !p.online && 'байланыс жоқ'].filter(Boolean).join(', ')}</span>
  ${kick && p.id !== S.me ? `<button class="x" data-do="kick" data-id="${p.id}" aria-label="${esc(p.name)} ойыншысын шығару">Шығару</button>` : ''}</li>`).join('')}</ul>`;

// ---- ойын экраны ----
// screen() кезең ауысқанда бір рет салынады (енгізу өрісі мен сурет тақтасы бұзылмауы үшін),
// slots() әр жаңаруда тек өзгерген бөліктерді ауыстырады.
function render() {
  if (!S) return;
  const ui = UI[SLUG];
  let scr;
  if (S.phase === 'lobby') scr = { key: 'lobby', html: '<div data-slot="lobby"></div>' };
  else if (S.phase === 'final') scr = { key: 'final', html: `<main class="final"><div data-slot="final"></div><div class="stack"><div data-slot="again"></div><a class="btn alt" href="/">Басқа ойын таңдау</a><button class="x" data-do="leave">Бөлмеден шығу</button></div></main>` };
  else { scr = ui.screen(); scr.html = `<div class="play ${scr.cls || ''}"><header class="bar"><div><h2 data-slot="title"></h2><p data-slot="sub"></p></div><span class="clock" id="clock"></span><button class="menu" data-do="menu">Мәзір</button></header>${scr.html}</div>`; }
  if (scr.key !== screenKey) {
    ui.leave?.(); dropPad(); closeModal(); screenKey = scr.key;
    app.innerHTML = '<div class="lost" id="lost" hidden>Байланыс үзілді, қайта қосылып жатыр…</div>' + scr.html;
    fill(ui); scrollTo(0, 0); scr.mount?.();
    if (S.g && S.phase !== 'final' && ui.mine()) navigator.vibrate?.(150);
  } else fill(ui);
  $('#lost').hidden = !lost;
  document.title = S.g && S.phase !== 'final' && ui.mine() ? `Сенің кезегің! ${META.name}` : META.name;
  tick();
}
function fill(ui) {
  const slots = S.phase === 'lobby' ? { lobby: lobby() }
    : S.phase === 'final' ? { final: ui.final(), again: isHost() ? '<button class="btn" data-do="again">Қайта ойнау</button>' : '<p class="dim">Жүргізуші жаңа ойын ашқанша күт.</p>' }
      : ui.slots();
  for (const [k, html] of Object.entries(slots)) {
    const el = $(`[data-slot="${k}"]`); if (!el || el._h === html) continue;
    const f = document.activeElement, key = el.contains(f) ? f.dataset.do ? `[data-do="${f.dataset.do}"]${f.dataset.id ? `[data-id="${f.dataset.id}"]` : ''}` : f.dataset.set && `[data-set="${f.dataset.set}"]` : '';
    const stick = el.classList.contains('feed');
    const open = $('details[open]', el);
    el._h = html; el.innerHTML = html;
    if (open && $('details', el)) $('details', el).open = true;
    if (key) $(key, el)?.focus({ preventScroll: true });
    if (stick) el.scrollTop = el.scrollHeight;
  }
}
function dropPad() { pad?.ro.disconnect(); pad = null; }
let flushed = 0;
function tick() {
  if (S && endAt && endAt - performance.now() < 1000 && flushed !== S.seq) { flushed = S.seq; UI[SLUG].flush?.(); }
  const el = $('#clock'); if (!el) return;
  const s = endAt ? Math.max(0, Math.ceil((endAt - performance.now()) / 1000)) : 0;
  el.textContent = endAt ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
  el.classList.toggle('low', s <= 10);
}
setInterval(tick, 250);

// ---- ортақ бөлшектер ----
const chatHtml = () => S.chat.map((c) => (c.sys ? `<p class="good">${esc(c.text)}</p>` : `<p class="${c.soft ? 'soft' : ''}"><b>${esc(c.name)}</b> ${esc(c.text)}${c.close ? ' <em>Өте жақын!</em>' : ''}</p>`)).join('') || '<p class="dim">Чат әзірге бос.</p>';
const chatBox = (ph) => `<div class="feed" data-slot="chat" role="log" aria-label="Чат"></div><form class="line" data-send="chat"><input name="t" maxlength="160" autocomplete="off" autocapitalize="off" enterkeyhint="send" placeholder="${ph}" aria-label="${ph}"><button class="btn">Жіберу</button></form>`;
const readyBtn = (label) => (S.watching ? '' : S.g.ok?.[S.me] ? '<p class="wait">Қалғандарын күтіп отырмыз…</p>' : `<button class="btn" data-do="ok">${label}</button>`);
const ranks = (gain) => { let place = 0, last = null; return `<ol class="rank">${inGame().sort((a, b) => b.score - a.score).map((p, i) => { if (p.score !== last) { place = i + 1; last = p.score; } return `<li class="${p.id === S.me ? 'me' : ''}"><i>${place}</i><span>${esc(p.name)}</span>${gain ? `<small>${gain[p.id] ? '+' + gain[p.id] : ''}</small>` : ''}<b>${p.score}</b></li>`; }).join('')}</ol>`; };
const winners = () => { const l = inGame(); if (l.length === 1) return `<p class="dim">Ұпайың</p><p class="win">${l[0].score}</p>`; const top = Math.max(...l.map((p) => p.score)); const w = l.filter((p) => p.score === top); return top > 0 ? `<p class="dim">${w.length > 1 ? 'Жеңімпаздар' : 'Жеңімпаз'}</p><p class="win">${w.map((p) => esc(p.name)).join(', ')}</p>` : '<p class="win">Ойын аяқталды</p>'; };
// Уақыт аяқталғанда жартылай жауап жоғалмауы үшін жазған не салған дүние үздіксіз сақталады
function saver(fn, ms) { let t = null; const run = () => { clearTimeout(t); t = null; fn(); }; return { soon() { t ??= setTimeout(run, ms); }, stop() { clearTimeout(t); t = null; }, now: run }; }
const pics = new Map();
async function loadPics() {
  for (const el of $$('canvas[data-pic]')) {
    if (el._on) continue; el._on = true;
    const id = el.dataset.pic;
    if (!pics.has(id)) pics.set(id, fetch(`/party/api/pic?room=${sess.room}&token=${sess.token}&id=${id}`).then((r) => { if (!r.ok) throw 0; return r.json(); }));
    try { const s = await pics.get(id); if (el.isConnected) new Pad(el).set(s); } catch { pics.delete(id); el._on = false; toast('Сурет ашылмады, бетті жаңарт'); }
  }
}

// ---- терезе мен батырмалар ----
function modal(html) { $('#modal').innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; $('#modal button')?.focus({ preventScroll: true }); }
function closeModal() { $('#modal').innerHTML = ''; }
Object.assign(DO, {
  home() { setUrl('/' + SLUG); home(''); }, openForm() { home('create'); }, joinForm() { home('join'); },
  close: closeModal, lock() { act('lock'); }, start() { act('start'); }, again() { act('again'); }, kick(b) { closeModal(); act('kick', { id: b.dataset.id }); },
  ok() { move('ok'); }, next() { move('next'); },
  async share() {
    const url = `${location.origin}/${SLUG}?room=${S.code}`;
    try { if (navigator.share) await navigator.share({ title: META.name, text: `«${META.name}» ойнайық! Бөлме коды: ${S.code}`, url }); else { await navigator.clipboard.writeText(url); toast('Сілтеме көшірілді'); } }
    catch (e) { if (e.name !== 'AbortError') modal(`<h2>Сілтеме</h2><input readonly value="${url}"><button class="btn" data-do="close">Жабу</button>`); }
  },
  menu() {
    modal(`<h2>${META.name}</h2><button class="btn" data-do="close">Ойынға оралу</button><details><summary>Қалай ойналады</summary>${rulesList()}</details>
      <div><h3>Ойыншылар</h3>${people(isHost())}</div>${isHost() ? '<button class="btn alt" data-do="askEnd">Ойынды аяқтау</button>' : ''}<button class="x" data-do="leave">Бөлмеден шығу</button>`);
  },
  askEnd() { modal('<h2>Ойынды бәріне аяқтаймыз ба?</h2><button class="btn red" data-do="end">Иә, аяқтау</button><button class="btn alt" data-do="close">Жоқ</button>'); },
  end() { closeModal(); act('end'); },
  leave() { if (S.phase === 'lobby' || S.phase === 'final' || S.watching) return DO.leaveNow(); modal('<h2>Ойыннан шығасың ба?</h2><p>Бұл ойынға қайта орала алмайсың.</p><button class="btn red" data-do="leaveNow">Иә, шығу</button><button class="btn alt" data-do="close">Қалу</button>'); },
  leaveNow() { const s = sess; leaveLocal(); post('act', { ...s, type: 'leave' }).catch(() => {}); },
  color(b) { press(b); pad.color = +b.dataset.i; }, size(b) { press(b); pad.size = +b.dataset.i; },
  undo() { if (pad.strokes.length) pad.do(['u']); }, wipe() { if (pad.strokes.length) pad.do(['c']); },
});
function press(b) { for (const x of b.parentElement.querySelectorAll('[aria-pressed]')) x.setAttribute('aria-pressed', x === b); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) DO[b.dataset.do]?.(b); else if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
document.addEventListener('change', (e) => { const k = e.target.dataset?.set; if (k) act('set', { key: k, value: +e.target.value }); });
document.addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'f') {
    const name = $('#name').value.trim(), b = $('.btn', f);
    if (!name) { toast('Атыңды жаз'); return $('#name').focus(); }
    store.set('bunkerName', name); b.disabled = true;
    try { enter(f.dataset.mode === 'create' ? await post('create', { game: SLUG, name }) : await post('join', { room: $('#code').value.trim(), name })); } catch (x) { toast(x.message); b.disabled = false; }
  } else if (f.dataset.send) {
    const i = f.elements.t, t = i.value.trim(); if (!t) return;
    i.value = ''; const ok = SEND[f.dataset.send] ? await SEND[f.dataset.send](t) : f.dataset.send === 'chat' ? await act('chat', { text: t }) : await move(f.dataset.send, { text: t });
    if (!ok && i.isConnected && !i.value) i.value = t;
  }
});
// Телефонда пернетақта ашылғанда экран биіктігі
const fitView = () => { document.documentElement.style.setProperty('--vh', (visualViewport?.height || innerHeight) + 'px'); if (document.activeElement?.closest?.('.fixed')) scrollTo(0, 0); };
visualViewport?.addEventListener('resize', fitView); addEventListener('resize', fitView); fitView();
addEventListener('DOMContentLoaded', () => {
  if (META.solo) return UI[SLUG].solo();
  const room = new URLSearchParams(location.search).get('room'); let s = null;
  try { s = JSON.parse(store.get('party')); } catch {}
  if (s && s.game === SLUG && (!room || room === s.room)) enter(s); else home();
});
