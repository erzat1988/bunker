'use strict';
// Ойын үстелі: карта, қол, жетон және олардың қозғалысы. Жалпы күй (S, prev, act, sfx) app.js ішінде.
const ICON = {
  prof: '<rect x="6" y="15" width="36" height="25" rx="4"/><path d="M17 15v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M6 26h36M24 23v6"/>',
  bio: '<circle cx="24" cy="15" r="8"/><path d="M8 42c0-10 7-15 16-15s16 5 16 15z"/>',
  health: '<path d="M24 41S6 31 6 18a9.5 9.5 0 0 1 18-4 9.5 9.5 0 0 1 18 4c0 13-18 23-18 23z"/><path d="M12 24h7l3-6 5 11 3-5h6"/>',
  hobby: '<path d="M31 5l10 10M36 10L24 23"/><path d="M25 21c-5-3-9 0-10 3-1 4-8 3-9 10-1 6 4 10 10 9 7-1 6-8 10-9 4-2 6-7 2-11z"/><circle cx="18" cy="32" r="3"/>',
  phobia: '<path d="M9 42V21a15 15 0 0 1 30 0v21l-5-4-5 4-5-4-5 4-5-4z"/><circle cx="18" cy="21" r="2.5"/><circle cx="30" cy="21" r="2.5"/><path d="M20 31c2-3 6-3 8 0"/>',
  trait: '<circle cx="24" cy="24" r="18"/><path d="M15 28c4 7 14 7 18 0M17 18v2M31 18v2"/>',
  fact: '<path d="M24 5l6 12 13 2-9.5 9 2.3 13L24 35l-11.8 6 2.3-13L5 19l13-2z"/>',
  bag: '<path d="M10 42V22a14 14 0 0 1 28 0v20z"/><path d="M18 9V6h12v3M15 30h18v12M15 30v12M18 20h12"/>',
  special: '<path d="M27 4L10 27h12l-3 17 19-25H25z"/>',
  bunker: '<circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="6"/><path d="M24 6v12M24 30v12M6 24h12M30 24h12"/>',
  cat: '<path d="M24 5l20 36H4z"/><path d="M24 18v11M24 34v1"/>',
};
const ic = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true">${ICON[k]}</svg>`;
const face = (k, label, text, cls = '', attr = '', tag = 'div') => `<${tag} class="pc k-${k} ${text.length > 30 ? 'long' : ''} ${cls}" ${attr}><span class="ix">${ic(k)}</span><span class="mid">${ic(k)}</span><small>${label}</small><b>${esc(text)}</b></${tag}>`;
const backCard = (cls = '') => `<div class="pc back ${cls}"><svg viewBox="0 0 48 48" aria-hidden="true">${ICON.bunker}</svg></div>`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

