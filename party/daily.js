'use strict';
// «Күннің сөзі»: бөлмесіз ойын. Сөз браузерге ойын біткенде ғана жіберіледі.
const fs = require('fs');
const path = require('path');
const { err } = require('./util');
const read = (f) => fs.readFileSync(path.join(__dirname, 'dict', f), 'utf8').split('\n').filter((l) => l && l[0] !== '#').join(' ').split(/\s+/).filter(Boolean);
const ANSWERS = read('kun-sozi.txt'), VALID = new Set([...read('bes-arip.txt'), ...ANSWERS]);
const DAY = 864e5, OFFSET = 5 * 36e5, START = Date.UTC(2027, 0, 1) / DAY; // Қазақстан уақыты: UTC+5
const today = (now = Date.now()) => Math.floor((now + OFFSET) / DAY) - START + 1;
const wordOf = (n) => ANSWERS[((n - 1) % ANSWERS.length + ANSWERS.length) % ANSWERS.length];

// 2 — орнында, 1 — сөзде бар, 0 — жоқ. Қайталанған әріп сөзде қанша болса, сонша рет қана белгіленеді.
function mark(guess, word) {
  const m = Array(5).fill(0), rest = [];
  for (let i = 0; i < 5; i++) if (guess[i] === word[i]) m[i] = 2; else rest.push(word[i]);
  for (let i = 0; i < 5; i++) if (!m[i]) { const k = rest.indexOf(guess[i]); if (k >= 0) { m[i] = 1; rest.splice(k, 1); } }
  return m;
}
function play(m, now = Date.now()) {
  const t = today(now), day = m.day === t - 1 ? t - 1 : t; // түн ортасында бастап қойған адам аяқтап шыға алады
  const g = Array.isArray(m.guesses) ? m.guesses : [];
  if (g.length > 6 || g.some((w) => typeof w !== 'string' || !/^[а-яәғқңөұүһі]{5}$/.test(w))) throw err('Бес әріпті сөз жаз');
  const last = g[g.length - 1];
  if (last && !VALID.has(last)) throw err('Бұл сөз сөздікте жоқ');
  const word = wordOf(day), won = last === word, done = won || g.length === 6;
  return { day, marks: g.map((w) => mark(w, word)), won, done, word: done ? word : undefined, next: DAY - ((now + OFFSET) % DAY) };
}
module.exports = { play, mark, today, wordOf, ANSWERS, VALID };
