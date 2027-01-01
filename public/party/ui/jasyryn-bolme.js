'use strict';
UI['jasyryn-bolme'] = (() => {
  const inn = () => S.g.order.includes(S.me);
  const voice = (t, aloud, none) => (aloud ? '<i>дауыстап айтты</i>' : t ? esc(t) : `<i>${none}</i>`);
  const who = () => (!inn() ? '<p class="mineword">Бақылап отырсың. Келесі орыннан бастап қосыласың.</p>' : S.g.spy ? '<p class="mineword">Сен <b>жасырын ойыншысың</b></p>' : `<p class="mineword">Орын: <b>${esc(S.g.place)}</b></p>`);
  const spyBox = () => (S.g.spy ? `<details class="spybox"><summary>Орынды білдім</summary><p>Бір-ақ мүмкіндік бар. Қателессең, айналым бітеді.</p><div class="placelist">${S.g.all.map((x) => `<button type="button" data-do="spyGuess" data-p="${esc(x)}">${esc(x)}</button>`).join('')}</div></details>` : '');
  const log = () => S.g.log.map((l) => `<li><p class="dim">${nm(l.from)} → ${nm(l.to)}</p><p><b>${voice(l.q, l.qa, '')}</b></p><p>${voice(l.a, l.aa, 'жауап бермеді')}</p></li>`).reverse().join('');
  return {
    mine: () => (S.phase === 'ask' && S.g.cur.from === S.me) || (S.phase === 'reply' && S.g.cur.to === S.me) || (S.phase === 'vote' && inn() && !S.g.myVote),
    screen() {
      const g = S.g;
      if (S.phase === 'role') return { key: 'role' + S.seq, html: `<main class="mid">${!inn() ? who() : g.spy ? '<p class="dim">Сенің рөлің</p><div class="tile">Жасырын ойыншы</div><p>Қалғандары бір орында отыр. Қай жер екенін сұрақтарынан аңғар, бірақ өзіңді білдірме.</p>' : `<p class="dim">Сендер қайдасыңдар</p><div class="tile">${esc(g.place)}</div><p>Бір адам бұл орынды білмейді. Оны сұрақ қойып тап, бірақ орынды айтып қойма.</p>`}<div data-slot="ready"></div></main>` };
      if (S.phase === 'result') return { key: 'result' + S.seq, html: `<main class="mid"><div data-slot="res"></div><div data-slot="ranks"></div><div data-slot="ready"></div><section class="talk"><h3>Чат</h3>${chatBox('Хабарлама жаз')}</section></main>` };
      if (S.phase === 'vote') return { key: 'vote' + S.seq, html: `<main class="col">${who()}${spyBox()}<div data-slot="votes"></div><section class="talk"><h3>Чат</h3>${chatBox('Кімнен күдіктенесің?')}</section><div data-slot="log"></div></main>` };
      const c = g.cur;
      let task = '';
      if (S.phase === 'ask') task = c.from === S.me ? `<h2>Кімнен сұрайсың?</h2><div class="chips2">${g.order.filter((id) => id !== S.me && P(id).name !== '—').map((id) => `<button type="button" data-do="target" data-id="${id}" aria-pressed="false">${nm(id)}</button>`).join('')}</div>
        <form class="line" data-send="askTo"><input name="t" maxlength="140" autocomplete="off" placeholder="Мұнда жиі келесің бе?" aria-label="Сұрақ"><button class="btn">Сұрау</button></form><button class="x" data-do="askAloud">Дауыстап сұрадым</button>` : `<p class="wait">${nm(c.from)} сұрақ ойлап отыр…</p>`;
      else task = `<p class="dim">${c.to === S.me ? `${nm(c.from)} сенен сұрайды` : `${nm(c.from)} ${nm(c.to)} ойыншысынан сұрайды`}</p><p class="ask">${voice(c.q, c.qa, '')}</p>${c.to === S.me ? '<form class="line" data-send="reply"><input name="t" maxlength="140" autocomplete="off" placeholder="Жауабың" aria-label="Жауап"><button class="btn">Жауап беру</button></form><button class="x" data-do="replyAloud">Дауыстап жауап бердім</button>' : `<p class="wait">${nm(c.to)} жауап беріп жатыр…</p>`}`;
      return { key: S.phase + S.seq, html: `<main class="col">${who()}<section class="task">${task}</section>${spyBox()}<div data-slot="log"></div>${g.spy ? '' : `<details><summary>Ойындағы барлық орын</summary><p class="dim">${g.all.map(esc).join(', ')}</p></details>`}</main>`, mount() { if (S.phase === 'reply' && c.to === S.me) $('.task input').focus({ preventScroll: true }); } };
    },
    slots() {
      const g = S.g, r = g.res, n = Object.keys(g.ok).length;
      const o = { title: { role: 'Рөліңді көр', ask: g.cur?.from === S.me ? 'Сенің кезегің' : `${nm(g.cur?.from)} сұрайды`, reply: g.cur?.to === S.me ? 'Сен жауап бер' : `${nm(g.cur?.to)} жауап береді`, vote: 'Жасырын ойыншы кім?', result: 'Нәтиже' }[S.phase], sub: `${g.round}-орын, барлығы ${g.rounds}`, chat: chatHtml(), ranks: ranks() };
      o.log = g.log.length ? `<h3>Сұрақ пен жауап</h3><ul class="qna">${log()}</ul>` : '';
      o.ready = readyBtn(S.phase === 'role' ? `Көрдім${n ? ` (${n})` : ''}` : g.round < g.rounds ? 'Келесі орын' : 'Қорытынды');
      if (S.phase === 'vote') o.votes = `<div class="chips2">${g.order.filter((id) => P(id).name !== '—').map((id) => `<button data-do="vote" data-id="${id}" aria-pressed="${g.myVote === id}" ${id === S.me || !inn() ? 'disabled' : ''}>${nm(id)}${id === S.me ? ' (сен)' : ''}${g.voted.includes(id) ? '<small>дауыс берді</small>' : ''}</button>`).join('')}</div>`;
      if (r) {
        const by = (id) => Object.keys(r.votes).filter((k) => r.votes[k] === id).map(nm);
        o.res = `<h1>${{ guessed: 'Орын табылды', wrong: 'Жасырын ойыншы қателесті', caught: 'Жасырын ойыншы табылды', missed: 'Жасырын ойыншы құтылды', gone: `${esc(r.spyName)} ойыннан шықты` }[r.how]}</h1>
          <p>Жасырын ойыншы: <b>${esc(r.spyName)}</b>.${r.guess ? ` Оның жауабы: <b>${esc(r.guess)}</b>.` : ''}</p><div class="tile slim">${esc(r.place)}</div>
          ${r.how === 'caught' || r.how === 'missed' ? `<ul class="votes">${g.order.filter((id) => by(id).length).map((id) => `<li><b>${nm(id)}</b>: ${by(id).join(', ')} дауыс берді</li>`).join('') || '<li>Ешкім дауыс бермеді.</li>'}</ul>` : ''}`;
      }
      return o;
    },
    final: () => winners() + ranks(),
  };
})();
const target = () => { const b = $('.chips2 [aria-pressed=true]'); if (!b) toast('Кімнен сұрайтыныңды таңда'); return b?.dataset.id; };
DO.target = press;
DO.vote = (b) => move('vote', { id: b.dataset.id });
DO.askAloud = () => { const to = target(); if (to) move('ask', { to, aloud: true }); };
DO.replyAloud = () => move('reply', { aloud: true });
SEND.askTo = (t) => { const to = target(); return to ? move('ask', { to, text: t }) : false; };
DO.spyGuess = (b) => modal(`<h2>${b.dataset.p}?</h2><p>Қателессең, қалғандары ұпай алады.</p><button class="btn" data-do="spySure" data-p="${b.dataset.p}">Иә, осы</button><button class="btn alt" data-do="close">Ойланамын</button>`);
DO.spySure = (b) => { closeModal(); move('guess', { place: b.dataset.p }); };
