'use strict';
UI['keme-izdeu'] = (() => {
  let lay = null, sel = -1; // орналастыру кезіндегі кемелер
  const ship = (s, cls = '', i) => `<${i === undefined ? 'i' : 'button type="button"'} class="ship ${s[3] ? 'vert' : ''} ${cls}" ${i === undefined ? '' : `data-i="${i}" aria-label="${s[2]} ұяшықтық кеме"`} style="left:${s[0] * 10}%;top:${s[1] * 10}%;width:${(s[3] ? 1 : s[2]) * 10}%;height:${(s[3] ? s[2] : 1) * 10}%"></${i === undefined ? 'i' : 'button'}>`;
  const marks = (shots) => [...shots].map((c, i) => (c === '.' ? '' : `<i class="shot ${c}" style="left:${i % 10 * 10}%;top:${Math.floor(i / 10) * 10}%"></i>`)).join('');
  const sea = (ships, shots, last, live) => `<div class="sea ${live ? 'live' : ''}">${ships.map((s) => ship(s)).join('')}${marks(shots)}${last === undefined ? '' : `<i class="lastshot" style="left:${last % 10 * 10}%;top:${Math.floor(last / 10) * 10}%"></i>`}
    ${live ? `<div class="aim">${[...shots].map((c, i) => `<button data-do="fire" data-id="${i}" ${c === '.' ? '' : 'disabled'} aria-label="${'АБВГДЕЖЗИК'[i % 10]}${Math.floor(i / 10) + 1}"></button>`).join('')}</div>` : ''}</div>`;
  function draw() { const el = $('#dock'); if (!el) return; el.innerHTML = lay.map((s, i) => ship(s, i === sel ? 'sel' : '', i)).join(''); }
  const send = (done) => move('fleet', { fleet: lay, done });
  function turn(i) {
    const s = lay[i], rest = lay.filter((_, k) => k !== i);
    // Бұрғанда сыймаса, жақын орын ізделеді
    for (let d = 0; d < 4; d++) for (const [dx, dy] of [[0, 0], [-d, 0], [0, -d], [d, 0], [0, d], [-d, -d]]) { const t = [s[0] + dx, s[1] + dy, s[2], s[3] ? 0 : 1]; if (FLEET.fits(t, rest)) { lay[i] = t; draw(); return send(false); } }
    toast('Бұл жерде бұруға орын жоқ');
  }
  function dock() {
    const el = $('#dock'); let d = null;
    el.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.ship'); if (!b || d || S.g.ok[S.me]) return; e.preventDefault();
      const i = +b.dataset.i; sel = i; draw();
      d = { i, id: e.pointerId, x: e.clientX, y: e.clientY, u: el.clientWidth / 10, el: $(`[data-i="${i}"]`, el), moved: false }; el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.hypot(dx, dy) > 6) d.moved = true; if (!d.moved) return;
      const s = lay[d.i], t = [s[0] + Math.round(dx / d.u), s[1] + Math.round(dy / d.u), s[2], s[3]];
      d.to = t; d.el.style.transform = `translate(${dx}px,${dy}px)`; d.el.classList.toggle('bad', !FLEET.fits(t, lay.filter((_, k) => k !== d.i)));
    });
    const up = (e) => {
      if (!d || e.pointerId !== d.id) return; const q = d; d = null;
      if (!q.moved) return turn(q.i);
      if (q.to && FLEET.fits(q.to, lay.filter((_, k) => k !== q.i))) { lay[q.i] = q.to; draw(); send(false); } else { draw(); toast('Кемелер бір-біріне тимеуі керек'); }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { d = null; draw(); });
    el.addEventListener('keydown', (e) => { // пернетақтамен: бағыттауыш — жылжыту, Enter — бұру
      const b = e.target.closest('.ship'), v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!b || S.g.ok[S.me]) return;
      const i = +b.dataset.i; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); turn(i); } else if (v) { e.preventDefault(); const s = lay[i], t = [s[0] + v[0], s[1] + v[1], s[2], s[3]]; if (FLEET.fits(t, lay.filter((_, k) => k !== i))) { lay[i] = t; draw(); send(false); } } else return;
      $(`[data-i="${i}"]`, el)?.focus();
    });
  }
  const out = { miss: 'Тимеді', hit: 'Тиді!', sunk: 'Батты!' };
  return {
    mine: () => S.phase === 'fire' ? S.g.turn === S.me : !S.g.ok[S.me],
    shuffle() { if (S.g.ok[S.me]) return; lay = FLEET.random(); sel = -1; draw(); send(false); }, ready(v) { send(v); },
    screen() {
      if (S.phase === 'place') return { key: 'place', html: '<main class="col narrow"><p>Кемені саусағыңмен жылжыт. Бұру үшін бір рет бас.</p><div class="sea" id="dock"></div><div data-slot="state"></div></main>', mount() { lay = S.g.fleet.map((s) => s.slice()); sel = -1; draw(); dock(); } };
      return { key: 'fire' + (S.g.turn === S.me), html: '<main class="seas"><section><h3 data-slot="foe"></h3><div data-slot="sea1"></div></section><section class="own"><h3 data-slot="own"></h3><div data-slot="sea2"></div></section></main>' };
    },
    slots() {
      const g = S.g, l = g.last;
      if (S.phase === 'place') return { title: 'Орналастыру', sub: `${g.foeName} ${g.ok[g.foeId] ? 'дайын' : 'орналастырып жатыр'}`, state: g.ok[S.me] ? '<p class="wait">Дайынсың. Қарсыласыңды күт.</p><button class="btn alt" data-do="fleetEdit">Өзгерту</button>' : '<div class="stack"><button class="btn" data-do="fleetOk">Дайын</button><button class="btn alt" data-do="fleetMix">Қайта араластыру</button></div>' };
      const my = g.turn === S.me, sunk = (f) => `Батты: ${f.length}/10`;
      return { title: my ? 'Сенің кезегің' : `${nm(g.turn)} атады`, sub: l ? `${nm(l.by)}: ${out[l.out]}` : 'Бірінші атыс',
        foe: `${esc(g.foeName)} <small>${sunk(g.foeFleet)}</small>`, sea1: sea(g.foeFleet, g.shots, l?.by === g.meId ? l.cell : undefined, my),
        own: `${g.meId === S.me ? 'Сенің кемелерің' : nm(g.meId)}`, sea2: sea(g.fleet, g.foeShots, l?.by === g.foeId ? l.cell : undefined) };
    },
    final() {
      const g = S.g;
      return `${g.walk ? `<p class="dim">${esc(g.walk)} ойыннан шықты</p>` : ''}<p class="win">${g.victor ? (g.victor === S.me ? 'Сен жеңдің!' : `${nm(g.victor)} жеңді`) : 'Ойын аяқталды'}</p>${g.foeFleet.length ? `<div class="seas end"><section><h3>${esc(g.foeName)}</h3>${sea(g.foeFleet, g.shots)}</section><section><h3>${nm(g.meId)}</h3>${sea(g.fleet, g.foeShots)}</section></div>` : ''}`;
    },
  };
})();
DO.fire = (b) => move('fire', { cell: +b.dataset.id });
DO.fleetOk = () => UI['keme-izdeu'].ready(true); DO.fleetEdit = () => UI['keme-izdeu'].ready(false); DO.fleetMix = () => UI['keme-izdeu'].shuffle();
