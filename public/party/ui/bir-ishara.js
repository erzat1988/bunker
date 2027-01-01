'use strict';
UI['bir-ishara'] = {
  mine: () => (S.phase === 'clue' && S.g.givers.includes(S.me)) || (S.phase === 'guess' && S.g.solver === S.me),
  screen() {
    const g = S.g, me = g.solver === S.me;
    const word = g.word ? `<p class="dim">Сөз</p><div class="tile slim">${esc(g.word)}</div>` : '';
    let b = '';
    if (S.phase === 'clue') b = me ? '<h1>Достарың ишара жазып жатыр</h1><p>Қазір оларды көресің. Сөзді бір рет қана атай аласың.</p>' : `${word}${g.givers.includes(S.me) ? `<p>${nm(g.solver)} сөзді таба алатындай бір сөзден ишара жаз. Біреумен бірдей шықса, екеуі де өшеді.</p><form class="line" data-send="clue"><input name="t" maxlength="24" autocomplete="off" placeholder="Бір сөз" aria-label="Ишара"><button class="btn">Жіберу</button></form>` : ''}`;
    if (S.phase === 'guess') b = `${me ? '<h1>Қандай сөз?</h1>' : word}<div data-slot="cards"></div>${me ? '<form class="line" data-send="guess"><input name="t" maxlength="40" autocomplete="off" placeholder="Жауабың" aria-label="Жауап"><button class="btn">Тексеру</button></form><button class="x" data-do="pass">Білмеймін</button>' : `<p class="wait">${nm(g.solver)} ойланып отыр…</p>`}`;
    if (S.phase === 'result') b = `<p class="verdict ${g.good ? 'yes' : 'no'}">${g.good ? 'Табылды!' : 'Табылмады'}</p>${word}<p>${g.guess ? `${nm(g.solver)}: «${esc(g.guess)}»` : `${nm(g.solver)} жауап бермеді`}</p><div data-slot="cards"></div>`;
    return { key: S.phase + S.seq, html: `<main class="mid">${b}<div data-slot="state"></div></main>`, mount() { $('.line input')?.focus({ preventScroll: true }); } };
  },
  slots() {
    const g = S.g, o = { title: { clue: g.solver === S.me ? 'Күте тұр' : 'Ишара жаз', guess: g.solver === S.me ? 'Сенің кезегің' : `${nm(g.solver)} табуы керек`, result: 'Нәтиже' }[S.phase], sub: `${g.no}-сөз, барлығы ${g.total}. Ұпай: ${g.team}` };
    if (S.phase === 'clue') o.state = `${g.myClue ? `<p class="mineword">Сенің ишараң: <b>${esc(g.myClue)}</b></p>` : ''}<p class="wait">Жазғандар: ${g.gave.length}/${g.givers.length}</p>`;
    else {
      o.cards = g.list?.length ? `<ul class="cluecards">${g.list.map((c) => `<li class="${c.dup ? 'dup' : ''}"><b>${c.t ? esc(c.t) : 'Өшірілді'}</b><small>${nm(c.id)}</small></li>`).join('')}</ul>` : '<p class="none">Бірде-бір ишара жоқ</p>';
      o.state = S.phase === 'result' ? readyBtn(g.no < g.total ? 'Келесі сөз' : 'Қорытынды') : '';
    }
    return o;
  },
  final() {
    const g = S.g, part = g.team / g.total;
    return `<p class="dim">Топтың ұпайы</p><p class="win">${g.team} / ${g.total}</p><p>${part === 1 ? 'Бірде-бір сөз қалмады. Керемет!' : part >= 0.7 ? 'Бір-біріңді жақсы түсінесіңдер.' : part >= 0.4 ? 'Жаман емес. Келесіде одан да көп табасыңдар.' : 'Ишараларың тым жұмбақ болды. Тағы бір көріңдер.'}</p><ul class="qa">${g.hist.map((h) => `<li class="${h.good ? 'yes' : 'no'}"><span>${esc(h.word)}</span><b>${h.good ? 'Табылды' : 'Табылмады'}</b></li>`).join('')}</ul>`;
  },
};
DO.pass = () => move('pass');
