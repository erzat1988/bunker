'use strict';
UI.torttik = (() => {
  const side = (id) => S.g.pair.indexOf(id);
  const board = () => { const g = S.g; return `<div class="four ${S.phase === 'play' && g.turn === S.me ? 'my' : ''}"><div class="fourgrid">${[...g.board].map((c, i) => `<i class="${c === '.' ? '' : `d${c}`} ${g.win?.includes(i) ? 'hit' : ''} ${g.last === i ? 'new' : ''}" style="--y:${Math.floor(i / 7) + 1}"></i>`).join('')}</div>
    ${S.phase === 'play' ? `<div class="fourcols">${[0, 1, 2, 3, 4, 5, 6].map((x) => `<button data-do="drop" data-id="${x}" aria-label="${x + 1}-баған" ${g.turn !== S.me || g.board[x] !== '.' ? 'disabled' : ''}></button>`).join('')}</div>` : ''}</div>`; };
  const sides = () => `<div class="sides">${S.g.pair.map((id, k) => `<div class="${S.phase === 'play' && S.g.turn === id ? 'now' : ''}"><i class="d${k}"></i><span>${nm(id)}${id === S.me ? ' (сен)' : ''}</span><b>${P(id).score || 0}</b></div>`).join('')}</div>`;
  return {
    mine: () => S.phase === 'play' && S.g.turn === S.me,
    screen: () => ({ key: 'board' + (S.phase === 'result' ? S.seq : S.g.turn === S.me), html: '<main class="col narrow"><div data-slot="sides"></div><div data-slot="board"></div><div data-slot="state"></div></main>' }),
    slots() {
      const g = S.g;
      return { title: S.phase === 'result' ? (g.winner ? `${nm(g.winner)} жеңді` : 'Тең ойын') : g.turn === S.me ? 'Сенің кезегің' : `${nm(g.turn)} жүреді`, sub: `${g.round}-партия, барлығы ${g.rounds}`, sides: sides(), board: board(),
        state: S.phase === 'result' ? readyBtn(g.round < g.rounds ? 'Келесі партия' : 'Қорытынды') : `<p class="wait">${g.turn === S.me ? 'Бағанды бас, фишка төмен түседі.' : 'Қарсыласыңның жүрісін күт.'}</p>` };
    },
    final() {
      const g = S.g, l = inGame(), tie = l.length > 1 && l[0].score === l[1].score;
      return g.walk ? `<p class="dim">${esc(g.walk)} ойыннан шықты</p><p class="win">${nm(g.victor)} жеңді</p>` : tie ? `<p class="win">Тең ойын</p>${ranks()}` : winners() + ranks();
    },
  };
})();
DO.drop = (b) => move('drop', { col: +b.dataset.id });
