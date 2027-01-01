'use strict';
const crypto = require('crypto');
const rnd = (n) => crypto.randomInt(n);
const shuffle = (a) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const err = (m) => Object.assign(new Error(m), { user: true });
const clean = (s, max) => String(s ?? '').replace(/[\s\u0000-\u001f]+/g, ' ').trim().slice(0, max);
// Қазақ пернетақтасы жоқ адам «құс» орнына «кус» деп жаза алады, сондықтан салыстырғанда әріптер жуықталады.
const FOLD = { ә: 'а', ғ: 'г', қ: 'к', ң: 'н', ө: 'о', ұ: 'у', ү: 'у', һ: 'х', і: 'и', ё: 'е', i: 'и' };
const fold = (s) => String(s).toLowerCase().replace(/[әғқңөұүһіёi]/g, (c) => FOLD[c]).replace(/[^\p{L}\p{N}]/gu, '');
// Мәтінде сөздің өзі айтылған ба. Қысқа сөз («ай») басқа сөздің ішінен іздестірілмейді.
const mentions = (text, word) => { const w = fold(word); return w.length > 3 ? fold(text).includes(w) : text.split(/[^\p{L}\p{N}]+/u).some((t) => fold(t) === w); };
// Бір әріп қате ме
function near(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return a === b;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

// ---- сурет: 1000×750 өрісіндегі сызықтар, [түс, жуандық, [x, y, x, y, …]] ----
const COLORS = 14, SIZES = 3, MAX_NUMS = 60000;
const int = (v, max) => Number.isInteger(v) && v >= 0 && v < max;
const points = (a) => Array.isArray(a) && a.length % 2 === 0 && a.every((v, i) => int(v, i % 2 ? 751 : 1001));
class Canvas {
  constructor() { this.strokes = []; this.nums = 0; }
  // Жарамды әрекет болса ғана true
  apply(op) {
    if (!Array.isArray(op)) return false;
    const last = this.strokes[this.strokes.length - 1];
    if (op[0] === 'b' && op.length === 5 && int(op[1], COLORS) && int(op[2], SIZES) && points(op.slice(3)) && this.nums < MAX_NUMS) {
      this.strokes.push([op[1], op[2], [op[3], op[4]]]); this.nums += 2; return true;
    }
    if (op[0] === 'p' && last && points(op.slice(1)) && this.nums + op.length <= MAX_NUMS) { last[2].push(...op.slice(1)); this.nums += op.length - 1; return true; }
    if (op[0] === 'u' && last) { this.nums -= this.strokes.pop()[2].length; return true; }
    if (op[0] === 'c') { this.strokes = []; this.nums = 0; return true; }
    return false;
  }
  static valid(s) {
    let n = 0;
    return Array.isArray(s) && s.every((x) => Array.isArray(x) && x.length === 3 && int(x[0], COLORS) && int(x[1], SIZES) && points(x[2]) && x[2].length > 1 && (n += x[2].length) <= MAX_NUMS);
  }
}
module.exports = { rnd, shuffle, err, clean, fold, near, mentions, Canvas };
