'use strict';
UI['shyn-ba'] = {
  mine: () => (S.phase === 'write' || S.phase === 'pick') && S.g.in.includes(S.me),
  screen() {
    const g = S.g, inn = g.in.includes(S.me), q = `<h1 class="quest">${esc(g.q)}</h1>`;
    if (S.phase === 'write') return { key: 'write' + S.seq, html: `<main class="col narrow">${q}${inn ? '<p>Шынға ұқсайтын жалған жауап жаз. Басқалар соған сенсін.</p><form class="line" data-send="lie"><input name="t" maxlength="60" autocomplete="off" placeholder="Жалған жауабың" aria-label="Жалған жауап"><button class="btn">Жіберу</button></form>' : '<p>Келесі сұрақтан бастап қосыласың.</p>'}<div data-slot="state"></div></main>`, mount() { $('.line input')?.focus({ preventScroll: true }); } };
    return { key: S.phase + S.seq, html: `<main class="col narrow">${q}<div data-slot="opts"></div><div data-slot="state"></div><div data-slot="ranks"></div></main>` };
  },
  slots() {
    const g = S.g, inn = g.in.includes(S.me), o = { title: { write: 'Жалған жауап ойлап тап', pick: 'Қайсысы шын?', reveal: 'Шын жауап' }[S.phase], sub: `${g.round}-сұрақ, барлығы ${g.rounds}` };
    o.ranks = S.phase === 'reveal' ? ranks(g.gain) : '';
    if (S.phase === 'write') o.state = g.myLie ? `<p class="mineword">Сенің жауабың: <b>${esc(g.myLie)}</b></p><p class="wait">Жауап жазғандар: ${g.count}/${g.in.length}. Өзгерткің келсе, қайта жібер.</p>` : `<p class="wait">Жауап жазғандар: ${g.count}/${g.in.length}</p>`;
    if (S.phase === 'pick') {
      o.opts = `<div class="opts">${g.opts.map((x, k) => `<button data-do="choice" data-id="${k}" aria-pressed="${g.myPick === k}" ${x.own || !inn ? 'disabled' : ''}>${esc(x.text)}${x.own ? '<small>өз жауабың</small>' : ''}</button>`).join('')}</div>`;
      o.state = `<p class="wait">Таңдағандар: ${g.count}/${g.in.length}</p>`;
    }
    if (S.phase === 'reveal') {
      o.opts = `<ul class="opts">${[...g.opts].sort((a, b) => !!b.real - !!a.real || b.got.length - a.got.length).map((x) => `<li class="${x.real ? 'real' : ''}"><b>${esc(x.text)}</b><small>${x.real ? 'Шын жауап' : x.by.length ? `Ойлап тапқан: ${x.by.map(nm).join(', ')}` : 'Ойынның жалған жауабы'}</small>${x.got.length ? `<small>${x.real ? 'Тапқандар' : 'Сенгендер'}: ${x.got.map(nm).join(', ')}</small>` : ''}</li>`).join('')}</ul>`;
      o.state = readyBtn(g.round < g.rounds ? 'Келесі сұрақ' : 'Қорытынды');
    }
    return o;
  },
  final: () => winners() + ranks(),
};
DO.choice = (b) => move('pick', { k: +b.dataset.id });
