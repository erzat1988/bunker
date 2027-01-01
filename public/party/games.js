'use strict';
// ==== Сал да тап ====
UI['sal-da-tap'] = (() => {
  const me = () => S.g.drawer === S.me;
  let queue = [], busy = false, timer = null;
  // Сызықтар ретімен жетуі үшін бір уақытта бір ғана сұрау жіберіледі
  async function flush() {
    timer = null; if (busy || !queue.length || !S) return;
    busy = true; const ops = queue.splice(0, 400), seq = S.seq;
    let wait = 80;
    try { await post('act', { ...sess, type: 'ops', seq, ops }); } catch { if (S?.seq === seq) queue = ops.concat(queue); wait = 1000; }
    busy = false; if (queue.length) timer ??= setTimeout(flush, wait);
  }
  const push = (o) => { const l = queue[queue.length - 1]; if (o[0] === 'p' && l?.[0] === 'p' && l.length < 200) l.push(...o.slice(1)); else queue.push(o.slice()); timer ??= setTimeout(flush, 80); };
  return {
    live: true, mine: me,
    leave() { queue = []; clearTimeout(timer); timer = null; },
    screen() {
      const g = S.g;
      if (S.phase === 'choose') return { key: 'choose' + S.seq, html: me()
        ? `<main class="mid"><h1>Не саласың?</h1><div class="stack">${g.options.map((w) => `<button class="btn alt big-opt" data-do="choose" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div><p class="dim">Таңдамасаң, сайт өзі таңдайды.</p></main>`
        : `<main class="mid"><h1>${nm(g.drawer)} сөз таңдап жатыр</h1><div data-slot="ranks"></div></main>` };
      if (S.phase === 'reveal') return { key: 'reveal' + S.seq, html: `<main class="mid"><p class="dim">Жауабы</p><h1 class="answer">${esc(g.word)}</h1><p>${Object.keys(g.got).length ? '' : 'Бұл жолы ешкім таппады.'}</p><div data-slot="ranks"></div></main>` };
      const draw = me();
      return { key: 'draw' + S.seq, cls: 'fixed', html: `<main class="sketch ${draw ? 'drawing' : ''}"><div class="left"><p class="word" data-slot="word"></p><canvas class="pad ${draw ? 'on' : ''}" id="pad" width="1000" height="750" role="img" aria-label="Сурет"></canvas>${draw ? padTools() : ''}</div>
        <div class="right"><div class="strip2" data-slot="strip"></div>${draw ? '<div class="feed" data-slot="chat" role="log" aria-label="Чат"></div>' : chatBox('Жауабыңды жаз')}</div></main>`,
      mount() { pad = new Pad($('#pad')); pad.set(strokes); if (draw) pad.edit(push); else if (matchMedia('(min-width:800px)').matches) $('.line input')?.focus(); } };
    },
    slots() {
      const g = S.g;
      return {
        title: S.phase === 'draw' && me() ? 'Сен саласың' : `${nm(g.drawer)} салады`, sub: `${g.lap}-айналым, барлығы ${g.laps}`,
        word: g.word ? `${g.got[S.me] && !me() ? 'Таптың! ' : ''}<b>${esc(g.word)}</b>` : g.mask ? `<span class="mask" aria-label="${g.mask.filter((c) => c !== ' ').length} әріп">${g.mask.map((c) => (c === ' ' ? '<i class="sp"></i>' : `<i>${c === '_' ? '' : esc(c)}</i>`)).join('')}</span>` : '',
        strip: inGame().sort((a, b) => b.score - a.score).map((p) => `<span class="${g.got[p.id] ? 'ok' : ''} ${p.id === g.drawer ? 'pen' : ''}">${esc(p.name)} <b>${p.score}</b></span>`).join(''),
        chat: chatHtml(), ranks: ranks(S.phase === 'reveal' ? g.got : null),
      };
    },
    final: () => winners() + ranks(),
  };
})();
DO.choose = (b) => move('choose', { word: b.dataset.w });

// ==== Артық сөз ====
UI['artyq-soz'] = {
  mine: () => S.g.turn === S.me || (S.phase === 'vote' && S.g.order.includes(S.me) && !S.g.myVote),
  screen() {
    const g = S.g, inn = g.order.includes(S.me), word = g.word ? `<p class="mineword">Сенің сөзің: <b>${esc(g.word)}</b></p>` : '<p class="mineword">Бақылап отырсың. Келесі сөзден бастап қосыласың.</p>';
    if (S.phase === 'word') return { key: 'word' + S.seq, html: `<main class="mid">${inn ? `<p class="dim">Сенің сөзің</p><div class="tile">${esc(g.word)}</div><p>Бір адамда басқа сөз бар. Ол сен болуың да мүмкін. Сөзіңді ешкімге көрсетпе.</p>` : word}<div data-slot="ready"></div></main>` };
    if (S.phase === 'result') return { key: 'result' + S.seq, html: '<main class="mid"><div data-slot="res"></div><div data-slot="ranks"></div><div data-slot="ready"></div><div class="talk" data-chat><h3>Чат</h3>' + chatBox('Хабарлама жаз') + '</div></main>' };
    const mine = g.turn === S.me;
    const form = mine ? `<section class="task"><h2>Ишараңды жаз</h2><p>Сөздің өзін айтпа. Тым анық айтсаң, басқа сөз түскен адам бейімделіп кетеді.</p><form class="line" data-send="clue"><input name="t" maxlength="60" autocomplete="off" placeholder="Бір сөз не қысқа тіркес" aria-label="Ишара"><button class="btn">Жіберу</button></form><button class="x" data-do="aloud">Дауыстап айттым</button></section>` : '';
    return { key: S.phase + S.seq, html: `<main class="col">${word}${form}<div data-slot="clues"></div>${S.phase === 'clue' ? '' : `<div data-slot="ready"></div><section class="talk"><h3>Чат</h3>${chatBox('Кімнен күдіктенесің?')}</section>`}</main>`, mount() { if (mine) $('.task input').focus({ preventScroll: true }); } };
  },
  slots() {
    const g = S.g, vote = S.phase === 'vote', can = vote && g.order.includes(S.me);
    const title = { word: 'Сөзіңді жаттап ал', clue: g.turn === S.me ? 'Сенің кезегің' : `${nm(g.turn)} ишара береді`, talk: 'Талқылау', vote: 'Басқа сөз кімде?', result: 'Нәтиже' }[S.phase];
    const r = g.res, out = { title, sub: `${g.round}-сөз, барлығы ${g.rounds}`, chat: chatHtml(), ranks: ranks() };
    out.clues = `<ul class="clues">${g.order.map((id) => {
      const mine = g.clues.filter((c) => c.id === id), p = P(id);
      const txt = mine.map((c) => (c.aloud ? '<i>дауыстап айтты</i>' : c.text === null ? '<i>үлгермеді</i>' : `«${esc(c.text)}»`)).join(', ') || (id === g.turn ? '<i>ойланып отыр…</i>' : '<i>әлі айтқан жоқ</i>');
      const inner = `<b>${esc(p.name)}${id === S.me ? ' (сен)' : ''}</b><span>${txt}</span>${vote && g.voted.includes(id) ? '<small>дауыс берді</small>' : ''}`;
      return `<li class="${id === g.turn ? 'now' : ''}">${can && id !== S.me ? `<button data-do="vote" data-id="${id}" aria-pressed="${g.myVote === id}">${inner}</button>` : `<div>${inner}</div>`}</li>`;
    }).join('')}</ul>`;
    const n = Object.keys(g.ok).length;
    out.ready = S.phase === 'word' ? readyBtn('Көрдім') : S.phase === 'talk' ? readyBtn(`Дауыс беруге дайынмын${n ? ` (${n})` : ''}`) : S.phase === 'result' ? readyBtn(g.round < g.rounds ? 'Келесі сөз' : 'Қорытынды') : vote ? `<p class="wait">${g.myVote ? 'Дауысың қабылданды. Өзгертуге әлі болады.' : can ? 'Тізімнен бір адамды таңда.' : ''}</p>` : '';
    if (r) {
      const voters = (id) => Object.keys(r.votes).filter((k) => r.votes[k] === id).map(nm);
      out.res = `<h1>${r.gone ? `${esc(r.oddName)} ойыннан шықты` : r.found ? 'Таптыңдар!' : 'Таба алмадыңдар'}</h1><p>Басқа сөз <b>${esc(r.oddName)}</b> ойыншысында болды.</p>
        <div class="versus"><div><small>Көпшілікте</small><b>${esc(r.common)}</b></div><div class="odd"><small>${esc(r.oddName)}</small><b>${esc(r.other)}</b></div></div>
        ${r.gone ? '' : `<ul class="votes">${g.order.filter((id) => voters(id).length).map((id) => `<li><b>${nm(id)}</b>: ${voters(id).join(', ')} дауыс берді</li>`).join('') || '<li>Ешкім дауыс бермеді.</li>'}</ul>`}`;
    }
    return out;
  },
  final: () => winners() + ranks(),
};
DO.vote = (b) => move('vote', { id: b.dataset.id });
DO.aloud = () => move('clue', { aloud: true });

// ==== Кіммін? ====
const ANS = { yes: 'Иә', no: 'Жоқ', unk: 'Белгісіз' };
UI.kimmin = (() => {
  const mine = () => S.g.cur?.id === S.me;
  const log = (id) => S.g.log.filter((l) => l.id === id).map((l) => `<li class="${l.q ? l.out : l.ok ? 'yes' : 'no'}"><span>${l.q ? esc(l.q) : `Жауабы: ${esc(l.guess)}`}</span><b>${l.q ? ANS[l.out] : l.ok ? 'Дұрыс' : 'Қате'}</b></li>`).reverse().join('');
  return {
    mine: () => (S.phase === 'ask' && mine()) || (S.phase === 'answer' && !mine() && !S.watching),
    screen() {
      const my = S.phase === 'ask' && mine();
      return { key: S.phase + S.seq, html: `<main class="col who2"><section class="task">${my ? `<h2>Сұрақ қой</h2><form class="line" data-send="ask"><input name="t" maxlength="120" autocomplete="off" placeholder="Мен ертегі кейіпкерімін бе?" aria-label="Сұрақ"><button class="btn">Сұрау</button></form>
        <h3>Кім екеніңді білдің бе?</h3><form class="line" data-send="guess"><input name="t" maxlength="60" autocomplete="off" placeholder="Кейіпкердің аты" aria-label="Жауап"><button class="btn alt">Тексеру</button></form><button class="x" data-do="pass">Кезекті өткізу</button>` : '<div data-slot="now"></div>'}</section>
        <section><div data-slot="log"></div></section><section><h3>Кейіпкерлер</h3><div data-slot="heroes"></div></section></main>` };
    },
    slots() {
      const g = S.g, c = g.cur, name = nm(c.id), hero = g.heroes[c.id], votes = Object.values(c.ans), count = (v) => votes.filter((x) => x === v).length;
      let now = '';
      if (S.phase === 'ask') now = `<p class="dim">${name} сұрақ ойлап отыр</p>${hero ? `<p class="hero2">${esc(hero)}</p>` : ''}`;
      if (S.phase === 'answer' || S.phase === 'shown') {
        now = `<p class="dim">${mine() ? 'Сенің сұрағың' : `${name} сұрайды${hero ? `, кейіпкері <b>${esc(hero)}</b>` : ''}`}</p><p class="ask">${esc(c.q)}</p>`;
        now += S.phase === 'shown' ? `<p class="verdict ${c.out}">${ANS[c.out]}</p>` : mine() || S.watching ? `<p class="wait">Жауап берді: ${votes.length}</p>`
          : `<div class="yn">${Object.entries(ANS).map(([v, t]) => `<button class="btn ${v === 'yes' ? '' : 'alt'}" data-do="answer" data-id="${v}" aria-pressed="${c.ans[S.me] === v}">${t}</button>`).join('')}</div>`;
        if (S.phase === 'shown') now += `<p class="dim">Иә: ${count('yes')}, жоқ: ${count('no')}, белгісіз: ${count('unk')}</p>`;
      }
      if (S.phase === 'guessed') now = `<p class="dim">${mine() ? 'Сенің жауабың' : `${name} жауап берді`}</p><p class="ask">${esc(c.guess)}</p><p class="verdict ${c.ok ? 'yes' : 'no'}">${c.ok ? 'Дұрыс!' : 'Қате'}</p>`;
      const l = log(c.id);
      return {
        title: mine() ? 'Сенің кезегің' : `${name} ойнап жатыр`, sub: `${g.lap}-айналым, ең көбі ${g.laps}`, now,
        log: `${l ? `<h3>${mine() ? 'Сен туралы белгілісі' : `${name} не сұрады`}</h3><ul class="qa">${l}</ul>` : ''}${!mine() && log(S.me) && !g.done.includes(S.me) ? `<details><summary>Менің сұрақтарым</summary><ul class="qa">${log(S.me)}</ul></details>` : ''}`,
        heroes: `<ul class="heroes">${inGame().map((p) => `<li class="${p.id === c.id ? 'now' : ''} ${g.done.includes(p.id) ? 'done' : ''}"><span>${esc(p.name)}${p.id === S.me ? ' (сен)' : ''}</span><b>${g.heroes[p.id] ? esc(g.heroes[p.id]) : '?'}</b>${g.done.includes(p.id) ? `<small>${g.places.indexOf(p.id) + 1}-болып тапты</small>` : ''}</li>`).join('')}</ul>`,
      };
    },
    final() {
      const g = S.g, first = g.places[0];
      return `${first ? `<p class="dim">Бірінші болып тапты</p><p class="win">${nm(first)}</p>` : '<p class="win">Ешкім таба алмады</p>'}<ul class="heroes">${[...inGame()].sort((a, b) => b.score - a.score).map((p) => `<li class="${g.done.includes(p.id) ? 'done' : ''}"><span>${esc(p.name)}</span><b>${esc(g.heroes[p.id])}</b><small>${g.done.includes(p.id) ? `${g.places.indexOf(p.id) + 1}-болып тапты` : 'таппады'}</small></li>`).join('')}</ul>`;
    },
  };
})();
DO.pass = () => move('pass');
DO.answer = (b) => move('answer', { v: b.dataset.id });

// ==== Бір әріп ====
UI['bir-arip'] = (() => {
  const CATS = { city: 'Қала', name: 'Есім', animal: 'Жануар', food: 'Тағам' };
  let save = null;
  const read = () => Object.fromEntries(Object.keys(CATS).map((c) => [c, $(`#a-${c}`)?.value || '']));
  const table = (edit) => `<div class="sheet">${Object.entries(CATS).map(([c, t]) => `<section><h3>${t}</h3><ul>${S.g.in.filter((id) => S.g.table[id]).map((id) => {
    const a = S.g.table[id][c], my = a.no?.includes(S.me), can = edit && a.text && a.bad !== 'letter' && id !== S.me && S.g.in.includes(S.me);
    const inner = `<span class="byname">${nm(id)}</span><b>${esc(a.text) || '—'}</b><small>${a.bad === 'letter' ? 'әрпі басқа' : a.no?.length ? `қате дегендер: ${a.no.length}` : ''}</small><em>${a.pts || 0}</em>`;
    return `<li class="${a.pts ? '' : 'zero'}">${can ? `<button data-do="reject" data-id="${id}" data-c="${c}" aria-pressed="${!!my}">${inner}</button>` : `<div>${inner}</div>`}</li>`;
  }).join('')}</ul></section>`).join('')}</div>`;
  return {
    mine: () => S.phase === 'write',
    leave() { save?.stop(); save = null; }, flush() { save?.now(); },
    screen() {
      const g = S.g, inn = g.in.includes(S.me);
      if (S.phase === 'letter') return { key: 'letter' + S.seq, html: `<main class="mid"><p class="dim">Әріп</p><div class="glyph">${g.letter}</div><p>Қала, есім, жануар, тағам</p></main>` };
      if (S.phase === 'write') return { key: 'write' + S.seq, html: `<main class="col narrow"><div class="glyph small">${g.letter}</div>${inn ? `<form class="stack" id="ans" data-answers>${Object.entries(CATS).map(([c, t]) => `<label>${t}<input id="a-${c}" maxlength="30" autocomplete="off" autocapitalize="words" enterkeyhint="next" value="${esc(g.mine?.[c])}"></label>`).join('')}</form>` : '<p>Келесі әріптен бастап қосыласың.</p>'}<div data-slot="done"></div></main>`,
        mount() {
          if (!inn) return;
          save = saver(() => post('act', { ...sess, type: 'save', seq: S.seq, ans: read() }).catch(() => {}), 250);
          $('#ans').addEventListener('input', () => save.soon());
          $('#ans').addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); const l = $$('#ans input'), n = l[l.indexOf(e.target) + 1]; n ? n.focus() : e.target.blur(); });
          $('#a-city').focus({ preventScroll: true });
        } };
      return { key: S.phase + S.seq, html: `<main class="col">${S.phase === 'review' ? '<p>Мұндай сөз жоқ деп ойласаң, жауапты бас. Қайта бассаң, белгі алынады.</p>' : ''}<div data-slot="sum"></div><div data-slot="table"></div><div data-slot="done"></div></main>` };
    },
    slots() {
      const g = S.g, n = Object.values(g.ok).filter(Boolean).length, ok = g.ok[S.me];
      const o = { title: { letter: 'Дайындал', write: `«${g.letter}» әрпінен жаз`, review: 'Тексеру', score: 'Ұпайлар' }[S.phase], sub: `${g.round}-әріп, барлығы ${g.rounds}` };
      if (!g.in.includes(S.me)) o.done = ''; else if (S.phase === 'write') o.done = ok ? `<p class="wait">Дайын: ${n}/${g.in.length}</p><button class="btn alt" data-do="edit">Жауабымды өзгерту</button>` : `<button class="btn" data-do="submit">Дайынмын</button>${n ? `<p class="wait">Дайын: ${n}/${g.in.length}</p>` : ''}`;
      else o.done = readyBtn(S.phase === 'review' ? `Бәрі дұрыс${n ? ` (${n}/${g.in.length})` : ''}` : g.round < g.rounds ? 'Келесі әріп' : 'Қорытынды');
      if (g.table) o.table = table(S.phase === 'review');
      o.sum = g.gain ? ranks(g.gain) : '';
      return o;
    },
    read, final: () => winners() + ranks(),
  };
})();
DO.submit = () => move('save', { ans: UI['bir-arip'].read(), done: true });
DO.edit = () => move('save', { ans: UI['bir-arip'].read(), done: false });
DO.reject = (b) => move('no', { id: b.dataset.id, cat: b.dataset.c });

