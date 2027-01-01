'use strict';
// Бөлмесіз ойын. Күй осы құрылғыда сақталады, сөзді сервер тексереді.
UI['kunnin-sozi'] = (() => {
  const ROWS = ['әіңғүұқөһ', 'йцукенгшщзх', 'фывапролджэ', 'ячсмитьбюъ'];
  let st = null, cur = '', busy = false, next = 0, flip = -1;
  const load = (k, d) => { try { return JSON.parse(store.get(k)) || d; } catch { return d; } };
  const ask = (guesses, day) => post('daily', { guesses, day });
  const stat = () => load('kunStat', { n: 0, win: 0, run: 0, best: 0, last: 0, by: [0, 0, 0, 0, 0, 0] });
  function finish() { // нәтиже бір күнге бір-ақ рет жазылады
    const s = stat(); if (s.last >= st.day) return;
    s.n++; if (st.won) { s.win++; s.by[st.guesses.length - 1]++; s.run = s.last === st.day - 1 ? s.run + 1 : 1; s.best = Math.max(s.best, s.run); } else s.run = 0;
    s.last = st.day; store.set('kunStat', JSON.stringify(s));
  }
  const save = () => store.set('kunSozi', JSON.stringify({ day: st.day, guesses: st.guesses }));
  const tone = ['жоқ', 'сөзде бар', 'орнында'];
  function paint() {
    const best = {}; st.guesses.forEach((w, r) => [...w].forEach((c, i) => { best[c] = Math.max(best[c] ?? -1, st.marks[r][i]); }));
    const rows = Array.from({ length: 6 }, (_, r) => { const w = st.guesses[r] || (r === st.guesses.length && !st.done ? cur : ''); return `<div class="wrow ${r === flip ? 'flip' : ''}">${[0, 1, 2, 3, 4].map((i) => { const m = st.marks[r]?.[i]; return `<i class="${m === undefined ? (w[i] ? 'typed' : '') : `m${m}`}" style="--i:${i}" ${m === undefined ? '' : `aria-label="${w[i]}, ${tone[m]}"`}>${w[i] || ''}</i>`; }).join('')}</div>`; }).join('');
    $('#grid').innerHTML = rows;
    $('#keys').innerHTML = st.done ? '' : ROWS.map((r, k) => `<div>${[...r].map((c) => `<button data-do="key" data-k="${c}" class="${best[c] === undefined ? '' : `m${best[c]}`}">${c}</button>`).join('')}${k === 3 ? '<button data-do="key" data-k="<" class="wide" aria-label="Өшіру">⌫</button>' : ''}</div>`).join('') + '<button class="btn" data-do="key" data-k="!">Тексеру</button>';
    $('#end').innerHTML = st.done ? over() : '';
  }
  function over() {
    const s = stat(), top = Math.max(1, ...s.by);
    return `<p class="win">${st.won ? 'Таптың!' : 'Таба алмадың'}</p><p>Бүгінгі сөз: <b class="today">${st.word}</b></p><p class="dim">Келесі сөзге <span id="left"></span> қалды</p><button class="btn" data-do="tell">Нәтижемен бөлісу</button>
      <div class="nums"><div><b>${s.n}</b><small>ойын</small></div><div><b>${s.n ? Math.round(s.win / s.n * 100) : 0}%</b><small>табылды</small></div><div><b>${s.run}</b><small>қатарынан</small></div><div><b>${s.best}</b><small>ең ұзағы</small></div></div>
      <h3>Нешінші әрекетте таптың</h3><ol class="bars">${s.by.map((n) => `<li><span style="width:${Math.max(9, n / top * 100)}%">${n}</span></li>`).join('')}</ol>`;
  }
  const timer = () => { const el = $('#left'); if (!el) return; const t = Math.max(0, Math.ceil((next - Date.now()) / 1000)); if (!t) return location.reload(); el.textContent = `${Math.floor(t / 3600)} сағат ${Math.floor(t / 60) % 60} минут`; };
  async function enter2() {
    if (busy || st.done) return;
    if (cur.length < 5) return toast('Бес әріп жаз');
    if (st.guesses.includes(cur)) return toast('Бұл сөзді жазып қойғансың');
    busy = true;
    try {
      const r = await ask([...st.guesses, cur], st.day);
      if (r.day !== st.day) return location.reload();
      st = { ...r, guesses: [...st.guesses, cur] }; cur = ''; flip = st.guesses.length - 1; next = Date.now() + r.next; save(); if (st.done) finish(); paint(); flip = -1; timer();
      if (st.done) setTimeout(() => $('#end').scrollIntoView({ behavior: 'smooth' }), 900);
    } catch (e) { toast(e.message); } finally { busy = false; }
  }
  const key = (k) => { if (!st || st.done || busy) return; if (k === '!') return enter2(); if (k === '<') cur = cur.slice(0, -1); else if (cur.length < 5) cur += k; paint(); };
  async function solo() {
    app.innerHTML = `<main class="daily"><header><a class="games" href="/">← Басқа ойындар</a><h1>Күннің сөзі</h1><p class="dim" id="no"></p></header><div id="grid" class="wgrid"></div><div id="keys" class="wkeys"></div><section id="end" class="wend" aria-live="polite"></section><details ${stat().n ? '' : 'open'}><summary>Қалай ойналады</summary>${rulesList()}</details></main>`;
    const old = load('kunSozi', null);
    try {
      // Тек бүгін басталған ойын жалғасады, ескісі ұмытылады
      let r = await ask([]), g = old?.day === r.day && Array.isArray(old.guesses) ? old.guesses : [];
      if (g.length) r = await ask(g, r.day);
      st = { ...r, guesses: g }; next = Date.now() + r.next;
    } catch (e) { $('#grid').innerHTML = `<p>${e.message}</p><a class="btn" href="">Қайта көру</a>`; return; }
    $('#no').textContent = `${st.day}-сөз`; if (st.done) finish(); paint(); timer(); setInterval(timer, 10000);
    document.addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey || $('#modal').innerHTML) return; const k = e.key.toLowerCase(); if (k === 'enter') { if (e.target.closest?.('a,summary,[data-do=tell]')) return; e.preventDefault(); key('!'); } else if (k === 'backspace') key('<'); else if (/^[а-яәғқңөұүһі]$/.test(k)) key(k); });
  }
  return { solo, key, share: () => `Күннің сөзі №${st.day}: ${st.won ? st.guesses.length : 'X'}/6\n\n${st.marks.map((m) => m.map((x) => ['⬛', '🟨', '🟩'][x]).join('')).join('\n')}\n\n${location.origin}/kunnin-sozi` };
})();
DO.key = (b) => UI['kunnin-sozi'].key(b.dataset.k);
DO.tell = async () => { const text = UI['kunnin-sozi'].share(); try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Нәтиже көшірілді'); } } catch (e) { if (e.name !== 'AbortError') toast('Бөлісу мүмкін болмады'); } };