const T = {
  on: false, sel: null, aim: false, pending: null, tmp: null, queue: [], stage: null, showResult: false, run: 0,

  mount() {
    this.on = true;
    Object.assign(this, { sel: null, aim: false, pending: null, tmp: null, queue: [], stage: null, html: {}, showResult: false, hand: [] });
    app.innerHTML = `<div class="game" id="game"><header class="bar"><div><h2 id="ttl"></h2><p id="sub"></p></div><div class="clock" id="clock"></div><button class="menu" data-do="menu">Мәзір</button></header>
      <div class="felt" id="felt"><div class="rim"></div><div class="center" id="center"><button class="bunk" id="bunk" data-do="bunk" aria-label="Апат пен бункер карталарын көру"></button><div class="stage" id="stage"></div><div id="ctl"></div></div><div id="seats"></div></div>
      <div class="near"><div class="mine" id="mine"></div><div class="say" id="say"></div><div class="hand" id="hand"></div></div></div><div id="fly"></div>`;
    this.ro = new ResizeObserver(() => { this.layout(); this.fan(); });
    this.ro.observe($('#felt')); this.ro.observe($('#hand'));
    this.bindHand();
  },
  unmount() { if (!this.on) return; this.on = false; this.run++; clearTimeout(this.tmpT); this.ro.disconnect(); },
  patch(id, html) { if (this.html[id] === html) return false; this.html[id] = html; $('#' + id).innerHTML = html; return true; },

  // ---- күйге сай жаңарту ----
  update() {
    const fresh = !this.on;
    if (fresh) this.mount();
    const old = fresh ? null : prev;
    const phase = S.phase, me = P(S.me), mineTurn = phase === 'speak' && S.speaker === S.me;
    if (old && old.phase !== phase) { this.aim = false; this.showResult = false; }
    if (old && old.speaker !== S.speaker) { this.aim = false; }

    $('#game').className = `game ph-${phase} ${mineTurn && !S.opened ? 'myturn' : ''}`;
    $('#ttl').textContent = { deal: 'Карта тарату', speak: mineTurn ? 'Сенің кезегің' : `${P(S.speaker).name} сөйлеп жатыр`, discuss: 'Ортақ талқылау', vote: S.revote ? 'Қайта дауыс беру' : 'Дауыс беру', result: 'Дауыс нәтижесі' }[phase];
    $('#sub').textContent = lost ? 'Байланыс үзілді, қайта қосылып жатыр…' : phase === 'deal' ? `Бункерде ${S.capacity} орын` : `${S.round}-айналым / ${S.rounds}, бункерде ${S.capacity} орын`;

    if (phase === 'deal') { this.seats(); this.layout(); if (fresh || !this.dealing) this.deal(); return; }
    if (this.dealing) { this.dealing = false; this.run++; this.stage = null; this.html = {}; $('#stage').innerHTML = ''; }

    // Не өзгерді?
    if (S.round !== (old?.round || 0) && phase === 'speak') {
      if (S.round === 1) this.push({ id: 'cat', html: face('cat', 'Апат', S.cat.name), note: S.cat.text }, 5000, '#bunk');
      this.push({ id: 'f' + S.round, html: face('bunker', 'Бункер', S.facts[S.round - 1]) }, 3500, '#bunk');
    }
    if (old && S.event && S.event.n !== old.event?.n) this.push({ id: 'ev' + S.event.n, html: face('special', esc(P(S.event.by).name), S.event.title), note: S.event.text + (S.event.to ? ` Кімге: ${P(S.event.to).name}.` : '') }, 4500, this.spot(S.event.by), true);
    if (old) for (const p of S.players) {
      const o = old.players.find((x) => x.id === p.id);
      if (!p.cards || !o?.cards || !p.alive) continue;
      for (const k of KEYS()) if (p.cards[k] && !o.cards[k]) {
        if (phase === 'speak' && p.id === S.speaker && p.last === k) { this.dropTmp(); continue; }
        this.push({ id: p.id + k, owner: p.id, key: k, html: face(k, S.types[k], p.cards[k]), name: p.name }, 4000, this.spot(p.id));
      }
    }
    if (old && S.mine && old.mine && S.mine.notes.length > old.mine.notes.length) {
      modal(`<h2>Құпия дерек</h2><p>Мұны тек сен көресің.</p><ul class="notes">${S.mine.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul><button class="btn" data-do="close">Түсінікті</button>`);
    }
    if (!me.alive || (S.mine && this.sel && !this.handKeys().includes(this.sel))) { this.sel = null; this.aim = false; }

    if (old && (old.phase !== phase || old.round !== S.round || (mineTurn && old.speaker !== S.me))) this.announce(old);
    this.bunk(); this.drawStage(); this.seats(); this.layout(); this.drawHand(); this.say(); this.ctl();
    if (phase === 'result' && (fresh || old?.phase !== 'result')) this.countVotes();
  },

  // Кезең ауысқанын бүкіл экранға хабарлау
  announce(old) {
    const mine = S.phase === 'speak' && S.speaker === S.me, me = P(S.me);
    let a = null;
    if (S.phase === 'speak' && S.round !== old.round) a = [`${S.round}-айналым басталды`, mine ? 'Бірінші сен бастайсың. Картаңды таста!' : `Бірінші болып ${P(S.speaker).name} бастайды`];
    else if (mine) a = ['Сенің кезегің!', 'Картаңды үстелге таста'];
    else if (S.phase === 'discuss') a = ['Талқылау басталды', S.toElim ? 'Кім артық? Ойларыңды айтыңдар' : 'Бұл айналымда ешкім шықпайды'];
    else if (S.phase === 'vote') a = [S.revote ? 'Қайта дауыс беру' : 'Дауыс беру басталды', me.alive && me.inGame ? 'Жетоныңды артық ойыншыға қой' : 'Ойыншылар дауыс беріп жатыр'];
    if (!a) return;
    document.querySelector('.news')?.remove();
    const el = document.createElement('div');
    el.className = `news ${mine ? 'hot' : ''}`; el.setAttribute('role', 'status');
    el.innerHTML = `<b>${esc(a[0])}</b><span>${esc(a[1])}</span>`;
    $('#game').append(el); if (!mine) sfx.gong();
    setTimeout(() => el.remove(), 2400);
  },

  // ---- үстел ортасы ----
  bunk() {
    this.patch('bunk', face('cat', '', '', 'mini') + S.facts.map((f) => (f ? face('bunker', '', '', 'mini') : backCard('mini'))).join(''));
  },
  push(item, ms, from, first) {
    item.ms = ms; item.from = from;
    if (first) this.queue.unshift(item); else this.queue.push(item);
    if (!this.tmp) this.nextTmp();
  },
  nextTmp() {
    this.tmp = this.queue.shift() || null;
    clearTimeout(this.tmpT);
    if (this.tmp) this.tmpT = setTimeout(() => { this.tmp = null; this.nextTmp(); if (this.on && !this.tmp) { this.drawStage(); this.seats(); } }, this.tmp.ms);
    if (this.on && this.html.bunk) this.drawStage();
  },
  dropTmp() { this.queue = this.queue.filter((q) => q.id.startsWith('ev')); this.tmp = null; clearTimeout(this.tmpT); },
  wanted() {
    if (S.phase === 'result') return this.showResult ? { id: 'res', board: this.resultText() } : null;
    if (this.tmp) return this.tmp;
    if (S.phase === 'speak') {
      const p = P(S.speaker);
      if (S.opened && p.last && p.cards?.[p.last]) return { id: p.id + p.last + S.round, owner: p.id, key: p.last, html: face(p.last, S.types[p.last], p.cards[p.last]), name: p.name, from: this.spot(p.id) };
      return { id: 'wait' + S.speaker, board: S.speaker === S.me ? '<p class="go">Картаңды осында таста!</p>' : `<p class="go"><span>${esc(p.name)},</span> картаңды таста!</p>`, slot: true };
    }
    if (S.phase === 'discuss') return { id: 'disc', board: `<h3>${S.toElim ? 'Кім артық?' : 'Танысып алыңдар'}</h3><p>${S.toElim ? `Талқылаудан кейін ${S.toElim} адам бункерден шығады` : 'Бұл айналымда ешкім шықпайды'}</p>` };
    if (S.phase === 'vote') return { id: 'vote' + S.voted.length, board: `<h3>Кім сыртта қалады?</h3><p>Жетон қойғаны: ${S.voted.length} / ${S.players.filter((p) => p.alive).length}</p>` };
    return null;
  },
  resultText() {
    const r = S.result;
    return r.tie ? '<h3>Дауыс тең бөлінді</h3><p>Тең түскендер арасында қайта дауыс беріледі</p>'
      : `<h3 class="red">${esc(P(r.out).name)} сыртта қалды</h3><p>${r.lot ? 'Дауыс тағы тең түсті, жеребе шешті' : r.out === S.me ? 'Енді ойынды бақылап отырасың' : 'Атын басып, карталарын көр'}</p>`;
  },
  drawStage() {
    const w = this.wanted(), old = this.stage, el = $('#stage');
    if (w?.id === old?.id && (w?.html || w?.board) === (old?.html || old?.board)) return;
    if (old?.owner && old.html) this.fly(old.html, el.querySelector('.pc'), this.spot(old.owner), { to: 0.28, dur: 320 });
    document.querySelectorAll('#fly .in').forEach((x) => x.remove());
    this.stage = w;
    if (!w) { el.innerHTML = ''; return; }
    el.innerHTML = w.html ? `${w.name ? `<p class="who">${esc(w.name)}</p>` : ''}${w.html}${w.note ? `<p class="note">${esc(w.note)}</p>` : ''}` : `<div class="board ${w.slot ? 'slot' : ''}">${w.board}</div>`;
    if (w.html && w.id !== old?.id) {
      const pc = el.querySelector('.pc'), mine = w.owner === S.me && this.pending;
      const from = mine ? this.pending : w.from;
      if (mine) this.pending = null;
      pc.style.setProperty('--r', (Math.random() * 6 - 3).toFixed(1) + 'deg');
      if (!from) return;
      pc.style.visibility = 'hidden'; sfx.deal();
      this.fly(w.html, from, pc, { flip: !mine }).then(() => { pc.style.visibility = ''; });
    }
  },

  // ---- ойыншылар ----
  others() { const o = S.order.filter((id) => S.players.some((p) => p.id === id)), i = o.indexOf(S.me); return (i < 0 ? o : [...o.slice(i + 1), ...o.slice(0, i)]).map(P); },
  spot(id) { return id === S.me ? '#mine' : `#s-${id} .minis`; },
  minis(p) {
    const held = this.stage?.owner === p.id ? this.stage.key : null;
    const open = KEYS().filter((k) => p.cards[k] && k !== held), shut = KEYS().filter((k) => !p.cards[k]).length;
    return Array.from({ length: shut }, () => backCard('mini')).join('') + open.map((k) => face(k, '', '', 'mini op')).join('');
  },
  seats() {
    const list = this.others(), key = list.map((p) => p.id).join();
    if (this.html.order !== key) { this.html.order = key; $('#seats').innerHTML = list.map((p) => `<button class="seat" id="s-${p.id}" data-do="seat" data-id="${p.id}"><span class="minis"></span><span class="nm"></span><span class="st"></span><span class="chips"></span></button>`).join(''); this.seatH = {}; }
    for (const p of list) {
      const el = $('#s-' + p.id), can = this.targetable(p);
      el.className = `seat ${p.alive ? '' : 'out'} ${S.phase === 'speak' && S.speaker === p.id ? 'now' : ''} ${can ? 'can' : ''}`;
      const st = !p.alive ? 'Сыртта' : !p.online ? 'байланыс жоқ' : p.immune ? 'қорғаныста' : '';
      el.querySelector('.nm').textContent = p.name; el.querySelector('.st').textContent = st;
      if (S.phase !== 'deal') { const h = this.minis(p); if (this.seatH[p.id] !== h) { this.seatH[p.id] = h; el.querySelector('.minis').innerHTML = h; } }
      if (S.phase !== 'result') el.querySelector('.chips').innerHTML = S.phase === 'vote' ? (S.voted.includes(p.id) ? '<i class="chip ready"></i>' : '') + (S.myVote === p.id ? '<i class="chip"></i>' : '') : '';
    }
    const m = P(S.me);
    if (S.phase !== 'deal') this.patch('mine', m.inGame ? `<button class="myrow" data-do="seat" data-id="${m.id}" aria-label="Ашылған карталарымды көру"><span class="minis">${m.alive ? KEYS().filter((k) => m.cards[k] && !(this.stage?.owner === m.id && this.stage.key === k)).map((k) => face(k, '', '', 'mini op')).join('') : ''}</span><span class="nm">${esc(m.name)}${m.alive ? '' : ', сырттасың'}${m.immune ? ', қорғаныста' : ''}</span></button><span class="chips" id="mychips"></span>` : '<span class="nm">Бақылаушысың. Келесі ойынға қосыласың</span>');
  },
  targetable(p) {
    if (!p.alive || p.id === S.me) return false;
    return this.aim || (S.phase === 'vote' && P(S.me).alive && S.candidates.includes(p.id));
  },
  layout() {
    const f = $('#felt'); if (!f || !S.order) return;
    const W = f.clientWidth, H = f.clientHeight, k = this.others().length, wide = W > 700;
    const side = Math.min(5, k < 6 ? 1 : k < 8 ? 2 : k < 11 ? 3 : k < 14 ? 4 : 5), top = Math.max(1, k - side * 2);
    const sw = wide ? 132 : Math.max(66, Math.min(92, (W - 8) / Math.max(4, top))), dense = !wide && k > 9, sh = wide ? 104 : dense ? 58 : 78;
    f.classList.toggle('dense', dense);
    f.style.setProperty('--sw', sw + 'px'); f.style.setProperty('--mz', (wide ? 4.2 : dense ? 2.1 : 2.8) + 'px');
    const pos = [], y0 = sh + (side > 2 ? sh * (dense ? 0.72 : 0.62) : sh), y1 = H - sh * (side > 1 ? 0.55 : 1.4);
    const col = (i) => (side === 1 ? (y0 + y1) / 2 : y0 + ((y1 - y0) * i) / (side - 1));
    const bend = (y) => (wide ? 70 * ((2 * y) / H - 1) ** 2 : 0);
    const at = (i, right) => { const y = col(i), x = sw / 2 + 4 + bend(y); pos.push([right ? W - x : x, y]); };
    for (let i = side - 1; i >= 0; i--) at(i, false);
    const span = wide ? W * 0.62 : W;
    for (let i = 0; i < top; i++) { const u = (i + 0.5) / top; pos.push([(W - span) / 2 + span * u, sh / 2 + 4 + (wide ? 26 : 12) * (2 * u - 1) ** 2]); }
    for (let i = 0; i < side; i++) at(i, true);
    this.others().forEach((p, i) => { const el = $('#s-' + p.id); if (el && pos[i]) { el.style.left = pos[i][0] + 'px'; el.style.top = pos[i][1] + 'px'; } });
    const c = $('#center'), room = H - sh - 20;
    c.style.top = sh + 14 + 'px'; c.style.left = c.style.right = sw + 6 + 'px';
    f.style.setProperty('--z', Math.max(8.5, Math.min(wide ? 16 : (W - 2 * sw - 14) / 10.4, (room - (wide ? 170 : 150)) / 13.4)) + 'px');
  },

  // ---- қолдағы карталар ----
  handKeys() { const m = S.mine; return !m || !P(S.me).alive ? [] : [...KEYS().filter((k) => !m.cards[k].open), ...(m.special.used ? [] : ['special'])]; },
  handFace(k) { return k === 'special' ? face('special', 'Арнайы карта', S.mine.special.title, 'red', 'data-k="special"', 'button') : face(k, S.types[k], S.mine.cards[k].text, '', `data-k="${k}"`, 'button'); },
  drawHand() {
    this.hand = this.handKeys();
    if (this.patch('hand', this.hand.map((k) => this.handFace(k)).join(''))) this.fan();
    else this.fan();
  },
  fan() {
    const h = $('#hand'); if (!h) return;
    const els = [...h.children], n = els.length, W = h.clientWidth, cw = els[0]?.offsetWidth || 96, H = h.clientHeight;
    const step = n > 1 ? Math.min(cw * 0.82, (W - cw - 28) / (n - 1)) : 0, ang = Math.min(6, 40 / Math.max(1, n));
    this.slots = els.map((el, i) => {
      const d = i - (n - 1) / 2, x = W / 2 + d * step - cw / 2, y = H - 134 * (cw / 96) + Math.min(26, d * d * (ang * step) / 130);
      const k = el.dataset.k, on = k && k === this.sel && !this.drag;
      if (on) { const z = Math.min(1.7, (H - 6) / el.offsetHeight), m = (cw * (z - 1)) / 2 + 6, cx = Math.max(m, Math.min(W - cw - m, x)); el.style.transform = `translate(${cx}px,${H - 3 - (el.offsetHeight * (1 + z)) / 2}px) scale(${z})`; }
      else if (!(this.drag && k === this.sel)) el.style.transform = `translate(${x}px,${y}px) rotate(${d * ang}deg)`;
      el.style.zIndex = on ? 40 : i; el.classList.toggle('sel', !!on);
      el.classList.toggle('dim', S.phase === 'speak' && S.speaker === S.me && !S.opened && k !== 'special' && !this.canOpen(k));
      return x + cw / 2;
    });
    h.classList.toggle('lift', !!this.sel);
  },
  canOpen(k) { return S.phase === 'speak' && S.speaker === S.me && !S.opened && k !== 'special' && (S.round > 1 || S.mine.cards.prof.open || k === 'prof'); },
  canPlay(k) { return k === 'special' ? ['speak', 'discuss'].includes(S.phase) : this.canOpen(k); },
  select(k) { if (this.sel === k) return; this.sel = k; if (k !== 'special') this.stopAim(); if (k) sfx.lift(); this.fan(); this.say(); },
  stopAim() { if (this.aim) { this.aim = false; this.seats(); } },
  near(x) { const r = $('#hand').getBoundingClientRect(); let b = 0; this.slots.forEach((s, i) => { if (Math.abs(s - (x - r.left)) < Math.abs(this.slots[b] - (x - r.left))) b = i; }); return this.hand[b]; },
  bindHand() {
    const h = $('#hand'); let st = null;
    h.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.pc'); if (!c?.dataset.k || S.phase === 'deal') return;
      e.preventDefault(); h.setPointerCapture(e.pointerId);
      st = { x: e.clientX, y: e.clientY, was: this.sel, lx: e.clientX, moved: false };
      this.select(c.classList.contains('sel') ? this.sel : c.dataset.k);
    });
    h.addEventListener('pointermove', (e) => {
      if (S.phase === 'deal') return;
      if (!st) { if (e.pointerType === 'mouse' && !this.aim) { const c = e.target.closest('.pc'); if (c?.dataset.k && !c.classList.contains('sel')) this.select(this.near(e.clientX)); } return; }
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (Math.hypot(dx, dy) > 8) st.moved = true;
      if (!this.drag && dy < -26 && -dy > Math.abs(dx) * 0.7 && this.canPlay(this.sel)) { this.drag = true; sfx.lift(); $('#game').classList.add('dragging'); if (this.sel === 'special' && S.mine.special.target) { this.aim = true; this.seats(); } }
      if (this.drag) {
        const el = h.querySelector(`[data-k=${this.sel}]`), r = h.getBoundingClientRect(), tilt = Math.max(-16, Math.min(16, (e.clientX - st.lx) * 1.4));
        st.lx = e.clientX;
        el.classList.add('drag'); el.style.zIndex = 60;
        el.style.transform = `translate(${e.clientX - r.left - el.offsetWidth / 2}px,${e.clientY - r.top - el.offsetHeight * 0.6}px) rotate(${tilt}deg) scale(1.3)`;
      } else if (st.moved && Math.abs(dx) > Math.abs(dy)) this.select(this.near(e.clientX));
    });
    const end = (e) => {
      if (!st) return;
      const s = st; st = null;
      if (this.drag) {
        this.drag = false; $('#game').classList.remove('dragging');
        const el = h.querySelector(`[data-k=${this.sel}]`); el?.classList.remove('drag');
        const up = e.type === 'pointerup' && s.y - e.clientY > 90;
        if (this.sel === 'special' && S.mine.special.target) {
          const seat = up && document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.closest?.('.seat.can'))?.closest('.seat');
          if (seat) return this.play(seat.dataset.id);
          this.fan(); return this.say();
        }
        if (up) return this.play();
        this.fan();
      } else if (!s.moved && s.was === this.sel) { this.sel = null; this.stopAim(); this.fan(); this.say(); }
    };
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    h.addEventListener('click', (e) => { if (e.detail === 0) { const c = e.target.closest('.pc'); if (c?.dataset.k && S.phase !== 'deal') this.select(c.dataset.k === this.sel ? null : c.dataset.k); } });
  },
  // Картаны үстелге тастау
  play(target) {
    const k = this.sel; if (!k || !this.canPlay(k)) return;
    if (k === 'special' && S.mine.special.target && !target) { this.aim = true; this.seats(); return this.say(); }
    const el = $(`#hand [data-k=${k}]`);
    if (k !== 'special') this.pending = el.getBoundingClientRect();
    el.style.opacity = 0; navigator.vibrate?.(30);
    this.aim = false;
    const undo = (e) => { this.pending = null; el.style.opacity = ''; this.fan(); this.say(); toast(e.message); };
    post('act', { ...sess, ...(k === 'special' ? { type: 'special', id: target } : { type: 'open', card: k }) }).then(() => { this.sel = null; if (this.on) { this.fan(); this.say(); } }, undo);
  },
  say() {
    const me = P(S.me); let h = '';
    if (!me.inGame || !me.alive) h = '';
    else if (S.phase === 'vote') h = `<span class="chip drag" id="mychip" ${S.myVote ? 'hidden' : ''}></span><p>${S.myVote ? 'Жетоның қойылды. Басқа ойыншыны басып, ауыстыра аласың' : 'Жетонды ойыншыға сүйреп апар немесе ойыншыны бас'}</p>`;
    else if (this.aim) h = '<p><b>Кімге қолданасың?</b> Ойыншыны бас</p><button class="btn small alt" data-do="unaim">Болдырмау</button>';
    else if (this.sel === 'special') h = `<p>${esc(S.mine.special.text)}</p>${this.canPlay('special') ? '<button class="btn small" data-do="play">Қолдану</button>' : ''}`;
    else if (this.sel && this.canOpen(this.sel)) h = '<p class="go">Жоғары сүйреп таста!</p><button class="btn small" data-do="play">Үстелге ашу</button>';
    else if (S.phase === 'speak' && S.speaker === S.me) {
      h = S.opened ? '<p>Неге дәл сен керексің? Дәлелде</p><button class="btn small next" data-do="done">Сөзім бітті</button>'
        : `<p class="go">${S.round === 1 && !S.mine.cards.prof.open ? 'Мамандығыңды үстелге таста!' : 'Бір картаңды үстелге таста!'}</p>`;
    } else if (this.sel) h = '<p>Бұл картаны әзірге тек сен көресің</p>';
    else h = '<p class="dim">Картаңды көру үшін басып тұрып, саусағыңды жүргіз</p>';
    if (this.patch('say', h)) this.bindChip();
  },
  bindChip() {
    const c = $('#mychip'); if (!c) return;
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault(); c.setPointerCapture(e.pointerId); const x0 = e.clientX, y0 = e.clientY; sfx.chip();
      const mv = (v) => { c.style.transform = `translate(${v.clientX - x0}px,${v.clientY - y0}px) scale(1.25)`; };
      const up = (v) => {
        c.removeEventListener('pointermove', mv); c.style.transform = '';
        const seat = document.elementsFromPoint(v.clientX, v.clientY).find((x) => x.closest?.('.seat.can'))?.closest('.seat');
        if (seat) { sfx.chip(); act('vote', { id: seat.dataset.id }); }
      };
      c.addEventListener('pointermove', mv); c.addEventListener('pointerup', up, { once: true }); c.addEventListener('pointercancel', up, { once: true });
    });
  },
  ctl() {
    const t = !isHost() ? '' : S.phase === 'speak' && S.speaker !== S.me ? 'Кезекті өткізу' : S.phase === 'discuss' ? (S.toElim ? 'Дауыс беруге көшу' : 'Келесі айналым') : S.phase === 'result' && this.showResult ? 'Әрі қарай' : '';
    this.patch('ctl', t ? `<button class="btn ${S.phase === 'speak' ? 'small alt' : 'next'}" data-do="skip">${t}</button>` : '');
  },

  // ---- ойыншының карталарын қарау ----
  look(id) {
    const p = P(id); if (!p.cards) return;
    const open = KEYS().filter((k) => p.cards[k]), can = S.phase === 'vote' && this.targetable(p);
    modal(`<h2>${esc(p.name)}</h2>${p.alive ? '' : `<p>${p.outRound}-айналымда сыртта қалды</p>`}<div class="spread">${open.map((k) => face(k, S.types[k], p.cards[k])).join('')}</div>${open.length < KEYS().length ? `<div class="shut">${backCard('mini').repeat(KEYS().length - open.length)}<span>Жабық карта: ${KEYS().length - open.length}</span></div>` : ''}
      ${can ? `<button class="btn red" data-do="vote" data-id="${id}">${S.myVote === id ? 'Жетон осында тұр' : 'Жетонды осыған қою'}</button>` : ''}
      ${isHost() && id !== S.me && p.alive && !p.online && S.phase !== 'final' ? `<button class="btn alt" data-do="kick" data-id="${id}">Ойыннан шығару</button>` : ''}<button class="btn alt" data-do="close">Үстелге қайту</button>`, 'wide');
    this.riffle();
  },
  lookBunker() {
    modal(`<h2>${esc(S.cat.name)}</h2><p>${esc(S.cat.text)}</p><p class="dim">Бункерде болатын уақыт: ${S.cat.months} ай. Тірі қалған халық: ${S.cat.left}</p><div class="spread">${S.facts.filter(Boolean).map((f) => face('bunker', 'Бункер', f)).join('')}</div>${S.facts.includes(null) ? `<div class="shut">${backCard('mini').repeat(S.facts.filter((f) => !f).length)}<span>Әр айналымда біреуі ашылады</span></div>` : ''}<button class="btn alt" data-do="close">Үстелге қайту</button>`, 'wide');
    this.riffle();
  },
  riffle() {
    sfx.deal(); if (calm()) return;
    document.querySelectorAll('.spread .pc').forEach((el, i) => el.animate([{ transform: `translateY(60px) rotate(${i % 2 ? 9 : -9}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: i * 35, fill: 'backwards', easing: 'cubic-bezier(.2,.8,.3,1)' }));
  },

  // ---- қозғалыс ----
  rect(x) { const r = typeof x === 'string' ? $(x)?.getBoundingClientRect() : x?.getBoundingClientRect ? x.getBoundingClientRect() : x; return r && { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width }; },
  async fly(html, from, to, { flip = false, dur = 420, to: scale } = {}) {
    const a = this.rect(from), b = this.rect(to), layer = $('#fly');
    if (!a || !b || !layer || calm()) return;
    const el = document.createElement('div'); el.className = scale ? 'flyer' : 'flyer in'; el.innerHTML = flip ? backCard() : html;
    if (typeof to !== 'string') el.style.setProperty('--z', b.w / 9.6 + 'px'); else el.style.setProperty('--z', a.w / 9.6 + 'px');
    layer.append(el);
    const w = el.offsetWidth, h = el.offsetHeight, m = (p, s, r) => `translate(${p.cx - w / 2}px,${p.cy - h / 2}px) rotate(${r}deg) scale(${s})`;
    const s0 = typeof from === 'string' ? 0.3 : Math.min(1.4, a.w / w);
    await el.animate([{ transform: m(a, s0, flip ? -70 : 0) }, { transform: m({ cx: (a.cx + b.cx) / 2, cy: (a.cy + b.cy) / 2 - 24 }, scale ? 0.7 : 1.12, flip ? -20 : 8), offset: 0.55 }, { transform: m(b, scale || 1, 0) }], { duration: dur, easing: 'cubic-bezier(.25,.6,.3,1)', fill: 'forwards' }).finished;
    if (flip) { await this.turn(el.firstChild, html); await wait(20); }
    el.remove();
  },
  async turn(node, html) {
    sfx.flip();
    if (calm()) { node.outerHTML = html; return; }
    const box = node.parentNode, i = [...box.children].indexOf(node);
    await node.animate([{ scale: '1 1' }, { scale: '0.02 1.05' }], { duration: 120, easing: 'ease-in', fill: 'forwards' }).finished;
    if (!node.isConnected) return;
    const keep = node.style.cssText; node.outerHTML = html;
    const nn = box.children[i]; nn.style.cssText = keep;
    await nn.animate([{ scale: '0.02 1.05' }, { scale: '1 1' }], { duration: 150, easing: 'ease-out' }).finished;
  },
  // Жетондар дауыс бергеннен таңдалған адамға ұшады
  async countVotes() {
    const run = ++this.run, r = S.result, live = () => this.run === run && this.on && S.phase === 'result';
    document.querySelectorAll('.chips').forEach((c) => { c.innerHTML = ''; });
    await wait(300);
    for (const [from, to] of Object.entries(r.votes)) {
      if (!live()) return;
      const box = to === S.me ? $('#mychips') : $(`#s-${to} .chips`), a = this.rect(from === S.me ? '#mine' : '#s-' + from);
      if (!box || !a) continue;
      const c = document.createElement('i'); c.className = 'chip'; c.title = P(from).name; box.append(c);
      const b = this.rect(c); if (!calm()) c.animate([{ transform: `translate(${a.cx - b.cx}px,${a.cy - b.cy}px) scale(1.5)` }, { transform: 'none' }], { duration: 330, easing: 'cubic-bezier(.3,.6,.3,1)' });
      setTimeout(() => sfx.chip(), 300);
      await wait(Math.min(380, 3200 / Object.keys(r.votes).length));
    }
    await wait(450); if (!live()) return;
    for (const [id, n] of Object.entries(r.count)) if (n) { const box = id === S.me ? $('#mychips') : $(`#s-${id} .chips`); if (box) box.insertAdjacentHTML('beforeend', `<b>${n}</b>`); }
    if (r.out) sfx.door();
    if (r.out && r.out !== S.me) $('#s-' + r.out)?.classList.add('slam');
    this.showResult = true; this.drawStage(); this.ctl();
  },
  async deal() {
    this.dealing = true;
    const run = ++this.run, live = () => this.run === run && this.on && S.phase === 'deal';
    const seats = [...this.others().map((p) => $(`#s-${p.id} .minis`)), ...(S.mine ? [$('#mine')] : [])], n = seats.length;
    $('#mine').innerHTML = ''; $('#say').innerHTML = '';
    if (endAt - performance.now() > 9300 && !calm()) {
      $('#stage').innerHTML = `<div class="deck">${backCard()}${backCard()}${backCard()}</div>`;
      const [a, , c] = $('.deck').children; sfx.shuffle();
      for (const [el, d] of [[a, -1], [c, 1]]) el.animate([{ transform: 'none' }, { transform: `translateX(${d * 46}%) rotate(${d * 9}deg)` }, { transform: 'none' }], { duration: 560, iterations: 2, easing: 'ease-in-out' });
      await wait(1250); if (!live()) return;
      const total = n * 8, gap = Math.min(95, 4600 / total), t0 = performance.now(); let done = 0, snd = 0;
      while (done < total) {
        const due = Math.min(total, Math.floor((performance.now() - t0) / gap) + 1);
        for (; done < due; done++) this.toss(seats[done % n]);
        if (performance.now() - snd > 62) { sfx.deal(); snd = performance.now(); }
        await wait(Math.max(12, gap)); if (!live()) return;
      }
      await wait(320); if (!live()) return;
    } else seats.forEach((s) => { if (s.id !== 'mine') s.innerHTML = backCard('mini').repeat(8); });
    $('#stage').innerHTML = ''; $('#mine').innerHTML = '';
    if (!S.mine) return;
    // Карталарды қолға алып, бір-бірлеп аудару
    this.hand = this.handKeys(); this.html.hand = null;
    $('#hand').innerHTML = this.hand.map(() => backCard()).join(''); this.fan(); sfx.lift();
    if (!calm()) $('#hand').animate([{ transform: 'translateY(120%)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' });
    await wait(520);
    for (let i = 0; i < this.hand.length; i++) { if (!live()) return; this.turn($('#hand').children[i], this.handFace(this.hand[i])); await wait(190); }
    await wait(300); if (live()) { this.fan(); $('#say').innerHTML = '<p>Бұл сенің карталарың. Ешкімге көрсетпе</p>'; }
  },
  toss(box) {
    if (!box) return;
    box.insertAdjacentHTML('beforeend', backCard('mini'));
    const el = box.lastElementChild, a = this.rect('.deck'), b = this.rect(el); if (!a || !b) return;
    el.animate([{ transform: `translate(${a.cx - b.cx}px,${a.cy - b.cy}px) rotate(-210deg) scale(2.2)` }, { transform: 'none' }], { duration: 250, easing: 'cubic-bezier(.2,.7,.3,1)' });
  },
};
const KEYS = () => Object.keys(S.types);
