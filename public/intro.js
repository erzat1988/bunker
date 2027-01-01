'use strict';
// Ойын алдындағы ереже: үстелдегі көрсетілім мен дауыс (audio/1.mp3 … audio/7.mp3).
// dur — дыбыс ұзақтығы, секунд. Мәтінді өзгертсеңіз, дыбысын да қайта жазу керек.
const INTRO = [
  { text: 'Апат болды. Аман қалудың жалғыз жолы — бункер. Бірақ онда бәріңе орын жетпейді.', dur: 7.75 },
  { text: 'Әрқайсың сегіз сипаттама картасын және бір арнайы карта аласың. Оларды тек өзің көресің, ешкімге көрсетпе.', dur: 8.5 },
  { text: 'Ойын бес айналымнан тұрады. Кезегің келгенде бір картаңды жоғары сүйреп, үстелге таста. Бірінші айналымда бәрі мамандығын ашады.', dur: 10.03 },
  { text: 'Содан кейін бункерге не үшін керек екеніңді дәлелде. Уақытың шектеулі, сондықтан қысқа әрі сенімді сөйле.', dur: 8.09 },
  { text: 'Қызыл түсті арнайы карта ойынды өзгертеді. Оны сөйлеу не талқылау кезінде бір-ақ рет қолдана аласың.', dur: 7.8 },
  { text: 'Талқылаудан кейін дауыс бересіңдер. Қызыл жетонды артық деп санаған ойыншыға апарып қой. Ең көп жетон жинаған адам сыртта қалады.', dur: 10.32 },
  { text: 'Соңында бункердің есігі жабылады, ал сайт ішке кіргендердің аман қалу мүмкіндігін есептейді. Дайын болсаңдар, бастаймыз!', dur: 9.07 },
];
const INTRO_GAP = 0.6; // бөліктер арасындағы үзіліс
const INTRO_TOTAL = INTRO.reduce((s, x) => s + x.dur + INTRO_GAP, 1);
if (typeof module !== 'undefined') module.exports = { INTRO, INTRO_TOTAL };