// ==== Сурет тізбегі ====
UI['suret-tizbegi'] = (() => {
  let save = null;
  const value = () => (S.phase === 'sketch' ? { pic: pad?.strokes || [] } : { text: $('#txt')?.value || '' });
  const entry = (e, i) => `<li class="${e.kind}"><p class="dim">${i === 0 ? `${esc(e.by)} жазды` : e.kind === 'pic' ? `${esc(e.by)} салды` : `${esc(e.by)} түсінді`}</p>${e.kind === 'pic' ? (e.val ? `<canvas class="pad" data-pic="${e.val}" width="1000" height="750" role="img" aria-label="${esc(e.by)} салған сурет"></canvas>` : '<p class="none">Сурет салып үлгермеді</p>') : e.val ? `<p class="saying">${esc(e.val)}</p>` : '<p class="none">Жазып үлгермеді</p>'}</li>`;
  return {
    mine: () => S.phase !== 'show' && !S.watching,
    leave() { save?.stop(); save = null; }, flush() { save?.now(); },
    screen() {
      const g = S.g;
      if (S.phase === 'show') return { key: 'show' + g.at[0], html: '<main class="col narrow"><ol class="chain" data-slot="chain"></ol><div data-slot="nav" class="nav"></div></main>' };
      if (!g.in.includes(S.me)) return { key: 'watch' + S.seq, html: '<main class="mid"><h1>Ойын жүріп жатыр</h1><p>Тізбектер дайын болғанда, бәрін бірге көресің.</p></main>' };
      const auto = () => { save = saver(() => post('act', { ...sess, type: 'work', seq: S.seq, ...value() }).catch(() => {}), S.phase === 'sketch' ? 700 : 250); };
      if (S.phase === 'sketch') return { key: 'sketch' + S.seq, cls: 'fixed', html: `<main class="sketch solo drawing"><div class="left"><p class="word"><b>${esc(g.from?.val)}</b></p><canvas class="pad on" id="pad" width="1000" height="750" role="img" aria-label="Сурет салатын жер"></canvas>${padTools()}<div data-slot="done"></div></div></main>`,
        mount() { auto(); pad = new Pad($('#pad')); pad.edit(() => {}, () => save.soon()); } };
      const pic = S.phase === 'tell' && g.from?.kind === 'pic';
      return { key: S.phase + S.seq, html: `<main class="col narrow">${S.phase === 'write' ? '<h2>Бір қызық сөйлем ойлап тап</h2><p>Келесі адам осы сөйлемді салады.</p>' : pic ? `<canvas class="pad" data-pic="${g.from.val}" width="1000" height="750" role="img" aria-label="Сипаттайтын сурет"></canvas><h2>Суретте не болып жатыр?</h2>` : `<h2>Сурет салынбай қалды</h2><p>Мына сөйлемді өз сөзіңмен қайта жаз: <b>${esc(g.from?.val)}</b></p>`}
        <textarea id="txt" maxlength="120" rows="3" placeholder="${S.phase === 'write' ? esc(g.tip) : 'Көргеніңді бір сөйлеммен жаз'}" aria-label="Сөйлем"></textarea><div data-slot="done"></div></main>`,
      mount() { auto(); loadPics(); $('#txt').addEventListener('input', () => save.soon()); } };
    },
    slots() {
      const g = S.g, n = g.in.filter((id) => g.ok[id]).length;
      const o = { title: { write: 'Сөйлем жаз', sketch: 'Суретін сал', tell: 'Сөзбен сипатта', show: 'Не шықты екен?' }[S.phase], sub: S.phase === 'show' ? `${g.at[0] + 1}-тізбек, барлығы ${g.total}` : `${g.step + 1}-қадам, барлығы ${g.steps}` };
      if (S.phase === 'show') {
        o.chain = g.chain.map(entry).join(''); requestAnimationFrame(() => { loadPics(); if (prev?.g?.at && prev.g.at[1] !== g.at[1]) $('.nav')?.scrollIntoView({ behavior: 'smooth', block: 'end' }); });
        const end = g.at[1] >= g.steps;
        o.nav = isHost() ? `<button class="btn" data-do="next">${!end ? 'Келесі қадамды ашу' : g.at[0] + 1 < g.total ? 'Келесі тізбек' : 'Аяқтау'}</button>` : `<p class="wait">Келесісін жүргізуші ${nm(S.host)} ашады.</p>`;
      } else o.done = g.ok[S.me] ? `<p class="wait">Қабылданды. Дайын: ${n}/${g.in.length}</p><button class="btn alt" data-do="rework">Өзгерту</button>` : `<button class="btn" data-do="work">Дайын</button>`;
      return o;
    },
    value,
    final() {
      requestAnimationFrame(loadPics);
      return S.g.chains.length ? `<p class="win">Тізбектер</p>${S.g.chains.map((c, i) => `<details class="whole" open><summary>${i + 1}-тізбек</summary><ol class="chain">${c.map(entry).join('')}</ol></details>`).join('')}` : '<p class="win">Ойын аяқталды</p><p>Тізбектер толық жиналмады.</p>';
    },
  };
})();
DO.work = () => move('work', { ...UI['suret-tizbegi'].value(), done: true });
DO.rework = () => move('work', { ...UI['suret-tizbegi'].value(), done: false });
