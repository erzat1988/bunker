'use strict';
// «Кеме іздеу» орналасу ережесі: сервер де, браузер де қолданады. Кеме: [x, y, ұзындығы, тік пе (0/1)]
const FLEET = (() => {
  const SIZES = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
  const cells = ([x, y, n, v]) => Array.from({ length: n }, (_, i) => (v ? [x, y + i] : [x + i, y]));
  const fits = (s, others) => cells(s).every(([x, y]) => x >= 0 && y >= 0 && x < 10 && y < 10) && !others.some((o) => cells(o).some(([a, b]) => cells(s).some(([x, y]) => Math.abs(a - x) < 2 && Math.abs(b - y) < 2)));
  const valid = (f) => Array.isArray(f) && f.length === 10 && f.every((s, i) => Array.isArray(s) && s.length === 4 && s.every(Number.isInteger) && s[2] === SIZES[i] && (s[3] === 0 || s[3] === 1) && fits(s, f.slice(0, i)));
  function random() {
    for (;;) {
      const f = [];
      for (const n of SIZES) {
        let ok = false;
        for (let k = 0; k < 300 && !ok; k++) { const s = [Math.floor(Math.random() * 10), Math.floor(Math.random() * 10), n, Math.random() < 0.5 ? 1 : 0]; if (fits(s, f)) { f.push(s); ok = true; } }
        if (!ok) break;
      }
      if (f.length === 10) return f;
    }
  }
  return { SIZES, cells, fits, valid, random };
})();
if (typeof module === 'object') module.exports = FLEET;