const Intro = {
  on: false, step: -1, buf: [], src: null, run: 0,

  // Дауысты лоббиде алдын ала жүктеп қою
  async load() {
    if (this.loading || !sfx.ctx) return;
    this.loading = true;
    await Promise.all(INTRO.map(async (_, i) => {
      try { const r = await fetch(`audio/${i + 1}.mp3`); if (r.ok) this.buf[i] = await sfx.ctx.decodeAudioData(await r.arrayBuffer()); } catch {}
    }));
    if (this.buf.filter(Boolean).length < INTRO.length) this.loading = false;
  },
  voiced() { return S.settings.intro !== 'host' || isHost(); },
  time() { return S.introTotal - Math.max(0, endAt - performance.now()) / 1000; },

  update() {
    if (!this.on) {
      this.on = true; this.step = -1;
      app.innerHTML = `<div class="intro" id="intro"><header class="bar"><div><h2>Ойын ережесі</h2><p>Сосын карта таратылады</p></div>${soundBtn()}</header>
        <div class="scene" id="scene"></div><p class="cap" id="cap"></p>
        <div class="dots" aria-hidden="true">${INTRO.map(() => '<i></i>').join('')}</div><div id="introCtl"></div></div>`;
      this.tickT = setInterval(() => this.tick(), 120);
      this.load();
    }
    const h = isHost() ? '<button class="btn next" data-do="skip">Өткізіп, ойынды бастау</button>' : `<p class="dim">${S.settings.intro === 'host' ? 'Дауыс жүргізушінің телефонынан шығады' : 'Жүргізуші ережені өткізіп жібере алады'}</p>`;
    if (this.ctlH !== h || !$('#introCtl').innerHTML) { this.ctlH = h; $('#introCtl').innerHTML = h; }
    this.tick();
  },
  unmount() { if (!this.on) return; this.on = false; this.run++; clearInterval(this.tickT); this.hush(); },
  hush() { try { this.src?.stop(); } catch {} this.src = null; this.playing = -1; },

  tick() {
    if (!this.on || S?.phase !== 'intro') return;
    let t = this.time(), i = 0;
    while (i < INTRO.length - 1 && t > INTRO[i].dur + INTRO_GAP) { t -= INTRO[i].dur + INTRO_GAP; i++; }
    t = Math.max(0, t);
    if (i !== this.step) {
      this.step = i; this.hush();
      $('#cap').textContent = INTRO[i].text;
      document.querySelectorAll('.dots i').forEach((d, k) => { d.className = k < i ? 'past' : k === i ? 'cur' : ''; });
      this.scene(i);
    }
    // Дыбыс кеш қосылса да, дұрыс жерінен басталады
    const want = this.voiced() && sfx.ready() && this.buf[i] && t < INTRO[i].dur - 0.3;
    if (!sfx.on || !this.voiced()) this.hush();
    else if (want && this.playing !== i) {
      const s = sfx.ctx.createBufferSource(); s.buffer = this.buf[i]; s.connect(sfx.ctx.destination); s.start(0, t > 0.4 ? t : 0);
      this.src = s; this.playing = i;
    }
  },

  // ---- көріністер ----
  async scene(i) {
    const run = ++this.run, el = $('#scene'), still = calm();
    const live = () => this.run === run && this.on;
    const pause = async (ms) => { await wait(still ? 0 : ms); if (!live()) throw 0; };
    const fx = (k) => { if (this.voiced() && !still) sfx[k](0.5); };
    const put = (html, x, y, cls = '') => { el.insertAdjacentHTML('beforeend', `<div class="it ${cls}" style="left:${x}%;top:${y}%">${html}</div>`); return el.lastElementChild; };
    const move = (n, x, y, ms = 600, extra = '') => { n.style.transition = still ? 'none' : `left ${ms}ms cubic-bezier(.3,.7,.3,1),top ${ms}ms cubic-bezier(.3,.7,.3,1),transform ${ms}ms`; n.offsetWidth; n.style.left = x + '%'; n.style.top = y + '%'; if (extra) n.style.transform = extra; };
    const seat = (name, x, y) => put(`<span class="minis">${backCard('mini').repeat(5)}</span><span class="nm">${esc(name)}</span><span class="st"></span>`, x, y, 'who3');
    const hand = '<svg class="finger" viewBox="0 0 48 48" aria-hidden="true"><path d="M18 27V9a4 4 0 0 1 8 0v13l11 3c3 1 4 3 3 6l-3 12H21L10 31c-2-3 2-6 5-4z"/></svg>';
    const ex = { prof: 'Аспаз', bio: 'Әйел, 34 жас', health: 'Дені сап-сау', hobby: 'Домбыра тарту', phobia: 'Қараңғыдан қорқады', trait: 'Көшбасшы', fact: 'Бес тіл біледі', bag: 'Көкөніс тұқымдары' };
    const names = S.players.filter((p) => p.inGame && p.id !== S.me).map((p) => p.name);
    el.innerHTML = ''; el.className = 'scene s' + i;
    try {
      if (i === 0) {
        put(DOOR, 50, 36, 'bigdoor'); fx('door');
        await pause(2600); put(`<p class="num">${S.startCount}</p><p>адам</p>`, 28, 85); fx('chip');
        await pause(2300); put(`<p class="num gold">${S.capacity}</p><p>орын</p>`, 72, 85); fx('chip');
      } else if (i === 1) {
        const ks = [...KEYS(), 'special'], it = ks.map((k, n) => { const d = n - 4, c = put(backCard(), 50, 120); c.style.transform = `translate(-50%,-50%) rotate(${d * 7}deg)`; c.dataset.x = 50 + d * 8.6; c.dataset.y = 52 + d * d * 1.3; return c; });
        for (const c of it) { move(c, c.dataset.x, c.dataset.y, 380); fx('deal'); await pause(130); }
        await pause(900);
        for (const [n, k] of ks.entries()) { T.turn(it[n].firstChild, k === 'special' ? face('special', 'Арнайы карта', 'Қорғаныс') : face(k, S.types[k], ex[k])); await pause(300); }
      } else if (i === 2) {
        put('<div class="board slot"></div>', 50, 31); put(`<p class="rnd">1-айналым / ${S.rounds}</p>`, 50, 2);
        ['health', 'hobby', 'trait', 'bag'].forEach((k, n) => { const c = put(face(k, S.types[k], ex[k]), 50 + (n - 1.5) * 21, 92); c.style.transform = `translate(-50%,-50%) rotate(${(n - 1.5) * 8}deg)`; });
        const c = put(face('prof', S.types.prof, ex.prof), 50, 84); const f = put(hand, 58, 104, 'top gone');
        await pause(2400); f.classList.remove('gone'); move(f, 54, 90, 500); await pause(700);
        move(c, 50, 74, 250, 'translate(-50%,-50%) scale(1.15)'); fx('lift'); await pause(900);
        move(c, 50, 31, 900, 'translate(-50%,-50%) rotate(-3deg)'); move(f, 55, 40, 900); await pause(900); fx('deal');
        await pause(300); f.classList.add('gone'); c.classList.add('lit');
      } else if (i === 3) {
        put(face('prof', S.types.prof, ex.prof), 50, 34, 'lit'); const b = put('<p>«Мен бәріңді тамақтандырам!»</p>', 50, 74, 'bubble'); fx('lift');
        await pause(3600); const t = put('<p class="num gold">1:00</p>', 50, 93);
        for (let s = S.settings.speak; live(); s--) { t.innerHTML = `<p class="num gold">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</p>`; await pause(1000); if (still || s < 1) break; }
        void b;
      } else if (i === 4) {
        const c = put(backCard(), 50, 45, 'large'); fx('deal'); await pause(700);
        await T.turn(c.firstChild, face('special', 'Арнайы карта', 'Сөмке шатасты')); c.classList.add('glow'); await pause(1900);
        const a = put(face('bag', S.types.bag, 'Мысық'), 17, 84, 'small'), d = put(face('bag', S.types.bag, 'Бір қап ұн'), 83, 84, 'small'); fx('deal'); await pause(1300);
        move(a, 83, 84, 900); move(d, 17, 84, 900); fx('lift'); await pause(900); fx('deal');
      } else if (i === 5) {
        const ps = [0, 1, 2].map((n) => seat(names[n] || ['Айгерім', 'Нұрлан', 'Әсел'][n], 20 + n * 30, 20 + (n === 1 ? -4 : 0)));
        const ch = (x) => put('<i class="chip drag"></i>', x, 90); const f = put(hand, 66, 104, 'top gone');
        const cs = [ch(50), ch(30), ch(70)]; await pause(2700);
        f.classList.remove('gone'); move(f, 55, 96, 500); await pause(650); fx('lift'); move(cs[0], 50, 40, 900); move(f, 55, 48, 900); await pause(950); fx('chip');
        f.classList.add('gone'); await pause(500); move(cs[1], 20, 44, 600); await pause(600); fx('chip'); await pause(300); move(cs[2], 58, 42, 600); await pause(600); fx('chip');
        await pause(1500); ps[1].classList.add('outed'); ps[1].querySelector('.st').textContent = 'Сыртта'; fx('door');
      } else {
        put(DOOR, 50, 36, 'bigdoor shut'); fx('door'); await pause(3300);
        const p = put('<p class="num gold">0%</p><p>аман қалу мүмкіндігі</p>', 50, 85, 'wideit');
        for (let n = still ? 82 : 0; n <= 82; n += 2) { p.firstChild.textContent = n + '%'; await pause(28); }
        fx('turn');
      }
    } catch (e) { if (e !== 0) console.error(e); }
  },
};
