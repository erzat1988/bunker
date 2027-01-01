'use strict';
// Серверсіз сынақ: сол ойын логикасы браузерде жүреді, қалған ойыншылар — боттар.
{
  const NAMES = window.DEMO_NAMES || ['Айгерім', 'Нұрлан', 'Әсел', 'Бекзат', 'Гүлнұр'];
  let room = null, me = null, streams = [], timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const rand = (a) => a[Math.floor(Math.random() * a.length)];
  const send = (es) => {
    if (es.dead) return;
    if (room && me && room.byToken(me.token)) es.onmessage?.({ data: JSON.stringify(room.view(me)) });
    else es.gone?.({});
  };
  let last = '';
  function changed() {
    setTimeout(() => streams.forEach(send), 0);
    const step = room.step();
    if (step === last) return;
    last = step;
    if (room.phase === 'speak' && room.speaker !== me.id) {
      const p = room.get(room.speaker), same = () => room && room.speaker === p.id && room.phase === 'speak' && room.step() === step;
      later(1600, () => same() && !room.opened && room.act(p, { type: 'open', card: room.round === 1 && !p.cards.prof.open ? 'prof' : rand(room.hidden(p)) }));
      if (!p.used && room.round > 1 && Math.random() < 0.15) later(2600, () => { try { if (same()) room.act(p, { type: 'special', id: rand(room.alive().filter((x) => x !== p)).id }); } catch {} });
      later(4200, () => same() && room.opened && room.act(p, { type: 'done' }));
    }
    if (room.phase === 'vote') for (const p of room.alive()) if (p !== me) later(1200 + Math.random() * 3500, () => {
      if (room.phase === 'vote' && room.step() === step) room.act(p, { type: 'vote', id: rand(room.candidates.filter((id) => id !== p.id)) });
    });
  }
  function reset() { timers.forEach(clearTimeout); timers = []; room?.destroy(); room = null; last = ''; }
  const api = {
    create(m) {
      reset();
      const r = room = new window.BunkerGame.Room('1234');
      me = r.join(m.name); r.onChange = changed;
      NAMES.filter((n) => n.toLowerCase() !== me.name.toLowerCase()).forEach((n, i) => later(900 + i * 700, () => { if (room === r && r.phase === 'lobby') r.setOnline(r.join(n), true); }));
      return { room: '1234', token: me.token };
    },
    join() { throw Object.assign(new Error('Бұл сынақ нұсқасы: «Жаңа ойын ашу» батырмасын бас'), { user: true }); },
    act(m) { if (!room || !me) throw new Error('Бөлме жоқ'); room.act(me, m); if (m.type === 'leave') reset(); return { ok: true }; },
  };
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, o) => {
    if (!url.startsWith('/api/')) return realFetch(url, o);
    try { const j = api[url.split('/').pop()](JSON.parse(o.body)); return { ok: true, json: async () => j }; }
    catch (e) { if (!e.user) console.error(e); return { ok: false, json: async () => ({ error: e.message }) }; }
  };
  window.EventSource = class {
    constructor() { this.readyState = 1; streams.push(this); setTimeout(() => { if (room && me && !me.online) room.setOnline(me, true); else send(this); }, 0); }
    addEventListener(k, fn) { this[k] = fn; }
    close() { this.dead = true; streams = streams.filter((s) => s !== this); }
  };
}
